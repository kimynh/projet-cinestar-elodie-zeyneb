import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { Movie } from '../../core/models/movie.model';
import { PackAchete, couvrirAvecPack } from '../../core/models/pack.model';
import { CarteBancaire } from '../../core/models/paiement.model';
import { PlaceReservee, Reservation } from '../../core/models/reservation.model';
import { Seance } from '../../core/models/seance.model';
import { TARIFS, TarifId, additionner, trouverTarif } from '../../core/models/tarif.model';
import {
  PackInsuffisantError,
  PackInutilisableError,
  PackService,
} from '../../core/services/pack.service';
import { PaiementRefuseError } from '../../core/services/paiement.service';
import {
  ReservationService,
  SeanceCommenceeError,
  SiegesDejaPrisError,
} from '../../core/services/reservation.service';
import { SeanceService } from '../../core/services/seance.service';
import { TmdbService } from '../../core/services/tmdb.service';
import { seanceCommencee } from '../../core/utils/seance';
import { tmdbImage } from '../../shared/tmdb-image';
import { Loader } from '../../shared/components/loader/loader';
import { SeatMap } from '../../shared/components/seat-map/seat-map';
import { BookingConfirmation } from './booking-confirmation/booking-confirmation';
import { ChoixPack } from './choix-pack/choix-pack';
import { PaiementCarte } from '../../shared/components/paiement-carte/paiement-carte';

@Component({
  selector: 'app-booking',
  imports: [
    SeatMap,
    Loader,
    BookingConfirmation,
    ChoixPack,
    PaiementCarte,
    DatePipe,
    CurrencyPipe,
    RouterLink,
  ],
  templateUrl: './booking.html',
  styleUrl: './booking.scss',
})
export class Booking {
  private seances = inject(SeanceService);
  private tmdb = inject(TmdbService);
  private reservations = inject(ReservationService);
  private packs = inject(PackService);

  // Paramètre :seanceId de la route
  seanceId = input.required<string>();

  protected seance = signal<Seance | null>(null);
  protected film = signal<Movie | null>(null);
  // Bannière du film, affichée en fondu derrière la page
  protected fond = computed(() => tmdbImage(this.film()?.backdrop_path, 'w1280'));
  protected chargement = signal(true);
  protected erreurChargement = signal(false);
  // Séance déjà commencée : on ne peut plus la réserver (ancien lien, page restée ouverte…)
  protected commencee = signal(false);

  protected siegesChoisis = signal<string[]>([]);
  protected enCours = signal(false);
  protected erreur = signal<string | null>(null);

  // Tarifs proposés, et tarif choisi pour chaque siège (plein tarif tant qu'on n'a rien changé)
  protected tarifs = TARIFS;
  private tarifsChoisis = signal<Record<string, TarifId>>({});

  // Pack utilisé pour payer tout ou partie des places (choisi dans le récapitulatif)
  protected pack = signal<PackAchete | null>(null);

  // Les places à réserver : un siège, son tarif et son prix (0 si le pack la couvre)
  protected places = computed<PlaceReservee[]>(() =>
    couvrirAvecPack(
      this.siegesChoisis().map((siege) => {
        const tarif = trouverTarif(this.tarifsChoisis()[siege]);
        return { siege, tarifId: tarif.id, prix: tarif.prix };
      }),
      this.pack(),
    ),
  );
  protected total = computed(() => additionner(this.places().map((p) => p.prix)));

  // Fenêtre de saisie de la carte bancaire
  protected paiementOuvert = signal(false);
  protected erreurPaiement = signal<string | null>(null);

  // Réservation enregistrée : affiche la fenêtre de confirmation
  protected confirmation = signal<Reservation | null>(null);

  constructor() {
    // Recharge la séance si l'id change dans l'URL
    effect(() => {
      const id = +this.seanceId();
      untracked(() => this.charger(id));
    });
  }

  protected charger(id: number) {
    this.chargement.set(true);
    this.erreurChargement.set(false);

    this.seances.getById(id).subscribe({
      next: (seance) => {
        this.seance.set(seance);
        this.commencee.set(seanceCommencee(seance));
        this.chargement.set(false);
        // Sans TMDB, on peut quand même réserver (le titre manquera juste)
        this.tmdb
          .getMovie(seance.tmdbId)
          .pipe(catchError(() => of(null)))
          .subscribe((film) => this.film.set(film));
      },
      error: () => {
        this.erreurChargement.set(true);
        this.chargement.set(false);
      },
    });
  }

