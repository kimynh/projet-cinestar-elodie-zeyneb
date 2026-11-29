import { Injectable } from '@angular/core';
import { Observable, map, of, switchMap, throwError, timer } from 'rxjs';
import { CarteBancaire, Paiement } from '../models/paiement.model';
import { chiffres, detecterMarque } from '../utils/carte-bancaire';

// Erreur levée quand la banque refuse le paiement
export class PaiementRefuseError extends Error {
  constructor() {
    super('Paiement refusé par la banque.');
  }
}

// Carte de test qui simule un refus (pour montrer ce cas pendant une démo)
export const CARTE_TEST_REFUSEE = '4000000000000002';
// Carte de test qui simule un paiement réussi
export const CARTE_TEST_ACCEPTEE = '4242424242424242';

// ⚠️ PAIEMENT SIMULÉ : aucun argent ne circule et aucune banque n'est contactée.
// Une vraie application passerait par un prestataire (Stripe, PayPal…) et par un serveur,
// car la clé secrète du prestataire ne doit jamais se trouver dans le code Angular.
// Ce service est le seul endroit à remplacer pour brancher un vrai paiement :
// le reste de l'application ne connaît que `payer()` et `rembourser()`.
@Injectable({
  providedIn: 'root',
})
export class PaiementService {
  // Débite la carte. Renvoie le paiement à enregistrer avec la réservation
  // (jamais le numéro complet de la carte, ni son cryptogramme).
  payer(carte: CarteBancaire, montant: number): Observable<Paiement> {
    // Le délai imite l'attente de la réponse de la banque
    return timer(1500).pipe(
      switchMap(() => {
        const numero = chiffres(carte.numero);
        if (numero === CARTE_TEST_REFUSEE) {
          return throwError(() => new PaiementRefuseError());
        }
        return of<Paiement>({
          montant,
          carte: { marque: detecterMarque(numero), derniersChiffres: numero.slice(-4) },
          transactionId: creerIdentifiant(),
          payeLe: new Date().toISOString(),
        });
      }),
    );
  }

  // Rembourse un paiement (réservation impossible après le débit, par exemple).
  // Avec un vrai prestataire, on lui enverrait paiement.transactionId.
  rembourser(paiement: Paiement): Observable<void> {
    return timer(300).pipe(map(() => undefined));
  }
}

function creerIdentifiant(): string {
  return `PAY-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
}
