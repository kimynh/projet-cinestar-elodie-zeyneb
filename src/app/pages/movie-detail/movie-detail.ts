import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of, switchMap, tap } from 'rxjs';
import { DureePipe } from '../../shared/pipes/duree-pipe';
import { tmdbImage } from '../../shared/tmdb-image';
import { Loader } from '../../shared/components/loader/loader';
import { CastMember, Movie } from '../../core/models/movie.model';
import { Review } from '../../core/models/review.model';
import { Seance } from '../../core/models/seance.model';
import { TmdbService } from '../../core/services/tmdb.service';
import { SeanceService } from '../../core/services/seance.service';
import { nomDuJour } from '../../core/utils/seance';
import { FavoriButton } from '../../shared/components/favori-button/favori-button';
import { BandeAnnonce } from './bande-annonce/bande-annonce';
import { ClassementFilm } from '../../shared/components/classement-film/classement-film';

interface GroupeSeances {
  cinema: string;
  jours: { date: string; seances: Seance[] }[];
}

@Component({
  selector: 'app-movie-detail',
  imports: [
    RouterLink,
    DatePipe,
    DecimalPipe,
    DureePipe,
    Loader,
    FavoriButton,
    BandeAnnonce,
    ClassementFilm,
  ],
  templateUrl: './movie-detail.html',
  styleUrl: './movie-detail.scss',
})
export class MovieDetail {
  private tmdb = inject(TmdbService);
  private seanceService = inject(SeanceService);

  // Paramètre :id de la route
  id = input.required<string>();

  protected film = signal<Movie | null>(null);
  protected casting = signal<CastMember[]>([]);
  protected avis = signal<Review[]>([]);
  protected seances = signal<Seance[]>([]);
  // Identifiant YouTube de la bande-annonce (null si le film n'en a pas)
  protected bandeAnnonce = signal<string | null>(null);
  protected bandeAnnonceOuverte = signal(false);
  protected chargement = signal(true);
  protected erreur = signal(false);

  protected affiche = computed(() => tmdbImage(this.film()?.poster_path, 'w500'));
  protected fond = computed(() => tmdbImage(this.film()?.backdrop_path, 'w1280'));
  protected tmdbImage = tmdbImage;

  // Avis dont le texte est déplié (« Lire la suite »)
  protected avisOuverts = signal<string[]>([]);

  // Jours qui ont au moins une séance, du plus proche au plus lointain, avec leur nombre de séances
  protected jours = computed(() => {
    const parDate = new Map<string, number>();
    for (const s of this.seances()) {
      parDate.set(s.date, (parDate.get(s.date) ?? 0) + 1);
    }
    return [...parDate].map(([date, nombre]) => ({ date, nombre, nom: nomDuJour(date) }));
  });

  // Jour sélectionné : le plus proche par défaut, et de nouveau le plus proche quand on change de film
  protected jourChoisi = linkedSignal(() => this.jours()[0]?.date ?? null);

  // Séances du jour choisi, regroupées par cinéma
  protected groupes = computed<GroupeSeances[]>(() => {
    const parCinema = new Map<number, { nom: string; jours: Map<string, Seance[]> }>();
    for (const s of this.seances().filter((seance) => seance.date === this.jourChoisi())) {
      const groupe = parCinema.get(s.cinemaId) ?? {
        nom: s.cinema?.nom ?? 'Cinéma',
        jours: new Map<string, Seance[]>(),
      };
      groupe.jours.set(s.date, [...(groupe.jours.get(s.date) ?? []), s]);
      parCinema.set(s.cinemaId, groupe);
    }
    return [...parCinema.values()].map(({ nom, jours }) => ({
      cinema: nom,
      jours: [...jours].map(([date, seances]) => ({ date, seances })),
    }));
  });

  constructor() {
    // À chaque changement de :id (ex. clic sur un autre film), on recharge tout
    toObservable(this.id)
      .pipe(
        tap(() => {
          this.chargement.set(true);
          this.erreur.set(false);
          this.avisOuverts.set([]);
          this.bandeAnnonceOuverte.set(false);
        }),
        switchMap((id) => {
          const filmId = +id;
          // forkJoin lance les 5 appels en même temps et attend qu'ils soient tous finis.
          // Si le casting, les avis, les séances ou la bande-annonce échouent, la fiche s'affiche sans.
          return forkJoin({
            film: this.tmdb.getMovie(filmId),
            casting: this.tmdb.getCredits(filmId).pipe(catchError(() => of([] as CastMember[]))),
            avis: this.tmdb.getReviews(filmId).pipe(catchError(() => of([] as Review[]))),
            seances: this.seanceService
              .getByFilm(filmId)
              .pipe(catchError(() => of([] as Seance[]))),
            bandeAnnonce: this.tmdb.getBandeAnnonce(filmId).pipe(catchError(() => of(null))),
          }).pipe(catchError(() => of(null)));
        }),
        takeUntilDestroyed(),
      )
      .subscribe((donnees) => {
        if (donnees) {
          this.film.set(donnees.film);
          this.casting.set(donnees.casting);
          this.avis.set(donnees.avis);
          this.seances.set(donnees.seances);
          this.bandeAnnonce.set(donnees.bandeAnnonce);
        } else {
          this.film.set(null);
          this.erreur.set(true);
        }
        this.chargement.set(false);
      });
  }

  protected basculerAvis(id: string) {
    this.avisOuverts.update((ids) =>
      ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id],
    );
  }
}
