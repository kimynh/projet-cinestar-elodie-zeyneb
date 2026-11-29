import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import {
  PACKS,
  Pack,
  PackAchete,
  economie,
  prixParPlace,
  trouverPack,
} from '../../core/models/pack.model';
import { CarteBancaire } from '../../core/models/paiement.model';
import { AuthService } from '../../core/services/auth.service';
import {
  CodeInconnuError,
  PackDejaDansLeCompteError,
  PackInutilisableError,
  PackService,
} from '../../core/services/pack.service';
import { PaiementRefuseError } from '../../core/services/paiement.service';
import { PaiementCarte } from '../../shared/components/paiement-carte/paiement-carte';
import { CarteCadeau } from './carte-cadeau/carte-cadeau';

@Component({
  selector: 'app-packs',
  imports: [CarteCadeau, PaiementCarte, CurrencyPipe, RouterLink],
  templateUrl: './packs.html',
  styleUrl: './packs.scss',
})
export class Packs {
  private packService = inject(PackService);
  private auth = inject(AuthService);
  private router = inject(Router);

  protected catalogue = PACKS;
  protected prixParPlace = prixParPlace;
  protected economie = economie;
  protected connecte = this.auth.estConnecte;
  protected mesPacks = this.packService.mesPacks;

  // Achat en cours : le pack choisi, et s'il est pour soi ou à offrir
  protected achat = signal<{ pack: Pack; aOffrir: boolean } | null>(null);
  protected paiementEnCours = signal(false);
  protected erreurPaiement = signal<string | null>(null);

  // Pack qui vient d'être acheté : affiché dans une fenêtre avec son code
  protected nouveauPack = signal<PackAchete | null>(null);
  protected infosNouveauPack = computed(() => {
    const pack = this.nouveauPack();
    return pack ? trouverPack(pack.formule) : null;
  });
  private fenetre = viewChild<ElementRef<HTMLDialogElement>>('fenetre');

  // Activation d'un code cadeau
  protected activationEnCours = signal(false);
  protected erreurCode = signal<string | null>(null);

  protected message = signal<string | null>(null);
  private minuteur?: ReturnType<typeof setTimeout>;

  constructor() {
    // La fenêtre « Pack acheté » s'ouvre dès qu'il y a un nouveau pack
    effect(() => {
      const dialog = this.fenetre()?.nativeElement;
      if (this.nouveauPack() && dialog && !dialog.open) {
        dialog.showModal();
      }
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.minuteur));
  }

  protected acheter(pack: Pack, aOffrir: boolean) {
    // Il faut un compte pour acheter : on revient ici après la connexion
    if (!this.connecte()) {
      this.router.navigate(['/connexion'], { queryParams: { retour: '/packs' } });
      return;
    }
    this.erreurPaiement.set(null);
    this.achat.set({ pack, aOffrir });
  }

  protected payer(carte: CarteBancaire) {
    const achat = this.achat();
    if (!achat || this.paiementEnCours()) {
      return;
    }
    this.paiementEnCours.set(true);
    this.erreurPaiement.set(null);

    this.packService.acheter(achat.pack.id, achat.aOffrir, carte).subscribe({
      next: (pack) => {
        this.paiementEnCours.set(false);
        this.achat.set(null);
        this.nouveauPack.set(pack);
      },
      error: (err) => {
        this.paiementEnCours.set(false);
        this.erreurPaiement.set(
          err instanceof PaiementRefuseError
            ? 'Paiement refusé par la banque. Vérifiez vos informations ou essayez une autre carte.'
            : 'L’achat n’a pas pu aboutir. Réessayez dans un instant.',
        );
      },
    });
  }

  protected activer(champ: HTMLInputElement) {
    if (!champ.value.trim() || this.activationEnCours()) {
      return;
    }
    this.activationEnCours.set(true);
    this.erreurCode.set(null);

    this.packService.activer(champ.value).subscribe({
      next: (pack) => {
        this.activationEnCours.set(false);
        champ.value = '';
        this.afficher(
          `${trouverPack(pack.formule).emoji} ${trouverPack(pack.formule).nom} ajouté à votre compte !`,
        );
      },
      error: (err) => {
        this.activationEnCours.set(false);
        this.erreurCode.set(
          err instanceof CodeInconnuError
            ? 'Ce code ne correspond à aucun pack.'
            : err instanceof PackDejaDansLeCompteError
              ? 'Ce pack est déjà dans votre compte.'
              : err instanceof PackInutilisableError
                ? 'Ce pack a expiré ou toutes ses places ont été utilisées.'
                : 'Impossible d’activer le code pour le moment.',
        );
      },
    });
  }

  private afficher(texte: string) {
    this.message.set(texte);
    clearTimeout(this.minuteur);
    this.minuteur = setTimeout(() => this.message.set(null), 4000);
  }
}
