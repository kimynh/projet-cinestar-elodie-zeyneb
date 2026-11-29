import { Paiement } from './paiement.model';
import { TARIF_PAR_DEFAUT, additionner } from './tarif.model';

export type PackId = 'noel' | 'etudiant' | 'duo' | 'famille' | 'cinephile';

// Un pack du catalogue : un lot de places à prix réduit, valable sur toutes les séances
export interface Pack {
  id: PackId;
  emoji: string;
  nom: string;
  accroche: string;
  // Nombre de places du pack
  places: number;
  // Prix du pack entier, en euros
  prix: number;
  // Couleur de la carte dans le catalogue
  theme: 'rouge' | 'bleu' | 'rose' | 'vert' | 'or';
  // Condition affichée en petit (justificatif…)
  condition?: string;
  // Photo d'illustration (dossier public/images/packs) et sa description pour les lecteurs d'écran
  photo: string;
  descriptionPhoto: string;
}

// Le catalogue de Ciné Star. C'est le seul endroit à modifier pour changer un pack.
export const PACKS: readonly Pack[] = [
  {
    id: 'noel',
    emoji: '🎄',
    nom: 'Pack Noël',
    accroche: 'Six séances à glisser sous le sapin',
    places: 6,
    prix: 54,
    theme: 'rouge',
    photo: 'images/packs/noel.jpg',
    descriptionPhoto: 'Un couple ouvre ses cadeaux au pied du sapin',
  },
  {
    id: 'etudiant',
    emoji: '🎓',
    nom: 'Pack Étudiant',
    accroche: 'Le ciné entre deux partiels',
    places: 5,
    prix: 37.5,
    theme: 'bleu',
    condition: 'Carte étudiante demandée à l’entrée',
    photo: 'images/packs/etudiant.jpg',
    descriptionPhoto: 'Trois amis partagent du pop-corn dans une salle de cinéma',
  },
  {
    id: 'duo',
    emoji: '💑',
    nom: 'Duo Amoureux',
    accroche: 'Deux places côte à côte, pour un rendez-vous réussi',
    places: 2,
    prix: 19,
    theme: 'rose',
    photo: 'images/packs/duo.jpg',
    descriptionPhoto: 'Un couple regarde un film avec un pot de pop-corn',
  },
  {
    id: 'famille',
    emoji: '👨‍👩‍👧‍👦',
    nom: 'Pack Famille',
    accroche: 'Tout le monde au cinéma, petits et grands',
    places: 4,
    prix: 32,
    theme: 'vert',
    photo: 'images/packs/famille.jpg',
    descriptionPhoto: 'Un père et ses deux fils installés sur le canapé',
  },
  {
    id: 'cinephile',
    emoji: '⭐',
    nom: 'Carte Cinéphile',
    accroche: 'Dix séances pour les vrais mordus',
    places: 10,
    prix: 79,
    theme: 'or',
    photo: 'images/packs/cinephile.jpg',
    descriptionPhoto: 'Le rideau rouge et les fauteuils d’une salle de cinéma',
  },
];

// Un pack est valable un an après l'achat
export const VALIDITE_PACK_MOIS = 12;

// Pack acheté, enregistré dans db.json (collection « packs »)
export interface PackAchete {
  id: number;
  // Propriétaire actuel : l'acheteur, puis la personne qui a activé le code s'il a été offert
  userId: number;
  // Formule du catalogue (pas « packId » : json-server prendrait ce champ pour un lien
  // vers /packs/noel, qui n'existe pas, et supprimerait le pack à la première suppression)
  formule: PackId;
  // Code à donner pour offrir le pack, ou à saisir au paiement d'une réservation
  code: string;
  places: number;
  placesRestantes: number;
  acheteLe: string;
  expireLe: string;
  // Acheté pour être offert : il n'est pas proposé à l'acheteur tant que personne n'a activé le code
  aOffrir: boolean;
  paiement: Paiement;
}

export function trouverPack(id: PackId): Pack {
  return PACKS.find((p) => p.id === id)!;
}

export function prixParPlace(pack: Pack): number {
  return Math.round((pack.prix / pack.places) * 100) / 100;
}

// Ce qu'on économise par rapport au plein tarif pour le même nombre de places
export function economie(pack: Pack): number {
  return additionner([TARIF_PAR_DEFAUT.prix * pack.places, -pack.prix]);
}

export function packExpire(pack: PackAchete, maintenant = new Date()): boolean {
  return new Date(pack.expireLe) <= maintenant;
}

// Utilisable pour payer une réservation : il reste des places et il n'a pas expiré
export function packUtilisable(pack: PackAchete, maintenant = new Date()): boolean {
  return pack.placesRestantes > 0 && !packExpire(pack, maintenant);
}

// Code lisible et facile à recopier : pas de 0/O ni de 1/I/L
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function genererCode(aleatoire: () => number = Math.random): string {
  const bloc = () =>
    Array.from({ length: 4 }, () => ALPHABET[Math.floor(aleatoire() * ALPHABET.length)]).join('');
  return `CS-${bloc()}-${bloc()}`;
}

// « cs 7k2p 9qxm » ou « CS7K2P9QXM » → « CS-7K2P-9QXM »
export function normaliserCode(saisie: string): string {
  const c = saisie.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const sansPrefixe = c.startsWith('CS') ? c.slice(2) : c;
  return sansPrefixe.length === 8
    ? `CS-${sansPrefixe.slice(0, 4)}-${sansPrefixe.slice(4)}`
    : saisie.trim().toUpperCase();
}

// Applique un pack à des places : chaque place du pack couvre un siège, quel que soit son tarif.
// S'il reste moins de places dans le pack que de sièges, il couvre les plus chers (le plus avantageux).
export function couvrirAvecPack<T extends { prix: number; packId?: number }>(
  places: T[],
  pack: PackAchete | null,
): T[] {
  if (!pack) {
    return places;
  }
  const parPrixDecroissant = places.map((p, i) => ({ p, i })).sort((a, b) => b.p.prix - a.p.prix);
  const couverts = new Set(parPrixDecroissant.slice(0, pack.placesRestantes).map(({ i }) => i));
  return places.map((p, i) => (couverts.has(i) ? { ...p, prix: 0, packId: pack.id } : p));
}
