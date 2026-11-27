# Ciné Star

Application de réservation de places de cinéma (Angular + TMDB + json-server).

## Lancer le projet

```bash
npm install
npm start
```

`npm start` lance en même temps :
- la fausse API json-server sur http://localhost:3000 (comptes, cinémas, séances, réservations, favoris, stockés dans `db.json`) ;
- l'application Angular sur http://localhost:4200, qui s'ouvre dans le navigateur.

`Ctrl + C` arrête les deux.

Pour lancer séparément : `npm run api` (API seule) ou `npm run app` (Angular seul).

## Tarifs et paiement

Les tarifs (plein tarif, étudiant, senior, moins de 14 ans) sont définis dans `src/app/core/models/tarif.model.ts` : c'est le seul endroit à modifier pour changer un prix.

Le paiement se fait en ligne, par carte bancaire, au moment de la réservation. Le billet électronique (avec code-barres) est délivré une fois le paiement accepté.

### Paiement en ligne : mode démo

Le paiement est **simulé** (`src/app/core/services/paiement.service.ts`) : aucun débit réel, aucune banque contactée. Le numéro de carte et le cryptogramme ne sont jamais enregistrés dans `db.json`.

Cartes de test :

| Carte | Résultat |
|---|---|
| `4242 4242 4242 4242` | Paiement accepté |
| `4000 0000 0000 0002` | Paiement refusé |

Pour la date d'expiration, mettre une date future (ex. `12/40`) ; pour le cryptogramme, 3 chiffres au choix.