import { Seance } from '../models/seance.model';
import { dateDuJour, seanceCommencee } from './seance';

describe('seanceCommencee', () => {
  const seance = { date: '2026-12-02', heure: '20:30' } as Seance;

  it('est fausse avant l’heure de début', () => {
    expect(seanceCommencee(seance, new Date('2026-12-02T20:29'))).toBe(false);
  });

  it('est vraie dès l’heure de début', () => {
    expect(seanceCommencee(seance, new Date('2026-12-02T20:30'))).toBe(true);
  });
});

describe('dateDuJour', () => {
  it('renvoie la date locale au format des séances', () => {
    expect(dateDuJour(new Date(2026, 11, 2, 23, 30))).toBe('2026-12-02');
  });
});
