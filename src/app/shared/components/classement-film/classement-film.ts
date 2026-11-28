import { Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CATEGORIES_CARNET, StatutCarnet } from '../../../core/models/carnet.model';
import { AuthService } from '../../../core/services/auth.service';
import { CarnetService } from '../../../core/services/carnet.service';

// Les 4 boutons « À voir / Adoré / Sympa / À ne pas conseiller » de la fiche film
@Component({
  selector: 'app-classement-film',
  templateUrl: './classement-film.html',
  styleUrl: './classement-film.scss',
})
export class ClassementFilm {
  private carnet = inject(CarnetService);
  private auth = inject(AuthService);
  private router = inject(Router);

  tmdbId = input.required<number>();

  protected categories = CATEGORIES_CARNET;
  protected statut = computed(() => this.carnet.statutDe(this.tmdbId()));
  protected erreur = signal(false);

  protected classer(statut: StatutCarnet) {
    // Réservé aux utilisateurs connectés : on envoie vers la connexion, puis on revient ici
    if (!this.auth.estConnecte()) {
      this.router.navigate(['/connexion'], { queryParams: { retour: this.router.url } });
      return;
    }
    this.erreur.set(false);
    this.carnet.classer(this.tmdbId(), statut).subscribe({ error: () => this.erreur.set(true) });
  }
}
