// Outils pour les cartes bancaires. Ce sont des fonctions simples, sans Angular.

// Ne garde que les chiffres : « 4242 4242 » → « 42424242 »
export function chiffres(texte: string): string {
  return texte.replace(/\D/g, '');
}

// Affiche le numéro par groupes de 4 (16 chiffres maximum) : « 4242424242424242 » → « 4242 4242 4242 4242 »
export function formaterNumero(texte: string): string {
  return chiffres(texte)
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, '$1 ');
}

// Ajoute la barre oblique de la date d'expiration : « 1228 » → « 12/28 »
export function formaterExpiration(texte: string): string {
  const c = chiffres(texte).slice(0, 4);
  return c.length > 2 ? `${c.slice(0, 2)}/${c.slice(2)}` : c;
}

export function detecterMarque(numero: string): string {
  const c = chiffres(numero);
  if (c.startsWith('4')) {
    return 'Visa';
  }
  // Mastercard : 51 à 55, ou 2221 à 2720
  if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d\d|27[01]\d|2720)/.test(c)) {
    return 'Mastercard';
  }
  return 'Carte bancaire';
}

// « 12/28 » est valable jusqu'à la fin de décembre 2028
export function expirationValide(texte: string, maintenant = new Date()): boolean {
  const morceaux = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(texte);
  if (!morceaux) {
    return false;
  }
  const mois = Number(morceaux[1]);
  const annee = 2000 + Number(morceaux[2]);
  // Le mois JavaScript va de 0 à 11 : passer « mois » donne donc le 1er jour du mois suivant
  const limite = new Date(annee, mois, 1);
  return maintenant < limite && annee <= maintenant.getFullYear() + 20;
}
