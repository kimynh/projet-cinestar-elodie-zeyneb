// Classement personnel d'un film dans « Mon carnet » (un seul classement par film)
export type StatutCarnet = 'a-voir' | 'adore' | 'sympa' | 'deconseille';

export interface EntreeCarnet {
  id: number;
  userId: number;
  tmdbId: number;
  statut: StatutCarnet;
  // Date du dernier classement, pour afficher les plus récents d'abord
  modifieLe: string;
}

export interface CategorieCarnet {
  id: StatutCarnet;
  emoji: string;
  libelle: string;
  // Phrase affichée quand la catégorie est vide
  vide: string;
}

// Les catégories du carnet, dans l'ordre d'affichage
export const CATEGORIES_CARNET: readonly CategorieCarnet[] = [
  {
    id: 'a-voir',
    emoji: '🍿',
    libelle: 'À voir',
    vide: 'Notez ici les films que vous ne voulez pas rater.',
  },
  {
    id: 'adore',
    emoji: '😍',
    libelle: 'Adoré',
    vide: 'Vos coups de cœur de cinéma apparaîtront ici.',
  },
  { id: 'sympa', emoji: '🙂', libelle: 'Sympa', vide: 'Les films agréables, sans plus.' },
  {
    id: 'deconseille',
    emoji: '👎',
    libelle: 'À ne pas conseiller',
    vide: 'Les films que vous ne recommanderiez à personne.',
  },
];

export function trouverCategorie(id: StatutCarnet): CategorieCarnet {
  return CATEGORIES_CARNET.find((c) => c.id === id)!;
}
