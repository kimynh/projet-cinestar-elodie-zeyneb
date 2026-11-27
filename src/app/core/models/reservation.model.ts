import { Paiement } from './paiement.model';
import { Seance } from './seance.model';
import { TarifId } from './tarif.model';

// Une place réservée : le siège, le tarif choisi et le prix payé à ce moment-là
// (le prix est recopié pour que l'historique ne change pas si les tarifs évoluent)
export interface PlaceReservee {
  siege: string;
  tarifId: TarifId;
  prix: number;
}

export interface Reservation {
  id: number;
  userId: number;
  seanceId: number;
  sieges: string[];
  createdAt: string;
  // Les 3 champs suivants sont absents des réservations faites avant l'ajout des tarifs
  places?: PlaceReservee[];
  total?: number;
  paiement?: Paiement;
  // Présent quand on appelle json-server avec ?_expand=seance
  seance?: Seance;
}