import {
  chiffres,
  detecterMarque,
  expirationValide,
  formaterExpiration,
  formaterNumero,
  luhnValide,
} from './carte-bancaire';

describe('carte-bancaire', () => {
  it('ne garde que les chiffres', () => {
    expect(chiffres('4242 4242-abc')).toBe('42424242');
  });

  it('formate le numéro par groupes de 4, 16 chiffres maximum', () => {
    expect(formaterNumero('4242424242424242')).toBe('4242 4242 4242 4242');
    expect(formaterNumero('42424')).toBe('4242 4');
    expect(formaterNumero('42424242424242429999')).toBe('4242 4242 4242 4242');
  });

  it('formate la date d’expiration', () => {
    expect(formaterExpiration('1')).toBe('1');
    expect(formaterExpiration('12')).toBe('12');
    expect(formaterExpiration('1228')).toBe('12/28');
    expect(formaterExpiration('12/28')).toBe('12/28');
  });

  it('vérifie la clé de Luhn', () => {
    expect(luhnValide('4242 4242 4242 4242')).toBe(true);
    expect(luhnValide('5555555555554444')).toBe(true);
    expect(luhnValide('4242424242424241')).toBe(false);
    expect(luhnValide('')).toBe(false);
  });

  it('reconnaît Visa et Mastercard', () => {
    expect(detecterMarque('4242424242424242')).toBe('Visa');
    expect(detecterMarque('5555555555554444')).toBe('Mastercard');
    expect(detecterMarque('2221000000000009')).toBe('Mastercard');
    expect(detecterMarque('9999999999999999')).toBe('Carte bancaire');
  });

  it('accepte une carte valable jusqu’à la fin du mois indiqué', () => {
    const maintenant = new Date(2026, 10, 25); // 25 novembre 2026
    expect(expirationValide('11/26', maintenant)).toBe(true);
    expect(expirationValide('10/26', maintenant)).toBe(false);
    expect(expirationValide('01/27', maintenant)).toBe(true);
  });

  it('refuse une date mal formée ou trop lointaine', () => {
    const maintenant = new Date(2026, 10, 25);
    expect(expirationValide('13/28', maintenant)).toBe(false);
    expect(expirationValide('1228', maintenant)).toBe(false);
    expect(expirationValide('12/99', maintenant)).toBe(false);
  });
});