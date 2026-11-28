import { Component, computed, inject, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { trouverCategorie } from '../../../core/models/carnet.model';
import { Movie } from '../../../core/models/movie.model';
import { CarnetService } from '../../../core/services/carnet.service';
import { tmdbImage } from '../../tmdb-image';
import { FavoriButton } from '../favori-button/favori-button';

@Component({
  selector: 'app-movie-card',
  imports: [RouterLink, DecimalPipe, FavoriButton],
  templateUrl: './movie-card.html',
  styleUrl: './movie-card.scss',
})
export class MovieCard {
  private carnet = inject(CarnetService);

  movie = input.required<Movie>();

  // Catégorie du carnet où l'utilisateur a rangé ce film (affichée en badge sur l'affiche)
  protected categorie = computed(() => {
    const statut = this.carnet.statutDe(this.movie().id);
    return statut ? trouverCategorie(statut) : null;
  });

  protected affiche = computed(() => tmdbImage(this.movie().poster_path, 'w342'));
  protected annee = computed(() => this.movie().release_date?.slice(0, 4));

  // Variante de couleur de l'affiche par défaut, pour que la grille ne soit pas uniforme
  protected teinte = computed(() => this.movie().id % 4);
}
