import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, of, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CastMember, Genre, Movie, Video } from '../models/movie.model';
import { Review } from '../models/review.model';

@Injectable({
  providedIn: 'root',
})
export class TmdbService {
  private http = inject(HttpClient);

  // Films actuellement à l'affiche en France
  getNowPlaying() {
    return this.http
      .get<{ results: Movie[] }>(`${environment.tmdbUrl}/movie/now_playing`, {
        params: { region: 'FR' },
      })
      .pipe(map((rep) => rep.results));
  }

  // Films dont le titre correspond au texte tapé
  searchMovies(texte: string) {
    return this.http
      .get<{ results: Movie[] }>(`${environment.tmdbUrl}/search/movie`, {
        params: { query: texte, include_adult: false },
      })
      .pipe(map((rep) => rep.results));
  }

  // Liste des genres (Action, Comédie, ...)
  getGenres() {
    return this.http
      .get<{ genres: Genre[] }>(`${environment.tmdbUrl}/genre/movie/list`)
      .pipe(map((rep) => rep.genres));
  }

  // Détail d'un film : résumé, durée, genres...
  getMovie(id: number) {
    return this.http.get<Movie>(`${environment.tmdbUrl}/movie/${id}`);
  }

  // Les 12 premiers acteurs
  getCredits(id: number) {
    return this.http
      .get<{ cast: CastMember[] }>(`${environment.tmdbUrl}/movie/${id}/credits`)
      .pipe(map((rep) => rep.cast.slice(0, 12)));
  }

  // Avis : la plupart sont en anglais, donc on demande l'anglais
  // (avec fr-FR la liste serait presque toujours vide)
  getReviews(id: number) {
    return this.http
      .get<{ results: Review[] }>(`${environment.tmdbUrl}/movie/${id}/reviews`, {
        params: { language: 'en-US' },
      })
      .pipe(map((rep) => rep.results));
  }

  // Identifiant YouTube de la bande-annonce : en français si possible, sinon en version originale
  getBandeAnnonce(id: number) {
    return this.videos(id).pipe(switchMap((cle) => (cle ? of(cle) : this.videos(id, 'en-US'))));
  }

  private videos(id: number, language?: string) {
    return this.http
      .get<{ results: Video[] }>(`${environment.tmdbUrl}/movie/${id}/videos`, {
        params: language ? { language } : {},
      })
      .pipe(map((rep) => choisirBandeAnnonce(rep.results)));
  }
}

// Une bande-annonce YouTube, de préférence officielle ; à défaut un teaser
function choisirBandeAnnonce(videos: Video[]): string | null {
  const youtube = videos.filter((v) => v.site === 'YouTube');
  const ordre = (v: Video) =>
    (v.type === 'Trailer' ? 0 : v.type === 'Teaser' ? 2 : 4) + (v.official ? 0 : 1);
  const meilleure = youtube
    .filter((v) => v.type === 'Trailer' || v.type === 'Teaser')
    .sort((a, b) => ordre(a) - ordre(b))[0];
  return meilleure?.key ?? null;
}
