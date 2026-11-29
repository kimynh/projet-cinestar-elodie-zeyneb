import {
  PackAchete,
  couvrirAvecPack,
  economie,
  genererCode,
  normaliserCode,
  packUtilisable,
  prixParPlace,
  trouverPack,
} from './pack.model';

describe('pack.model', () => {
  const pack = (placesRestantes: number, expireLe = '2099-01-01'): PackAchete =>
    ({ id: 5, placesRestantes, places: 6, expireLe }) as PackAchete;

  it('calcule le prix par place et l’économie face au plein tarif', () => {
    const noel = trouverPack('noel');
    expect(prixParPlace(noel)).toBe(9);
    // 6 × 11,50 € = 69 € au plein tarif, contre 54 € pour le pack
    expect(economie(noel)).toBe(15);
  });

  it('couvre toutes les places quand le pack en a assez', () => {
    const places = [
      { siege: 'A1', prix: 11.5 },
      { siege: 'A2', prix: 6.5 },
    ];
    expect(couvrirAvecPack(places, pack(4))).toEqual([
      { siege: 'A1', prix: 0, packId: 5 },
      { siege: 'A2', prix: 0, packId: 5 },
    ]);
  });

  it('couvre les places les plus chères quand il n’en reste pas assez', () => {
    const places = [
      { siege: 'A1', prix: 6.5 },
      { siege: 'A2', prix: 11.5 },
      { siege: 'A3', prix: 9 },
    ];
    const resultat = couvrirAvecPack(places, pack(2));
    expect(resultat.map((p) => p.prix)).toEqual([6.5, 0, 0]);
  });

  it('ne change rien sans pack', () => {
    const places = [{ siege: 'A1', prix: 11.5 }];
    expect(couvrirAvecPack(places, null)).toBe(places);
  });

  it('dit si un pack est encore utilisable', () => {
    expect(packUtilisable(pack(1))).toBe(true);
    expect(packUtilisable(pack(0))).toBe(false);
    expect(packUtilisable(pack(3, '2020-01-01'))).toBe(false);
  });

  it('génère des codes lisibles et normalise la saisie', () => {
    expect(genererCode()).toMatch(/^CS-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(normaliserCode(' cs 7k2p 9qxm ')).toBe('CS-7K2P-9QXM');
    expect(normaliserCode('7K2P9QXM')).toBe('CS-7K2P-9QXM');
  });
});
