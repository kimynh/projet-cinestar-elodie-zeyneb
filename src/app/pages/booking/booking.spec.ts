import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Seance } from '../../core/models/seance.model';
import { PaiementRefuseError } from '../../core/services/paiement.service';
import { ReservationService, SiegesDejaPrisError } from '../../core/services/reservation.service';

import { Booking } from './booking';

describe('Booking', () => {
  let fixture: ComponentFixture<Booking>;
  let httpMock: HttpTestingController;
  const reserver = vi.fn();

  const seance: Seance = {
    id: 2,
    tmdbId: 1,
    cinemaId: 1,
    salleId: 1,
    date: '2030-12-02',
    heure: '20:30',
    version: 'VF',
    siegesPris: ['A1'],
    salle: { id: 1, cinemaId: 1, nom: 'Salle 3', rangees: 2, siegesParRangee: 3 },
  };

  const reservation = { id: 42, userId: 3, seanceId: 2, sieges: ['B2'], createdAt: '' };

  // jsdom ne sait pas ouvrir/fermer une <dialog> : on imite le comportement du navigateur
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  });

  beforeEach(async () => {
    reserver.mockReset();
    await TestBed.configureTestingModule({
      imports: [Booking],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ReservationService, useValue: { reserver } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Booking);
    httpMock = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('seanceId', '2');
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url.endsWith('/seances/2')).flush(seance);
    httpMock.expectOne((r) => r.url.endsWith('/movie/1')).flush({ id: 1, title: 'Dune' });
    await fixture.whenStable();
  });

  const page = () => fixture.nativeElement as HTMLElement;

  function choisirSiege(label: string) {
    (page().querySelector(`[aria-label="Siège ${label}"]`) as HTMLElement).click();
    fixture.detectChanges();
  }

  function choisirTarif(siege: string, tarifId: string) {
    const select = page().querySelector(
      `[aria-label="Tarif du siège ${siege}"]`,
    ) as HTMLSelectElement;
    select.value = tarifId;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function cliquerBouton() {
    (page().querySelector('.recap .bouton-or') as HTMLButtonElement).click();
    fixture.detectChanges();
  }

  function saisir(champ: string, valeur: string) {
    const input = page().querySelector(`[formControlName="${champ}"]`) as HTMLInputElement;
    input.value = valeur;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function remplirCarte(numero = '4242424242424242') {
    saisir('titulaire', 'Ada Lovelace');
    saisir('numero', numero);
    saisir('expiration', '1240');
    saisir('cvc', '123');
  }

  const boutonPayer = () =>
    page().querySelector('app-paiement-carte button[type="submit"]') as HTMLButtonElement;

  describe('tarifs', () => {
    it('affiche tous les tarifs avant même de choisir un siège', () => {
      expect(page().querySelectorAll('.tarifs li').length).toBeGreaterThan(1);
      expect(page().querySelector('.tarifs')?.textContent).toContain('Moins de 14 ans');
    });

    it('propose un tarif par siège choisi, en plein tarif au départ', () => {
      choisirSiege('B2');
      choisirSiege('B3');

      const selects = page().querySelectorAll<HTMLSelectElement>('.places__tarif');
      expect(selects.length).toBe(2);
      expect(selects[0].value).toBe('plein');
      expect(page().querySelector('.total')?.textContent).toMatch(/23[.,]00/);
    });

    it('recalcule le total quand on change le tarif d’un siège', () => {
      choisirSiege('B2');
      choisirSiege('B3');
      choisirTarif('B3', 'enfant');

      expect(page().querySelector('.total')?.textContent).toMatch(/18[.,]00/);
    });

    it('remet le plein tarif sur un siège décoché puis rechoisi', () => {
      choisirSiege('B2');
      choisirTarif('B2', 'enfant');
      choisirSiege('B2');
      choisirSiege('B2');

      expect((page().querySelector('.places__tarif') as HTMLSelectElement).value).toBe('plein');
    });
  });

  describe('places déjà prises', () => {
    it('prévient et retire le siège s’il vient d’être pris par quelqu’un d’autre', async () => {
      reserver.mockReturnValue(
        throwError(() => new SiegesDejaPrisError(['B2'], { ...seance, siegesPris: ['A1', 'B2'] })),
      );

      choisirSiege('B2');
      cliquerBouton();
      remplirCarte();
      boutonPayer().click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(page().querySelector('.recap .erreur')?.textContent).toContain('B2');
      expect(page().querySelector('.places')).toBeNull();
      expect(page().querySelector('app-paiement-carte')).toBeNull();
      expect(page().querySelector('.confirmation')).toBeNull();
    });
  });

  describe('paiement en ligne', () => {
    it('ouvre la fenêtre de carte avec le montant à payer', () => {
      choisirSiege('B2');
      choisirSiege('B3');
      cliquerBouton();

      expect(reserver).not.toHaveBeenCalled();
      const fenetre = page().querySelector('app-paiement-carte');
      expect(fenetre).not.toBeNull();
      expect(fenetre?.textContent).toMatch(/23[.,]00/);
    });

    it('empêche de payer tant que la carte n’est pas valide', () => {
      choisirSiege('B2');
      cliquerBouton();

      expect(boutonPayer().disabled).toBe(true);
      // Il manque un chiffre au numéro
      remplirCarte('424242424242424');
      expect(boutonPayer().disabled).toBe(true);

      // Paiement simulé : n'importe quels 16 chiffres conviennent
      saisir('numero', '1234567812345678');
      expect(boutonPayer().disabled).toBe(false);
    });

    it('paie avec la carte saisie puis affiche la confirmation', async () => {
      reserver.mockReturnValue(
        of({
          ...reservation,
          paiement: {
            montant: 11.5,
            carte: { marque: 'Visa', derniersChiffres: '4242' },
          },
        }),
      );

      choisirSiege('B2');
      cliquerBouton();
      remplirCarte();
      boutonPayer().click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(reserver).toHaveBeenCalledWith(2, {
        places: [{ siege: 'B2', tarifId: 'plein', prix: 11.5 }],
        carte: {
          titulaire: 'Ada Lovelace',
          numero: '4242424242424242',
          expiration: '12/40',
          cvc: '123',
        },
      });
      expect(page().querySelector('app-paiement-carte')).toBeNull();
      expect(page().querySelector('.confirmation')?.textContent).toContain('Payé en ligne');
      expect(page().querySelector('.confirmation')?.textContent).toContain('•••• 4242');
      // Payé : le billet a son code-barres
      expect(page().querySelector('.confirmation .code-barres')).not.toBeNull();
    });

    it('garde la fenêtre ouverte avec un message si la banque refuse, sans perdre les places', async () => {
      reserver.mockReturnValue(throwError(() => new PaiementRefuseError()));

      choisirSiege('B2');
      cliquerBouton();
      remplirCarte();
      boutonPayer().click();
      fixture.detectChanges();
      await fixture.whenStable();

      const fenetre = page().querySelector('app-paiement-carte');
      expect(fenetre?.querySelector('.erreur')?.textContent).toContain('Paiement refusé');
      expect(page().querySelector('.confirmation')).toBeNull();
      expect(page().querySelectorAll('.places li').length).toBe(1);
    });
  });

  it('refuse une séance déjà commencée et propose les prochaines', async () => {
    fixture.componentRef.setInput('seanceId', '3');
    fixture.detectChanges();
    httpMock
      .expectOne((r) => r.url.endsWith('/seances/3'))
      .flush({ ...seance, id: 3, date: '2020-01-01' });
    httpMock.expectOne((r) => r.url.endsWith('/movie/1')).flush({ id: 1, title: 'Dune' });
    await fixture.whenStable();

    const page: HTMLElement = fixture.nativeElement;
    expect(page.textContent).toContain('cette séance a déjà commencé');
    expect(page.querySelector('app-seat-map')).toBeNull();
  });
});
