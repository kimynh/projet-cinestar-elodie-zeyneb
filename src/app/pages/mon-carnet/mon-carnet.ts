import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { CATEGORIES_CARNET, StatutCarnet } from '../../core/models/carnet.model';
import { Movie } from '../../core/models/movie.model';
import { CarnetService } from '../../core/services/carnet.service';
import { TmdbService } from '../../core/services/tmdb.service';
import { MovieCard } from '../../shared/components/movie-card/movie-card';
import { SqueletteFilms } from '../../shared/components/squelette-films/squelette-films';

@Component({
  selector: 'app-mon-carnet',
  imports: [MovieCard, SqueletteFilms, RouterLink],
  templateUrl: './mon-carnet.html',
  styleUrl: './mon-carnet.scss',
})
export class MonCarnet {
  private carnet = inject(CarnetService);
  private tmdb = inject(TmdbService);

  protected categories = CATEGORIES_CARNET;
  protected onglet = signal<StatutCarnet>('a-voir');

  // Films TMDB rangés par id (titre, affiche, note…)
  private films = signal<Record<number, Movie>>({});
  protected chargement = signal(true);
  protected erreur = signal(false);

  // Nombre de films par catégorie, pour les compteurs des onglets
  protected compteurs = computed(() => {
    const compte: Partial<Record<StatutCarnet, number>> = {};
    for (const e of this.carnet.entrees()) {
      compte[e.statut] = (compte[e.statut] ?? 0) + 1;
    }
    return compte;
  });

  // Films de l'onglet choisi, les derniers classés d'abord.
  // Si on change le classement d'un film depuis une carte, il change d'onglet tout de suite.
  protected filmsOnglet = computed(() =>
    this.carnet
      .entrees()
      .filter((e) => e.statut === this.onglet())
      .sort((a, b) => b.modifieLe.localeCompare(a.modifieLe))
      .map((e) => this.films()[e.tmdbId])
      .filter((film): film is Movie => !!film),
  );

  protected categorieActive = computed(() => this.categories.find((c) => c.id === this.onglet())!);

  constructor() {
    this.charger();
  }

  protected charger() {
    this.chargement.set(true);
    this.erreur.set(false);

    this.carnet.charger().subscribe({
      next: (entrees) => {
        const ids = [...new Set(entrees.map((e) => e.tmdbId))];
        if (!ids.length) {
          this.chargement.set(false);
          return;
        }
        // Un film qui ne répond pas est simplement ignoré, les autres s'affichent
        forkJoin(
          ids.map((id) => this.tmdb.getMovie(id).pipe(catchError(() => of(null)))),
        ).subscribe((films) => {
          const parId: Record<number, Movie> = {};
          films.forEach((f) => f && (parId[f.id] = f));
          this.films.set(parId);
          this.chargement.set(false);
        });
      },
      error: () => {
        this.erreur.set(true);
        this.chargement.set(false);
      },
    });
  }
}
