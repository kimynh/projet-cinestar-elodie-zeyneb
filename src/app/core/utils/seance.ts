import { Seance } from '../models/seance.model';

// Vrai dès que l'heure de début de la séance est atteinte
export function seanceCommencee(seance: Seance, maintenant = new Date()): boolean {
  return new Date(`${seance.date}T${seance.heure}`) <= maintenant;
}

// Date du jour au format des séances (« 2026-12-02 »), en heure locale
export function dateDuJour(maintenant = new Date()): string {
  const mois = String(maintenant.getMonth() + 1).padStart(2, '0');
  const jour = String(maintenant.getDate()).padStart(2, '0');
  return `${maintenant.getFullYear()}-${mois}-${jour}`;
}
