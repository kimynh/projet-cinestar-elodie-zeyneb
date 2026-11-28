import { Seance } from '../models/seance.model';

// Vrai dès que l'heure de début de la séance est atteinte
export function seanceCommencee(seance: Seance, maintenant = new Date()): boolean {
  return new Date(`${seance.date}T${seance.heure}`) <= maintenant;
}
