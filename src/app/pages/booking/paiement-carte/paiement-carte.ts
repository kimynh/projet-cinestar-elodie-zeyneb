import { Component, ElementRef, afterNextRender, inject, input, output, viewChild } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { CarteBancaire } from '../../../core/models/paiement.model';
import {
  chiffres,
  expirationValide,
  formaterExpiration,
  formaterNumero,
  luhnValide,
} from '../../../core/utils/carte-bancaire';

// 16 chiffres qui respectent la clé de Luhn (sinon, c'est sûrement une faute de frappe)
function numeroCarteValide(champ: AbstractControl): ValidationErrors | null {
  const numero = chiffres(champ.value ?? '');
  return !numero || (numero.length === 16 && luhnValide(numero)) ? null : { numeroInvalide: true };
}

function expirationFuture(champ: AbstractControl): ValidationErrors | null {
  const valeur: string = champ.value ?? '';
  return !valeur || expirationValide(valeur) ? null : { expirationInvalide: true };
}

// Fenêtre de paiement par carte bancaire. Elle ne fait aucun appel HTTP :
// elle renvoie la carte saisie, et c'est la page de réservation qui lance le paiement.
@Component({
  selector: 'app-paiement-carte',
  imports: [ReactiveFormsModule, CurrencyPipe, MatFormFieldModule, MatInputModule],
  templateUrl: './paiement-carte.html',
  styleUrl: './paiement-carte.scss',
})
export class PaiementCarte {
  private fb = inject(FormBuilder);

  montant = input.required<number>();
  // Vrai pendant que le paiement est traité : tout est bloqué
  enCours = input(false);
  erreur = input<string | null>(null);

  // Émis quand le formulaire est valide et que la personne clique sur « Payer »
  payer = output<CarteBancaire>();
  // Émis quand la fenêtre se ferme (bouton « Annuler » ou touche Échap)
  fermer = output();

  protected form = this.fb.nonNullable.group({
    titulaire: ['', [Validators.required, Validators.minLength(3)]],
    numero: ['', [Validators.required, numeroCarteValide]],
    expiration: ['', [Validators.required, expirationFuture]],
    cvc: ['', [Validators.required, Validators.pattern(/^\d{3}$/)]],
  });

  private fenetre = viewChild.required<ElementRef<HTMLDialogElement>>('fenetre');

  constructor() {
    // showModal() : fond assombri, focus gardé dans la fenêtre, Échap pour fermer
    afterNextRender(() => this.fenetre().nativeElement.showModal());
  }

  // Met en forme pendant la saisie : « 4242424242424242 » devient « 4242 4242 4242 4242 »
  protected mettreEnForme(event: Event, champ: 'numero' | 'expiration' | 'cvc') {
    const saisie = event.target as HTMLInputElement;
    const formate =
      champ === 'numero'
        ? formaterNumero(saisie.value)
        : champ === 'expiration'
          ? formaterExpiration(saisie.value)
          : chiffres(saisie.value).slice(0, 3);
    saisie.value = formate;
    this.form.controls[champ].setValue(formate, { emitModelToViewChange: false });
  }

  protected valider() {
    if (this.form.invalid || this.enCours()) {
      return;
    }
    const { titulaire, numero, expiration, cvc } = this.form.getRawValue();
    this.payer.emit({ titulaire: titulaire.trim(), numero: chiffres(numero), expiration, cvc });
  }

  // Pendant le paiement, on empêche de fermer avec Échap
  protected bloquerEchap(event: Event) {
    if (this.enCours()) {
      event.preventDefault();
    }
  }
}