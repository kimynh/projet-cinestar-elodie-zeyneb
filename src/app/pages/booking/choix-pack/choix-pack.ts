import { Component, inject, input, model, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PackAchete, trouverPack } from '../../../core/models/pack.model';
import {
  CodeInconnuError,
  PackInutilisableError,
  PackService,
} from '../../../core/services/pack.service';

// « Payer avec un pack » dans le récapitulatif : les packs du compte, ou un code cadeau
@Component({
  selector: 'app-choix-pack',
  imports: [DatePipe, RouterLink],
  templateUrl: './choix-pack.html',
  styleUrl: './choix-pack.scss',
})
export class ChoixPack {
  private packs = inject(PackService);

  // Nombre de sièges choisis, pour dire combien le pack en couvre
  nombrePlaces = input.required<number>();
  // Pack utilisé pour la réservation (null : tout est payé par carte)
  pack = model<PackAchete | null>(null);

  protected mesPacks = this.packs.utilisables;
  protected trouverPack = trouverPack;

  // Pack trouvé avec un code (offert par quelqu'un, ou pas encore activé)
  protected packCode = signal<PackAchete | null>(null);
  protected verification = signal(false);
  protected erreurCode = signal<string | null>(null);

  protected choisir(pack: PackAchete | null) {
    this.pack.set(pack);
  }

  protected appliquerCode(saisie: string) {
    if (!saisie.trim() || this.verification()) {
      return;
    }
    this.verification.set(true);
    this.erreurCode.set(null);

    this.packs.trouverParCode(saisie).subscribe({
      next: (pack) => {
        this.packCode.set(pack);
        this.pack.set(pack);
        this.verification.set(false);
      },
      error: (err) => {
        this.erreurCode.set(
          err instanceof CodeInconnuError
            ? 'Ce code ne correspond à aucun pack. Vérifiez-le et réessayez.'
            : err instanceof PackInutilisableError
              ? err.message === 'Pack expiré'
                ? 'Ce pack a expiré.'
                : 'Toutes les places de ce pack ont déjà été utilisées.'
              : 'Impossible de vérifier le code pour le moment.',
        );
        this.verification.set(false);
      },
    });
  }

  protected retirerCode() {
    if (this.pack()?.id === this.packCode()?.id) {
      this.pack.set(null);
    }
    this.packCode.set(null);
  }

  protected couvertes(pack: PackAchete) {
    return Math.min(pack.placesRestantes, this.nombrePlaces());
  }
}
