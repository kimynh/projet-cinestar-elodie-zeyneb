import { LOCALE_ID } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Reservation } from '../../core/models/reservation.model';
import { ReservationService } from '../../core/services/reservation.service';

import { MyBookings } from './my-bookings';

// Comme dans app.config.ts : dates et montants en français
registerLocaleData(localeFr);

describe('MyBookings', () => {
  let fixture: ComponentFixture<MyBookings>;
  let httpMock: HttpTestingController;
  const annuler = vi.fn(() => of(undefined));

  const reservation: Reservation = {
    id: 7,
    userId: 3,
    seanceId: 2,
    sieges: ['E5', 'E6'],
    createdAt: '',
    seance: {
      id: 2,
      tmdbId: 99,
      cinemaId: 1,
      salleId: 1,
      date: '2030-12-02',
      heure: '20:30',
      version: 'VF',
      siegesPris: [],
      salle: { id: 1, cinemaId: 1, nom: 'Salle 3', rangees: 8, siegesParRangee: 12 },
      cinema: { id: 1, nom: 'Ciné Star', ville: 'Paris', adresse: '' },
    },
  };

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

  afterEach(() => vi.useRealTimers());

  async function creer(reservations: Reservation[]) {
    await TestBed.configureTestingModule({
      imports: [MyBookings],
      providers: [
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'fr' },
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ReservationService,
          useValue: { getMesReservations: () => of(reservations), annuler },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MyBookings);
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  }

  it('affiche l’affiche du film de chaque réservation', async () => {
    await creer([reservation]);
    httpMock
      .expectOne((r) => r.url.endsWith('/movie/99'))
      .flush({ id: 99, title: 'Dune', poster_path: '/dune.jpg' });
    await fixture.whenStable();

    const img: HTMLImageElement = fixture.nativeElement.querySelector('.billet__film img');
    expect(img.src).toContain('/dune.jpg');
    expect(fixture.nativeElement.querySelector('h2').textContent).toContain('Dune');
  });

  it('affiche le billet électronique avec son numéro', async () => {
    await creer([reservation]);
    httpMock
      .expectOne((r) => r.url.endsWith('/movie/99'))
      .flush({ id: 99, title: 'Dune', poster_path: null });
    await fixture.whenStable();

    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    fixture.nativeElement.querySelector('.voir-billet').click();
    fixture.detectChanges();

    expect(dialog.textContent).toContain('N° CS-00007');
    expect(dialog.querySelectorAll('.code-barres rect').length).toBeGreaterThan(10);
  });

  it('indique qu’une réservation est payée en ligne', async () => {
    const payee = {
      ...reservation,
      paiement: { montant: 23, carte: { marque: 'Visa', derniersChiffres: '4242' } },
    };
    await creer([payee]);
    httpMock
      .expectOne((r) => r.url.endsWith('/movie/99'))
      .flush({ id: 99, title: 'Dune', poster_path: null });
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('.statut-paiement').textContent).toContain(
      'Payé en ligne',
    );
  });

  it('invite à réserver quand il n’y a aucune réservation', async () => {
    await creer([]);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('.etat-vide').textContent).toContain(
      'Aucune réservation',
    );
  });

  it('annule un billet après confirmation et le retire de la liste', async () => {
    vi.useFakeTimers();
    await creer([reservation]);
    httpMock
      .expectOne((r) => r.url.endsWith('/movie/99'))
      .flush({ id: 99, title: 'Dune', poster_path: null });
    fixture.detectChanges();

    const page: HTMLElement = fixture.nativeElement;
    (page.querySelector('.annuler') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(page.querySelector('app-annulation')?.textContent).toContain('Annuler ce billet ?');

    (page.querySelector('.bouton-annuler') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(annuler).toHaveBeenCalledWith(reservation);
    expect(page.querySelector('.toast')?.textContent).toContain('E5, E6 sont à nouveau libres');

    vi.advanceTimersByTime(600);
    fixture.detectChanges();
    expect(page.querySelector('article.billet')).toBeNull();
  });

  // Deux séances passées (octobre et novembre 2020) et une à venir
  function passee(id: number, date: string, sieges: string[], total?: number): Reservation {
    return { ...reservation, id, sieges, total, seance: { ...reservation.seance!, date } };
  }

  function flushFilms() {
    httpMock
      .match((r) => r.url.includes('/movie/'))
      .forEach((req) => req.flush({ id: 99, title: 'Dune', poster_path: null }));
  }

  function cliquerOnglet(texte: string) {
    const onglets: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('[role="tab"]'),
    );
    onglets.find((o) => o.textContent!.includes(texte))!.click();
    fixture.detectChanges();
  }

  it('sépare les séances à venir de l’historique', async () => {
    await creer([
      passee(1, '2020-10-05', ['A1']),
      passee(2, '2020-11-20', ['B1', 'B2']),
      reservation,
    ]);
    flushFilms();
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;

    expect(page.querySelector('[aria-selected="true"]')?.textContent).toContain('À venir');
    expect(page.querySelectorAll('app-carte-reservation').length).toBe(1);

    cliquerOnglet('Historique');

    const mois = Array.from(page.querySelectorAll('.mois')).map((m) => m.textContent?.trim());
    // La séance la plus récente d'abord
    expect(mois).toEqual(['novembre 2020', 'octobre 2020']);
    expect(page.querySelectorAll('app-carte-reservation').length).toBe(2);
  });

  it('résume l’historique : séances, films, places et montant dépensé', async () => {
    await creer([passee(1, '2020-10-05', ['A1'], 9.5), passee(2, '2020-11-20', ['B1', 'B2'], 19)]);
    flushFilms();
    await fixture.whenStable();

    // Aucune séance à venir : l'historique s'ouvre directement
    const cases: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.bilan div'));
    const bilan = cases.map(
      (c) => `${c.querySelector('dt')!.textContent} : ${c.querySelector('dd')!.textContent}`,
    );
    expect(bilan).toEqual(['Séances : 2', 'Film : 1', 'Places : 3', 'Dépensé : 28,50\u00a0€']);
  });

  it('marque les billets passés comme vus, sans bouton Annuler', async () => {
    await creer([passee(1, '2020-01-01', ['A1'])]);
    flushFilms();
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;

    expect(page.querySelector('.tampon')?.textContent).toContain('Vu');
    expect(page.querySelector('.annuler')).toBeNull();
    expect(page.textContent).toContain('Séance passée');
    // Le billet électronique reste consultable, en souvenir
    expect(page.querySelector('.voir-billet')).not.toBeNull();
  });
});