  protected choisirSieges(sieges: string[]) {
    this.siegesChoisis.set(sieges);
    // Un siège décoché oublie son tarif : s'il est rechoisi, il repart en plein tarif
    this.tarifsChoisis.update((tarifs) =>
      Object.fromEntries(Object.entries(tarifs).filter(([siege]) => sieges.includes(siege))),
    );
  }

  protected changerTarif(siege: string, tarifId: string) {
    this.tarifsChoisis.update((tarifs) => ({ ...tarifs, [siege]: trouverTarif(tarifId).id }));
  }

  // Bouton « Payer » : on demande la carte, puis la fenêtre lance la réservation.
  // Si le pack couvre toutes les places, il n'y a rien à payer : on réserve directement.
  protected valider() {
    if (!this.places().length || this.enCours()) {
      return;
    }
    this.erreur.set(null);
    this.erreurPaiement.set(null);
    if (this.total() === 0) {
      this.reserver();
    } else {
      this.paiementOuvert.set(true);
    }
  }

  protected reserver(carte?: CarteBancaire) {
    const seance = this.seance();
    const places = this.places();
    if (!seance || !places.length || this.enCours()) {
      return;
    }

    this.enCours.set(true);
    this.erreur.set(null);
    this.erreurPaiement.set(null);

    this.reservations.reserver(seance.id, { places, carte }).subscribe({
      next: (reservation) => {
        // Les sièges réservés apparaissent maintenant comme pris sur le plan
        this.seance.set({
          ...seance,
          siegesPris: [...seance.siegesPris, ...places.map((p) => p.siege)],
        });
        this.choisirSieges([]);
        this.pack.set(null);
        this.paiementOuvert.set(false);
        this.confirmation.set(reservation);
        this.enCours.set(false);
      },
      error: (err) => {
        if (err instanceof PackInsuffisantError || err instanceof PackInutilisableError) {
          // Les places du pack ont servi entre-temps (par exemple avec le code, sur un autre compte)
          this.paiementOuvert.set(false);
          this.pack.set(
            err instanceof PackInsuffisantError && err.pack.placesRestantes > 0 ? err.pack : null,
          );
          this.packs.charger().subscribe({ error: () => undefined });
          this.erreur.set(
            err.pack.placesRestantes > 0
              ? `Votre pack n’a plus que ${err.pack.placesRestantes} place(s) : vérifiez le nouveau total avant de valider.`
              : 'Votre pack n’a plus de place disponible. Choisissez un autre moyen de paiement.',
          );
        } else if (err instanceof SeanceCommenceeError) {
          this.paiementOuvert.set(false);
          this.commencee.set(true);
        } else if (err instanceof PaiementRefuseError) {
          // La fenêtre reste ouverte pour essayer une autre carte (les sièges ont été libérés puis seront repris)
          this.erreurPaiement.set(
            'Paiement refusé par la banque. Vérifiez vos informations ou essayez une autre carte.',
          );
        } else if (err instanceof SiegesDejaPrisError) {
          // Quelqu'un a été plus rapide : on met le plan à jour et on retire ces sièges
          this.paiementOuvert.set(false);
          this.seance.set({ ...seance, siegesPris: err.seance.siegesPris });
          this.choisirSieges(this.siegesChoisis().filter((s) => !err.sieges.includes(s)));
          const pluriel = err.sieges.length > 1;
          this.erreur.set(
            `Oups, ${pluriel ? 'les sièges' : 'le siège'} ${err.sieges.join(', ')} ${pluriel ? 'viennent' : 'vient'} d’être ${pluriel ? 'réservés' : 'réservé'} par quelqu’un d’autre. Choisissez-en ${pluriel ? 'd’autres' : 'un autre'}.`,
          );
        } else {
          const message = 'La réservation n’a pas pu être enregistrée. Réessayez dans un instant.';
          // Si la fenêtre de paiement est ouverte, c'est elle qui affiche le message
          (this.paiementOuvert() ? this.erreurPaiement : this.erreur).set(message);
        }
        this.enCours.set(false);
      },
    });
  }
}
