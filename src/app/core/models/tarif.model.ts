export type TarifId = 'plein' | 'etudiant' | 'senior' | 'enfant';

export interface Tarif {
  id: TarifId;
  libelle: string;
  // Précision affichée sous le nom du tarif (à qui il s'adresse)
  description: string;
  // Prix d'une place, en euros
  prix: number;
}

// Les tarifs de Ciné Star. C'est le seul endroit à modifier pour changer un prix.
export const TARIFS: readonly Tarif[] = [
  { id: 'plein', libelle: 'Plein tarif', description: 'Tout public', prix: 11.5 },
  { id: 'etudiant', libelle: 'Étudiant', description: 'Sur présentation de la carte', prix: 9 },
  { id: 'senior', libelle: 'Senior', description: '60 ans et plus', prix: 9.5 },
  { id: 'enfant', libelle: 'Moins de 14 ans', description: 'Jusqu’à 13 ans inclus', prix: 6.5 },
];

export const TARIF_PAR_DEFAUT: Tarif = TARIFS[0];

// Retrouve un tarif par son id (le tarif par défaut si l'id est inconnu)
export function trouverTarif(id: string | undefined): Tarif {
  return TARIFS.find((t) => t.id === id) ?? TARIF_PAR_DEFAUT;
}

// Additionne des prix en euros sans erreur d'arrondi (7.9 + 3.3 ≠ 11.2 en JavaScript)
export function additionner(prix: number[]): number {
  return Math.round(prix.reduce((total, p) => total + Math.round(p * 100), 0)) / 100;
}
