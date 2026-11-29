import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Movie } from '../../../core/models/movie.model';
import { Reservation, placesAvecPack } from '../../../core/models/reservation.model';
import { delaiAvantSeance, seanceCommencee, seanceImminente } from '../../../core/utils/seance';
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

  // Heure actuelle, rafraîchie toutes les 30 secondes pour faire avancer le compte à rebours
  private maintenant = signal(new Date());

  // Séance commencée : le billet passe dans l'historique et ne peut plus être annulé
  protected passee = computed(() => seanceCommencee(this.reservation().seance!, this.maintenant()));
  // « Dans 2 h 15 », « Demain à 20:30 »…
  protected delai = computed(() => delaiAvantSeance(this.reservation().seance!, this.maintenant()));
  protected imminente = computed(() =>
    seanceImminente(this.reservation().seance!, this.maintenant()),
  );

  protected placesPack = computed(() => placesAvecPack(this.reservation()));

  protected image = tmdbImage;

  constructor() {
    const minuteur = setInterval(() => this.maintenant.set(new Date()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(minuteur));
  }
}
