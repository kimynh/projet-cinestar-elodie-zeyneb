// Ce que la personne saisit dans le formulaire de paiement.
// Cette donnée reste en mémoire : elle n'est jamais enregistrée dans db.json.
export interface CarteBancaire {
  titulaire: string;
  // 16 chiffres, sans espaces
  numero: string;
  // « MM/AA »
  expiration: string;
  cvc: string;
}

// Paiement en ligne enregistré avec la réservation (une réservation avec un paiement est une réservation payée) : jamais le numéro complet ni le cryptogramme
export interface Paiement {
  // Montant total, en euros
  montant: number;
  carte?: {
    marque: string;
    derniersChiffres: string;
  };
  transactionId?: string;
  payeLe?: string;
}
