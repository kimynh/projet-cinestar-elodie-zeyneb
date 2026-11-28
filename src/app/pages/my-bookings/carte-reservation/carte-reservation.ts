import { Component, computed, input, output } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Movie } from '../../../core/models/movie.model';
import { Reservation } from '../../../core/models/reservation.model';
import { seanceCommencee } from '../../../core/utils/seance';
import { tmdbImage } from '../../../shared/tmdb-image';

// Une réservation dans « Mes réservations », en forme de billet avec son talon
@Component({
  selector: 'app-carte-reservation',
  imports: [CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './carte-reservation.html',
  styleUrl: './carte-reservation.scss',
})
export class CarteReservation {
  reservation = input.required<Reservation>();
  film = input<Movie | null>(null);

  voirBillet = output();
  annuler = output();

  // Séance commencée : le billet passe dans l'historique et ne peut plus être annulé
  protected passee = computed(() => seanceCommencee(this.reservation().seance!));

  protected image = tmdbImage;
}
