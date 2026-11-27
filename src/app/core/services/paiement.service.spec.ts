import { TestBed } from '@angular/core/testing';
import { CarteBancaire } from '../models/paiement.model';
import {
  CARTE_TEST_ACCEPTEE,
  CARTE_TEST_REFUSEE,
  PaiementRefuseError,
  PaiementService,
} from './paiement.service';

describe('PaiementService', () => {
  let service: PaiementService;

  const carte = (numero: string): CarteBancaire => ({
    titulaire: 'Ada Lovelace',
    numero,
    expiration: '12/40',
    cvc: '123',
  });

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
    service = TestBed.inject(PaiementService);
  });

  afterEach(() => vi.useRealTimers());

  it('accepte une carte valide et ne garde que la marque et les 4 derniers chiffres', () => {
    let paiement: unknown;
    service.payer(carte(CARTE_TEST_ACCEPTEE), 23).subscribe((p) => (paiement = p));

    // La banque met un moment à répondre
    expect(paiement).toBeUndefined();
    vi.advanceTimersByTime(2000);

    expect(paiement).toMatchObject({
      montant: 23,
      carte: { marque: 'Visa', derniersChiffres: '4242' },
    });
    expect((paiement as { transactionId: string }).transactionId).toMatch(/^PAY-/);
    expect(JSON.stringify(paiement)).not.toContain(CARTE_TEST_ACCEPTEE);
  });

  it('refuse la carte de test qui simule un refus', () => {
    let erreur: unknown;
    service.payer(carte(CARTE_TEST_REFUSEE), 23).subscribe({ error: (e) => (erreur = e) });

    vi.advanceTimersByTime(2000);

    expect(erreur).toBeInstanceOf(PaiementRefuseError);
  });

  it('rembourse', () => {
    let fini = false;
    service
      .rembourser({ montant: 23 })
      .subscribe(() => (fini = true));

    vi.advanceTimersByTime(500);

    expect(fini).toBe(true);
  });
});