import { Component, computed, input } from '@angular/core';

// Grille de fausses cartes de film qui scintillent pendant le chargement :
// la page garde sa forme, et les vraies affiches prennent leur place sans saut
@Component({
  selector: 'app-squelette-films',
  templateUrl: './squelette-films.html',
  styleUrl: './squelette-films.scss',
})
export class SqueletteFilms {
  nombre = input(10);
  // Lu par les lecteurs d'écran à la place des cartes vides
  message = input('Chargement des films…');

  protected cartes = computed(() => Array.from({ length: this.nombre() }, (_, i) => i));
}
