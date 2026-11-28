import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { PackAchete, packExpire, trouverPack } from '../../../core/models/pack.model';

// Un pack acheté, présenté comme une carte cadeau : code à recopier et places restantes
@Component({
  selector: 'app-carte-cadeau',
  imports: [DatePipe],
  templateUrl: './carte-cadeau.html',
  styleUrl: './carte-cadeau.scss',
  host: { '[attr.data-theme]': 'infos().theme' },
})
export class CarteCadeau {
  pack = input.required<PackAchete>();

  protected infos = computed(() => trouverPack(this.pack().formule));
  protected expire = computed(() => packExpire(this.pack()));
  protected epuise = computed(() => this.pack().placesRestantes === 0);
  // Une case par place du pack : pleine si elle reste, vide si elle a servi
  protected cases = computed(() =>
    Array.from({ length: this.pack().places }, (_, i) => i < this.pack().placesRestantes),
  );

  protected copie = signal(false);
  private minuteur?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.minuteur));
  }

  protected copier() {
    navigator.clipboard?.writeText(this.pack().code).then(
      () => {
        this.copie.set(true);
        clearTimeout(this.minuteur);
        this.minuteur = setTimeout(() => this.copie.set(false), 2000);
      },
      () => undefined,
    );
  }
}
