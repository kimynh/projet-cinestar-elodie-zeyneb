import { Seance } from '../models/seance.model';
import {
  dateDuJour,
  delaiAvantSeance,
  nomDuJour,
  seanceCommencee,
  seanceImminente,
} from './seance';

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

describe('delaiAvantSeance', () => {
  const seance = (date: string, heure: string) => ({ date, heure }) as Seance;
  // On est le mardi 1er décembre 2026 à 14 h
  const maintenant = new Date('2026-12-01T14:00');

  it('compte en minutes puis en heures le jour même', () => {
    expect(delaiAvantSeance(seance('2026-12-01', '14:45'), maintenant)).toBe('Dans 45 min');
    expect(delaiAvantSeance(seance('2026-12-01', '16:15'), maintenant)).toBe('Dans 2 h 15');
    expect(delaiAvantSeance(seance('2026-12-01', '17:00'), maintenant)).toBe('Dans 3 h');
  });

  it('parle de ce soir, de demain, puis en jours', () => {
    expect(delaiAvantSeance(seance('2026-12-01', '20:30'), maintenant)).toBe('Ce soir à 20:30');
    expect(delaiAvantSeance(seance('2026-12-02', '11:00'), maintenant)).toBe('Demain à 11:00');
    expect(delaiAvantSeance(seance('2026-12-04', '18:00'), maintenant)).toBe('Dans 3 jours');
  });

  it('ne dit rien une fois la séance commencée', () => {
    expect(delaiAvantSeance(seance('2026-12-01', '14:00'), maintenant)).toBeNull();
  });

  it('signale une séance imminente', () => {
    expect(seanceImminente(seance('2026-12-01', '14:30'), maintenant)).toBe(true);
    expect(seanceImminente(seance('2026-12-01', '16:00'), maintenant)).toBe(false);
  });
});

describe('nomDuJour', () => {
  const maintenant = new Date(2026, 11, 31, 22, 0); // 31 décembre 2026, 22 h

  it('nomme aujourd’hui et demain, même en changeant d’année', () => {
    expect(nomDuJour('2026-12-31', maintenant)).toBe("Aujourd'hui");
    expect(nomDuJour('2027-01-01', maintenant)).toBe('Demain');
    expect(nomDuJour('2027-01-02', maintenant)).toBeNull();
  });
});
