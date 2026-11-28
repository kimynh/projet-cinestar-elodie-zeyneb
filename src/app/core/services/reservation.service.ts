import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Cinema } from '../models/cinema.model';
import { CarteBancaire, Paiement } from '../models/paiement.model';
import { PlaceReservee, Reservation } from '../models/reservation.model';
import { Salle } from '../models/salle.model';
import { Seance } from '../models/seance.model';
import { additionner } from '../models/tarif.model';
import { seanceCommencee } from '../utils/seance';
import { AuthService } from './auth.service';
import { PaiementService } from './paiement.service';
import { SeanceService } from './seance.service';

// Erreur levée quand quelqu'un a pris un des sièges entre-temps
// Erreur levée quand la séance a commencé avant la fin de la réservation
export class SeanceCommenceeError extends Error {
  constructor() {
    super('La séance a déjà commencé');
  }
}

export class SiegesDejaPrisError extends Error {
  constructor(
    readonly sieges: string[],
    readonly seance: Seance,
  ) {
    super(`Sièges déjà pris : ${sieges.join(', ')}`);
  }
}

// Ce que la personne a choisi : ses places (avec leur tarif) et la carte pour les payer
export interface CommandeReservation {
  places: PlaceReservee[];
  // Sert uniquement au paiement : elle n'est jamais enregistrée.
  carte: CarteBancaire;
}

@Injectable({
  providedIn: 'root',
})
export class ReservationService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private seances = inject(SeanceService);
  private paiement = inject(PaiementService);

  // Réserve des places en 4 étapes :
  // 1. on relit la séance pour être sûr que les sièges sont encore libres
  // 2. on marque les sièges comme pris dans la séance (personne d'autre ne peut plus les choisir)
  // 3. on paie en ligne
  // 4. on enregistre la réservation de l'utilisateur
  // Si l'étape 3 ou 4 échoue, les sièges bloqués à l'étape 2 sont libérés.
  reserver(seanceId: number, commande: CommandeReservation): Observable<Reservation> {
    const sieges = commande.places.map((p) => p.siege);
    const total = additionner(commande.places.map((p) => p.prix));

    return this.seances.getById(seanceId).pipe(
      switchMap((seance) => {
        if (seanceCommencee(seance)) {
          return throwError(() => new SeanceCommenceeError());
        }
        const dejaPris = sieges.filter((s) => seance.siegesPris.includes(s));
        if (dejaPris.length) {
          return throwError(() => new SiegesDejaPrisError(dejaPris, seance));
        }

        return this.seances.majSiegesPris(seanceId, [...seance.siegesPris, ...sieges]).pipe(
          switchMap(() => this.paiement.payer(commande.carte, total)),
          switchMap((paiement) =>
            this.creer(seanceId, commande.places, total, paiement).pipe(
              // Carte débitée mais réservation impossible : on rembourse avant de signaler l'erreur
              catchError((err) =>
                this.rembourser(paiement).pipe(switchMap(() => throwError(() => err))),
              ),
            ),
          ),
          // Paiement refusé ou réservation impossible : on libère les sièges qu'on venait de prendre
          catchError((err) =>
            this.seances.majSiegesPris(seanceId, seance.siegesPris).pipe(
              catchError(() => of(null)),
              switchMap(() => throwError(() => err)),
            ),
          ),
        );
      }),
    );
  }

  // Annule une réservation en 2 étapes :
  // 1. on supprime la réservation
  // 2. on relit la séance et on libère ses sièges (relue juste avant, pour ne pas
  //    effacer les sièges que d'autres personnes auraient réservés entre-temps)
  annuler(reservation: Reservation) {
    return this.http.delete<void>(`${environment.apiUrl}/reservations/${reservation.id}`).pipe(
      switchMap(() => this.seances.getById(reservation.seanceId)),
      switchMap((seance) =>
        this.seances.majSiegesPris(
          seance.id,
          seance.siegesPris.filter((s) => !reservation.sieges.includes(s)),
        ),
      ),
      map(() => undefined),
    );
  }

  // Réservations de l'utilisateur connecté, avec leur séance, salle et cinéma,
  // de la plus proche à la plus lointaine
  getMesReservations() {
    const url = environment.apiUrl;
    return forkJoin({
      reservations: this.http
        .get<Reservation[]>(`${url}/reservations`, {
          params: { userId: this.auth.currentUser()!.id, _expand: 'seance' },
        })
        .pipe(
          // json-server-auth répond 403 (au lieu de []) quand l'utilisateur n'a encore rien réservé
          catchError((err: HttpErrorResponse) => (err.status === 403 ? of([]) : throwError(() => err))),
        ),
      salles: this.http.get<Salle[]>(`${url}/salles`),
      cinemas: this.http.get<Cinema[]>(`${url}/cinemas`),
    }).pipe(
      map(({ reservations, salles, cinemas }) =>
        reservations
          .filter((r) => r.seance)
          .map((r) => ({
            ...r,
            seance: {
              ...r.seance!,
              salle: salles.find((s) => s.id === r.seance!.salleId),
              cinema: cinemas.find((c) => c.id === r.seance!.cinemaId),
            },
          }))
          .sort((a, b) => (a.seance.date + a.seance.heure).localeCompare(b.seance.date + b.seance.heure)),
      ),
    );
  }

  private rembourser(paiement: Paiement): Observable<unknown> {
    // Si le remboursement échoue lui aussi, on garde l'erreur d'origine : il faudra le faire à la main
    return this.paiement.rembourser(paiement).pipe(catchError(() => of(null)));
  }

  private creer(seanceId: number, places: PlaceReservee[], total: number, paiement: Paiement) {
    const reservation: Omit<Reservation, 'id'> = {
      userId: this.auth.currentUser()!.id,
      seanceId,
      sieges: places.map((p) => p.siege),
      places,
      total,
      paiement,
      createdAt: new Date().toISOString(),
    };
    return this.http.post<Reservation>(`${environment.apiUrl}/reservations`, reservation);
  }
}