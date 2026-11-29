import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, catchError, filter, map, of, switchMap, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  PackAchete,
  PackId,
  VALIDITE_PACK_MOIS,
  genererCode,
  normaliserCode,
  packExpire,
  packUtilisable,
  trouverPack,
} from '../models/pack.model';
import { CarteBancaire } from '../models/paiement.model';
import { AuthService } from './auth.service';
import { PaiementService } from './paiement.service';

// Le code saisi ne correspond à aucun pack
export class CodeInconnuError extends Error {
  constructor() {
    super('Code inconnu');
  }
}

// Le pack n'a plus de place ou a expiré
export class PackInutilisableError extends Error {
  constructor(readonly pack: PackAchete) {
    super(packExpire(pack) ? 'Pack expiré' : 'Pack épuisé');
  }
}

// Le pack n'a plus assez de places (elles ont été utilisées entre-temps, par exemple avec le code)
export class PackInsuffisantError extends Error {
  constructor(readonly pack: PackAchete) {
    super('Pas assez de places dans le pack');
  }
}

// Le code activé est celui d'un pack déjà dans le compte
export class PackDejaDansLeCompteError extends Error {
  constructor() {
    super('Pack déjà dans le compte');
  }
}

// ⚠️ API de démonstration : pour que les codes cadeaux marchent d'un compte à l'autre, la collection
// « packs » est lisible et modifiable par tout utilisateur connecté (permission 660 dans routes.json).
// Une vraie application vérifierait les codes et décompterait les places côté serveur.
@Injectable({
  providedIn: 'root',
})
export class PackService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private paiement = inject(PaiementService);
  private url = `${environment.apiUrl}/packs`;

  // Packs de l'utilisateur connecté (achetés pour lui, offerts, ou reçus avec un code)
  private liste = signal<PackAchete[]>([]);
  readonly mesPacks = this.liste.asReadonly();

  // Ceux qu'il peut utiliser pour payer une réservation (pas les packs achetés pour être offerts)
  readonly utilisables = computed(() =>
    this.liste().filter((p) => !p.aOffrir && packUtilisable(p)),
  );

  constructor() {
    // À la connexion on charge les packs, à la déconnexion on les vide
    toObservable(this.auth.currentUser)
      .pipe(
        tap((user) => {
          if (!user) {
            this.liste.set([]);
          }
        }),
        filter((user) => user !== null),
        switchMap(() => this.charger().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  charger(): Observable<PackAchete[]> {
    return this.http
      .get<PackAchete[]>(this.url, {
        params: { userId: this.auth.currentUser()!.id, _sort: 'acheteLe', _order: 'desc' },
      })
      .pipe(tap((packs) => this.liste.set(packs)));
  }

  // Paie le pack par carte puis l'enregistre avec un code. Remboursé si l'enregistrement échoue.
  acheter(formule: PackId, aOffrir: boolean, carte: CarteBancaire): Observable<PackAchete> {
    const pack = trouverPack(formule);
    return this.paiement.payer(carte, pack.prix).pipe(
      switchMap((paiement) => {
        const acheteLe = new Date();
        const expireLe = new Date(acheteLe);
        expireLe.setMonth(expireLe.getMonth() + VALIDITE_PACK_MOIS);
        const achat: Omit<PackAchete, 'id'> = {
          userId: this.auth.currentUser()!.id,
          formule,
          code: genererCode(),
          places: pack.places,
          placesRestantes: pack.places,
          acheteLe: acheteLe.toISOString(),
          expireLe: expireLe.toISOString(),
          aOffrir,
          paiement,
        };
        return this.http.post<PackAchete>(this.url, achat).pipe(
          catchError((err) =>
            this.paiement.rembourser(paiement).pipe(
              catchError(() => of(null)),
              switchMap(() => throwError(() => err)),
            ),
          ),
        );
      }),
      tap((achete) => this.liste.update((l) => [achete, ...l])),
    );
  }

  // Retrouve un pack utilisable à partir de son code (pour payer une réservation)
  trouverParCode(saisie: string): Observable<PackAchete> {
    return this.http.get<PackAchete[]>(this.url, { params: { code: normaliserCode(saisie) } }).pipe(
      switchMap(([pack]) => {
        if (!pack) {
          return throwError(() => new CodeInconnuError());
        }
        return packUtilisable(pack) ? of(pack) : throwError(() => new PackInutilisableError(pack));
      }),
    );
  }

  // Ajoute à son compte un pack reçu en cadeau
  activer(saisie: string): Observable<PackAchete> {
    const moi = this.auth.currentUser()!.id;
    return this.trouverParCode(saisie).pipe(
      switchMap((pack) =>
        pack.userId === moi && !pack.aOffrir
          ? throwError(() => new PackDejaDansLeCompteError())
          : this.http.patch<PackAchete>(`${this.url}/${pack.id}`, { userId: moi, aOffrir: false }),
      ),
      tap((pack) => this.liste.update((l) => [pack, ...l.filter((p) => p.id !== pack.id)])),
    );
  }

  // Retire des places du pack. Il est relu juste avant : ses places ont pu servir entre-temps.
  consommer(packId: number, nombre: number): Observable<PackAchete> {
    return this.http.get<PackAchete>(`${this.url}/${packId}`).pipe(
      switchMap((pack) => {
        if (!packUtilisable(pack)) {
          return throwError(() => new PackInutilisableError(pack));
        }
        if (pack.placesRestantes < nombre) {
          return throwError(() => new PackInsuffisantError(pack));
        }
        return this.majPlaces(pack, pack.placesRestantes - nombre);
      }),
    );
  }

  // Rend des places au pack (réservation annulée ou échouée), sans dépasser sa taille d'origine
  recrediter(packId: number, nombre: number): Observable<PackAchete> {
    return this.http
      .get<PackAchete>(`${this.url}/${packId}`)
      .pipe(
        switchMap((pack) =>
          this.majPlaces(pack, Math.min(pack.places, pack.placesRestantes + nombre)),
        ),
      );
  }

  private majPlaces(pack: PackAchete, placesRestantes: number) {
    return this.http.patch<PackAchete>(`${this.url}/${pack.id}`, { placesRestantes }).pipe(
      map((maj) => ({ ...pack, ...maj })),
      // Mise à jour de « Mes packs » si le pack est à moi (il peut venir d'un code)
      tap((maj) => this.liste.update((l) => l.map((p) => (p.id === maj.id ? maj : p)))),
    );
  }
}
