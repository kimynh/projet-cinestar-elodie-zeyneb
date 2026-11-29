# Ciné Star

Application de réservation de places de cinéma (Angular + TMDB + json-server).

Projet M1 MIAGE · Architecture logicielle · Élodie et Zeyneb · rendu le 1er décembre 2026.

## Fonctionnalités

| Domaine | Ce que l'on peut faire |
|---|---|
| Films | Films à l'affiche (TMDB), film à la une qui défile, filtres par genre, recherche en direct, fiche film (résumé, casting, avis TMDB, bande-annonce YouTube) |
| Séances | Séances à venir sur la fiche film, filtrées par jour ; les séances commencées sont masquées et non réservables |
| Compte | Inscription, connexion (jeton JWT), pages protégées par un guard ; après connexion ou inscription, retour sur la page demandée (par exemple la séance choisie) |
| Réservation | Plan de salle interactif (10 places au maximum), un tarif par siège, total recalculé, alerte si un siège vient d'être pris, paiement par carte simulé, confirmation avec billet doré |
| Mes réservations | Séances à venir avec compte à rebours, billet électronique avec code-barres, annulation (sièges et pack recrédités), historique par mois avec bilan |
| Packs | 5 packs de places (Noël, Étudiant, Duo, Famille, Cinéphile), achat pour soi ou à offrir, code cadeau, paiement d'une réservation avec un pack |
| Perso | Favoris (cœur sur chaque affiche) et carnet : À voir, Adoré, Sympa, À ne pas conseiller |
| Divers | Page 404 « Cette bobine s'est perdue », navigation adaptée au mobile, animations (fronton à ampoules, bandeau défilant, billet déchiré à l'annulation) |

## Technologies

- **Angular 22** : composants standalone, signals, nouveau control flow (`@if`, `@for`), lazy loading, guard et intercepteurs fonctionnels
- **Angular Material** pour les champs de formulaire
- **TMDB** pour les films (lecture seule)
- **json-server + json-server-auth** comme fausse API REST (`db.json`), avec inscription et connexion JWT
- **Vitest** pour les tests unitaires : `npm test` (102 tests)
- **Prettier** pour la mise en forme du code (`.prettierrc`)

## Organisation du code

```
src/app/
├── core/
│   ├── guards/         authGuard : pages réservées aux comptes connectés
│   ├── interceptors/   jeton TMDB + langue, jeton JWT vers json-server
│   ├── models/         types (Movie, Seance, Reservation, Pack…), tarifs et catalogue des packs
│   ├── services/       un service par ressource (tmdb, seance, reservation, pack, favori, carnet, auth, paiement)
│   └── utils/          fonctions pures testées (séance commencée, compte à rebours, carte bancaire)
├── pages/              une page par route, chargée à la demande
└── shared/components/  briques réutilisées (carte de film, plan de salle, billet, paiement, carnet…)

scripts/generer-seances.mjs   génère les séances de db.json à partir des films TMDB
routes.json                   droits d'accès de chaque collection (json-server-auth)
```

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

Le token TMDB (lecture seule) est déjà renseigné dans `src/environments/environment.ts` : rien à configurer.

## Séances

`db.json` contient des séances du 1er au 14 décembre 2026, sans aucun compte ni réservation : créez un compte depuis l'application (« Inscription »).

Les comptes, réservations, favoris et packs créés en utilisant l'application sont enregistrés dans `db.json`. Pour ne pas les envoyer sur le dépôt, remettre le fichier d'origine avant de commiter : `git restore db.json`.

Pour regénérer des séances à partir des films à l'affiche sur TMDB (arrêter `npm start` avant) :

```bash
npm run seances -- --debut 2026-12-01 --jours 14 --vider-reservations
```

## Tarifs et paiement

Les tarifs (plein tarif, étudiant, senior, moins de 14 ans) sont définis dans `src/app/core/models/tarif.model.ts` : c'est le seul endroit à modifier pour changer un prix.

Le paiement se fait en ligne, par carte bancaire, au moment de la réservation. Le billet électronique (avec code-barres) est délivré une fois le paiement accepté.

### Paiement en ligne : mode démo

Le paiement est **simulé** (`src/app/core/services/paiement.service.ts`) : aucun débit réel, aucune banque contactée. Le numéro de carte et le cryptogramme ne sont jamais enregistrés dans `db.json`.

Cartes de test :

| Carte | Résultat |
|---|---|
| N'importe quel numéro à 16 chiffres (ex. `4242 4242 4242 4242`) | Paiement accepté |
| `4000 0000 0000 0002` | Paiement refusé |

Pour la date d'expiration, mettre une date future (ex. `12/40`) ; pour le cryptogramme, 3 chiffres au choix.

## Packs de places

Le catalogue (Noël, Étudiant, Duo Amoureux, Famille, Cinéphile) est défini dans `src/app/core/models/pack.model.ts`. Un pack est valable un an.

- **Achat** depuis la page « Packs », par carte : « Pour moi » ou « À offrir ». Chaque pack reçoit un code (`CS-XXXX-XXXX`).
- **Offrir** : la personne qui reçoit le code l'active sur la page « Packs » (« On vous a offert un pack ? »), ou le saisit directement en réservant, sous le plan de salle.
- **Utilisation** : au paiement, une place de pack couvre un siège, quel que soit son tarif. S'il reste moins de places que de sièges, le pack couvre les plus chers et le reste se paie par carte. Si le pack couvre tout, aucune carte n'est demandée.
- **Cohérence** : les places sont décomptées au moment de la réservation, et rendues au pack si la réservation échoue ou si le billet est annulé.

⚠️ Pour que les codes cadeaux fonctionnent d'un compte à l'autre, la collection `packs` est lisible et modifiable par tout utilisateur connecté (`660` dans `routes.json`). Une vraie application vérifierait les codes et décompterait les places côté serveur.

## Mon carnet

Sur chaque fiche film, l'utilisateur peut ranger le film dans son carnet : 🍿 À voir, 😍 Adoré, 🙂 Sympa ou 👎 À ne pas conseiller. La page « Carnet » les regroupe par catégorie, et un badge apparaît sur l'affiche des films classés.

## Crédits photos

Les photos des packs (`public/images/packs/`) sont libres de droits :

- Pack Noël et bannière : [Unsplash](https://unsplash.com/photos/a-man-and-a-woman-opening-presents-u-f95EnI99I) (licence Unsplash)
- Carte Cinéphile : [Unsplash](https://unsplash.com/photos/an-empty-theater-with-red-curtains-and-seats-25OeoEKoNP8) (licence Unsplash)
- Pack Étudiant : [Pexels](https://www.pexels.com/photo/8263318/) (licence Pexels)
- Duo Amoureux : [Pexels](https://www.pexels.com/photo/a-woman-sitting-next-to-a-man-holding-a-popcorn-box-7991388/) (licence Pexels)
- Pack Famille : [Pexels](https://www.pexels.com/photo/a-father-and-his-children-watching-tv-on-a-sofa-5813753/) (licence Pexels)
