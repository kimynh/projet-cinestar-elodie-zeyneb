import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

// Fenêtre plein écran qui lit la bande-annonce YouTube, comme sur un écran de cinéma
@Component({
  selector: 'app-bande-annonce',
  templateUrl: './bande-annonce.html',
  styleUrl: './bande-annonce.scss',
})
export class BandeAnnonce {
  private sanitizer = inject(DomSanitizer);

  // Identifiant de la vidéo YouTube
  cle = input.required<string>();
  titre = input('');

  fermer = output();

  private fenetre = viewChild.required<ElementRef<HTMLDialogElement>>('fenetre');

  // Angular bloque les adresses d'iframe par sécurité : on autorise explicitement celle de YouTube.
  // youtube-nocookie : pas de cookie publicitaire tant que la vidéo n'est pas lancée
  protected adresse = computed(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://www.youtube-nocookie.com/embed/${encodeURIComponent(this.cle())}?autoplay=1&rel=0`,
    ),
  );

  constructor() {
    afterNextRender(() => this.fenetre().nativeElement.showModal());
  }
}
