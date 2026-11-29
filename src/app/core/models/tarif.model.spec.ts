import { TARIFS, TARIF_PAR_DEFAUT, additionner, trouverTarif } from './tarif.model';

describe('tarifs', () => {
  it('propose plusieurs tarifs avec des identifiants uniques', () => {
    expect(TARIFS.length).toBeGreaterThan(1);
    expect(new Set(TARIFS.map((t) => t.id)).size).toBe(TARIFS.length);
  });

  it('retrouve un tarif par son id, et prend le plein tarif si l’id est inconnu', () => {
    expect(trouverTarif('enfant').id).toBe('enfant');
    expect(trouverTarif('inconnu')).toBe(TARIF_PAR_DEFAUT);
    expect(trouverTarif(undefined)).toBe(TARIF_PAR_DEFAUT);
  });

  it('additionne sans erreur d’arrondi', () => {
    expect(additionner([11.5, 9, 6.5])).toBe(27);
    // 0.1 + 0.2 vaut 0.30000000000000004 en JavaScript
    expect(additionner([0.1, 0.2])).toBe(0.3);
    expect(additionner([])).toBe(0);
  });
});
