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
import { PackService } from './pack.service';
import { PaiementService } from './paiement.service';
import { SeanceService } from './seance.service';

// Erreur levée quand la séance a commencé avant la fin de la réservation
export class SeanceCommenceeError extends Error {
  constructor() {
    super('La séance a déjà commencé');
  }
}

// Erreur levée quand quelqu'un a pris un des sièges entre-temps
export class SiegesDejaPrisError extends Error {
  constructor(
    readonly sieges: string[],
    readonly seance: Seance,
  ) {
    super(`Sièges déjà pris : ${sieges.join(', ')}`);
  }
}

// Ce que la personne a choisi : ses places (avec leur tarif, ou un pack) et la carte pour payer le reste
export interface CommandeReservation {
  places: PlaceReservee[];
  // Sert uniquement au paiement : elle n'est jamais enregistrée.
  // Inutile quand toutes les places sont payées avec un pack.
  carte?: CarteBancaire;
}

@Injectable({
  providedIn: 'root',
})
export class ReservationService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private seances = inject(SeanceService);
  private paiement = inject(PaiementService);
  private packs = inject(PackService);

  // Réserve des places en 5 étapes :
  // 1. on relit la séance pour être sûr que les sièges sont encore libres
  // 2. on marque les sièges comme pris dans la séance (personne d'autre ne peut plus les choisir)
  // 3. on décompte les places payées avec un pack
  // 4. on paie le reste en ligne (rien à payer si le pack couvre tout)
  // 5. on enregistre la réservation de l'utilisateur
  // Si une étape échoue, on défait les précédentes : remboursement, places rendues au pack, sièges libérés.
  reserver(seanceId: number, commande: CommandeReservation): Observable<Reservation> {
    const sieges = commande.places.map((p) => p.siege);
    const total = additionner(commande.places.map((p) => p.prix));
    const placesPack = commande.places.filter((p) => p.packId);
    const packId = placesPack[0]?.packId;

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
          switchMap(() => (packId ? this.packs.consommer(packId, placesPack.length) : of(null))),
          switchMap(() =>
            this.payerEtCreer(seanceId, commande, total).pipe(
              // Paiement refusé ou réservation impossible : on rend ses places au pack
              catchError((err) =>
                packId
                  ? this.packs.recrediter(packId, placesPack.length).pipe(
                      catchError(() => of(null)),
                      switchMap(() => throwError(() => err)),
                    )
                  : throwError(() => err),
              ),
            ),
          ),
          // Quelle que soit l'étape qui a échoué, on libère les sièges qu'on venait de prendre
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

  private payerEtCreer(
    seanceId: number,
    commande: CommandeReservation,
    total: number,
  ): Observable<Reservation> {
    // Tout est payé avec le pack : pas de passage par la banque
    if (total === 0) {
      return this.creer(seanceId, commande.places, total);
    }
    return this.paiement.payer(commande.carte!, total).pipe(
      switchMap((paiement) =>
        this.creer(seanceId, commande.places, total, paiement).pipe(
          // Carte débitée mais réservation impossible : on rembourse avant de signaler l'erreur
          catchError((err) =>
            this.rembourser(paiement).pipe(switchMap(() => throwError(() => err))),
          ),
        ),
      ),
    );
  }

  // Annule une réservation en 3 étapes :
  // 1. on supprime la réservation
  // 2. on relit la séance et on libère ses sièges (relue juste avant, pour ne pas
  //    effacer les sièges que d'autres personnes auraient réservés entre-temps)
  // 3. on rend au pack les places qui avaient été payées avec lui
  annuler(reservation: Reservation) {
    return this.http.delete<void>(`${environment.apiUrl}/reservations/${reservation.id}`).pipe(
      switchMap(() => this.seances.getById(reservation.seanceId)),
      switchMap((seance) =>
        this.seances.majSiegesPris(
          seance.id,
          seance.siegesPris.filter((s) => !reservation.sieges.includes(s)),
        ),
      ),
      switchMap(() => this.rendreAuxPacks(reservation)),
      map(() => undefined),
    );
  }

  private rendreAuxPacks(reservation: Reservation) {
    const parPack = new Map<number, number>();
    for (const p of reservation.places ?? []) {
      if (p.packId) {
        parPack.set(p.packId, (parPack.get(p.packId) ?? 0) + 1);
      }
    }
    const rendus = [...parPack].map(([packId, nombre]) => this.packs.recrediter(packId, nombre));
    return rendus.length ? forkJoin(rendus) : of([]);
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
          catchError((err: HttpErrorResponse) =>
            err.status === 403 ? of([]) : throwError(() => err),
          ),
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
          .sort((a, b) =>
            (a.seance.date + a.seance.heure).localeCompare(b.seance.date + b.seance.heure),
          ),
      ),
    );
  }

  private rembourser(paiement: Paiement): Observable<unknown> {
    // Si le remboursement échoue lui aussi, on garde l'erreur d'origine : il faudra le faire à la main
    return this.paiement.rembourser(paiement).pipe(catchError(() => of(null)));
  }

  private creer(seanceId: number, places: PlaceReservee[], total: number, paiement?: Paiement) {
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
