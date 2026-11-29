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

// Combien de temps avant la séance, en langage courant :
// « Dans 45 min », « Dans 2 h 15 », « Ce soir à 20:30 », « Demain à 14:00 », « Dans 3 jours ».
// null quand la séance a commencé.
export function delaiAvantSeance(seance: Seance, maintenant = new Date()): string | null {
  const debut = new Date(`${seance.date}T${seance.heure}`);
  const minutes = Math.round((debut.getTime() - maintenant.getTime()) / 60000);
  if (minutes <= 0) {
    return null;
  }
  if (minutes < 60) {
    return `Dans ${minutes} min`;
  }
  if (minutes < 6 * 60) {
    const reste = minutes % 60;
    return `Dans ${Math.floor(minutes / 60)} h${reste ? ' ' + String(reste).padStart(2, '0') : ''}`;
  }

  // Au-delà, on compte en jours de calendrier (minuit à minuit)
  const jour = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const jours = Math.round((jour(debut) - jour(maintenant)) / 86400000);
  if (jours === 0) {
    return `${debut.getHours() >= 18 ? 'Ce soir' : "Aujourd'hui"} à ${seance.heure}`;
  }
  if (jours === 1) {
    return `Demain à ${seance.heure}`;
  }
  return `Dans ${jours} jours`;
}

// Moins d'une heure avant la séance : il est temps d'y aller
export function seanceImminente(seance: Seance, maintenant = new Date()): boolean {
  const minutes =
    (new Date(`${seance.date}T${seance.heure}`).getTime() - maintenant.getTime()) / 60000;
  return minutes > 0 && minutes < 60;
}

// Nom court d'un jour de séance : « Aujourd'hui », « Demain », sinon null (la date sera affichée)
export function nomDuJour(date: string, maintenant = new Date()): string | null {
  if (date === dateDuJour(maintenant)) {
    return "Aujourd'hui";
  }
  const demain = new Date(maintenant);
  demain.setDate(demain.getDate() + 1);
  return date === dateDuJour(demain) ? 'Demain' : null;
}
