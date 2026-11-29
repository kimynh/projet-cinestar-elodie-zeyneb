import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { Movie } from '../../core/models/movie.model';
import { Reservation } from '../../core/models/reservation.model';
import { ReservationService } from '../../core/services/reservation.service';
import { TmdbService } from '../../core/services/tmdb.service';
import { seanceCommencee } from '../../core/utils/seance';
import { Billet } from '../../shared/components/billet/billet';
import { Loader } from '../../shared/components/loader/loader';
import { tmdbImage } from '../../shared/tmdb-image';
import { Annulation } from './annulation/annulation';
import { CarteReservation } from './carte-reservation/carte-reservation';

@Component({
  selector: 'app-my-bookings',
  imports: [Billet, Annulation, CarteReservation, Loader, CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './my-bookings.html',
  styleUrl: './my-bookings.scss',
})
export class MyBookings {
  private reservationService = inject(ReservationService);
  private tmdb = inject(TmdbService);

  protected reservations = signal<Reservation[]>([]);
  // Films TMDB rangés par id, pour afficher titre et affiche
  protected films = signal<Record<number, Movie>>({});
  protected chargement = signal(true);
  protected erreur = signal(false);

  protected onglet = signal<'a-venir' | 'historique'>('a-venir');

  // Séances à venir : la plus proche en premier (ordre renvoyé par le service)
  protected aVenir = computed(() => this.reservations().filter((r) => !seanceCommencee(r.seance!)));

  // Séances passées : la plus récente en premier
  protected historique = computed(() =>
    this.reservations()
      .filter((r) => seanceCommencee(r.seance!))
      .reverse(),
  );

  // Historique regroupé par mois (« novembre 2026 »…)
  protected historiqueParMois = computed(() => {
    const mois: { cle: string; premierJour: string; reservations: Reservation[] }[] = [];
    for (const r of this.historique()) {
      const cle = r.seance!.date.slice(0, 7);
      let groupe = mois.find((m) => m.cle === cle);
      if (!groupe) {
        groupe = { cle, premierJour: `${cle}-01`, reservations: [] };
        mois.push(groupe);
      }
      groupe.reservations.push(r);
    }
    return mois;
  });

  // Le résumé en haut de l'historique
  protected bilan = computed(() => {
    const passees = this.historique();
    return {
      seances: passees.length,
      films: new Set(passees.map((r) => r.seance!.tmdbId)).size,
      places: passees.reduce((total, r) => total + r.sieges.length, 0),
      // Les réservations faites avant l'ajout du paiement n'ont pas de montant
      depense: passees.reduce((total, r) => total + (r.total ?? r.paiement?.montant ?? 0), 0),
    };
  });

  // Réservation dont le billet électronique est affiché
  protected billetOuvert = signal<Reservation | null>(null);
  private fenetre = viewChild.required<ElementRef<HTMLDialogElement>>('fenetre');

  // Réservation pour laquelle on demande « Annuler ce billet ? »
  protected aAnnuler = signal<Reservation | null>(null);
  // Billet en train de se déchirer, juste avant de disparaître de la liste
  protected dechire = signal<number | null>(null);
  // Message affiché quelques secondes en bas de l'écran
  protected message = signal<string | null>(null);
  private minuteurs: ReturnType<typeof setTimeout>[] = [];

  protected image = tmdbImage;

  constructor() {
    this.charger();
    inject(DestroyRef).onDestroy(() => this.minuteurs.forEach(clearTimeout));
  }

  protected charger() {
    this.chargement.set(true);
    this.erreur.set(false);

    this.reservationService.getMesReservations().subscribe({
      next: (reservations) => {
        this.reservations.set(reservations);
        // Rien à venir mais des séances passées : on ouvre directement l'historique
        if (!this.aVenir().length && this.historique().length) {
          this.onglet.set('historique');
        }
        this.chargement.set(false);
        this.chargerFilms(reservations);
      },
      error: () => {
        this.erreur.set(true);
        this.chargement.set(false);
      },
    });
  }

  // Un seul appel TMDB par film, même s'il a plusieurs réservations
  private chargerFilms(reservations: Reservation[]) {
    const ids = [...new Set(reservations.map((r) => r.seance!.tmdbId))];
    if (!ids.length) {
      return;
    }
    forkJoin(ids.map((id) => this.tmdb.getMovie(id).pipe(catchError(() => of(null))))).subscribe(
      (films) => {
        const parId: Record<number, Movie> = {};
        films.forEach((f) => f && (parId[f.id] = f));
        this.films.set(parId);
      },
    );
  }

  protected filmDe(r: Reservation): Movie | null {
    return this.films()[r.seance!.tmdbId] ?? null;
  }

  protected voirBillet(r: Reservation) {
    this.billetOuvert.set(r);
    this.fenetre().nativeElement.showModal();
  }

  protected apresAnnulation(r: Reservation) {
    this.dechire.set(r.id);
    const pluriel = r.sieges.length > 1;
    this.message.set(
      `Billet annulé : ${pluriel ? 'les places' : 'la place'} ${r.sieges.join(', ')} ${pluriel ? 'sont' : 'est'} à nouveau ${pluriel ? 'libres' : 'libre'}.`,
    );
    this.minuteurs.push(
      // Le temps de l'animation de déchirure, puis le billet quitte la liste
      setTimeout(() => {
        this.reservations.update((liste) => liste.filter((x) => x.id !== r.id));
        this.dechire.set(null);
      }, 600),
      setTimeout(() => this.message.set(null), 5000),
    );
  }
}
