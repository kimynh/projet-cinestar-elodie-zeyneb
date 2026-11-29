import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import {
  EMPTY,
  Observable,
  catchError,
  filter,
  finalize,
  of,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import { environment } from '../../../environments/environment';
import { EntreeCarnet, StatutCarnet } from '../models/carnet.model';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root',
})
export class CarnetService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private url = `${environment.apiUrl}/carnet`;

  // Carnet de l'utilisateur connecté, gardé en mémoire pour que la fiche film,
  // les cartes et la page « Mon carnet » restent synchronisées
  private liste = signal<EntreeCarnet[]>([]);
  readonly entrees = this.liste.asReadonly();

  private statuts = computed(() => new Map(this.liste().map((e) => [e.tmdbId, e.statut])));

  // Films dont le classement est en cours d'enregistrement : évite les doubles clics
  private enCours = new Set<number>();

  constructor() {
    // À la connexion on charge le carnet, à la déconnexion on le vide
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

  statutDe(tmdbId: number): StatutCarnet | null {
    return this.statuts().get(tmdbId) ?? null;
  }

  charger(): Observable<EntreeCarnet[]> {
    return this.http
      .get<EntreeCarnet[]>(this.url, { params: { userId: this.auth.currentUser()!.id } })
      .pipe(
        // json-server-auth répond 403 (au lieu de []) quand le carnet est encore vide
        catchError((err: HttpErrorResponse) =>
          err.status === 403 ? of([] as EntreeCarnet[]) : throwError(() => err),
        ),
        tap((entrees) => this.liste.set(entrees)),
      );
  }

  // Range le film dans une catégorie. Choisir la catégorie qu'il a déjà le retire du carnet.
  classer(tmdbId: number, statut: StatutCarnet): Observable<unknown> {
    if (this.enCours.has(tmdbId)) {
      return EMPTY;
    }
    this.enCours.add(tmdbId);

    const existante = this.liste().find((e) => e.tmdbId === tmdbId);
    const requete = !existante
      ? this.ajouter(tmdbId, statut)
      : existante.statut === statut
        ? this.retirer(existante)
        : this.changer(existante, statut);
    return requete.pipe(finalize(() => this.enCours.delete(tmdbId)));
  }

  private ajouter(tmdbId: number, statut: StatutCarnet) {
    const entree: Omit<EntreeCarnet, 'id'> = {
      userId: this.auth.currentUser()!.id,
      tmdbId,
      statut,
      modifieLe: new Date().toISOString(),
    };
    return this.http
      .post<EntreeCarnet>(this.url, entree)
      .pipe(tap((creee) => this.liste.update((l) => [...l, creee])));
  }

  private changer(entree: EntreeCarnet, statut: StatutCarnet) {
    return this.http
      .patch<EntreeCarnet>(`${this.url}/${entree.id}`, {
        statut,
        modifieLe: new Date().toISOString(),
      })
      .pipe(tap((maj) => this.liste.update((l) => l.map((e) => (e.id === maj.id ? maj : e)))));
  }

  private retirer(entree: EntreeCarnet) {
    return this.http
      .delete(`${this.url}/${entree.id}`)
      .pipe(tap(() => this.liste.update((l) => l.filter((e) => e.id !== entree.id))));
  }
}
