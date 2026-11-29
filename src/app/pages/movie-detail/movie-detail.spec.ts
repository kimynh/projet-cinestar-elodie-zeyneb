import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LOCALE_ID } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { MovieDetail } from './movie-detail';

registerLocaleData(localeFr);

describe('MovieDetail', () => {
  let fixture: ComponentFixture<MovieDetail>;
  let httpMock: HttpTestingController;

  const seance = (id: number, date: string, heure: string) => ({
    id,
    tmdbId: 7,
    cinemaId: 1,
    salleId: 1,
    date,
    heure,
    version: 'VF',
    siegesPris: [],
    cinema: { id: 1, nom: 'Ciné Star', ville: 'Paris', adresse: '' },
  });

  beforeEach(async () => {
    // On est le 1er décembre 2026 à 9 h : toutes les séances ci-dessous sont à venir
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T09:00'));

    await TestBed.configureTestingModule({
      imports: [MovieDetail],
      providers: [
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'fr' },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MovieDetail);
    httpMock = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('id', '7');
    fixture.detectChanges();
    await fixture.whenStable();

    httpMock
      .expectOne((r) => r.url.endsWith('/movie/7'))
      .flush({ id: 7, title: 'Dune', genres: [] });
    httpMock.expectOne((r) => r.url.endsWith('/movie/7/credits')).flush({ cast: [] });
    httpMock.expectOne((r) => r.url.endsWith('/movie/7/reviews')).flush({ results: [] });
    httpMock
      .match((r) => r.url.endsWith('/movie/7/videos'))
      .forEach((r) => r.flush({ results: [] }));
    httpMock
      .expectOne((r) => r.url.endsWith('/seances'))
      .flush([
        seance(1, '2026-12-01', '14:00'),
        seance(2, '2026-12-01', '20:30'),
        seance(3, '2026-12-02', '18:00'),
        seance(4, '2026-12-05', '11:00'),
      ]);
    // La recherche de la bande-annonce en VO part après la réponse en français
    httpMock
      .match((r) => r.url.endsWith('/movie/7/videos'))
      .forEach((r) => r.flush({ results: [] }));
    await fixture.whenStable();
  });

  afterEach(() => vi.useRealTimers());

  const page = (): HTMLElement => fixture.nativeElement;
  const horaires = () =>
    Array.from(page().querySelectorAll('.horaire strong')).map((h) => h.textContent);

  it('propose un jour par pastille et affiche le plus proche par défaut', () => {
    const pastilles = Array.from(page().querySelectorAll('.jours .pastille')).map(
      (p) =>
        `${p.querySelector('.capitale')!.textContent!.trim()} : ${p.querySelector('small')!.textContent}`,
    );
    expect(pastilles).toEqual(["Aujourd'hui : 2", 'Demain : 1', 'sam. 5 déc. : 1']);
    expect(page().querySelector('.jours .active')?.textContent).toContain("Aujourd'hui");
    expect(horaires()).toEqual(['14:00', '20:30']);
  });

  it('n’affiche que les séances du jour choisi', () => {
    (page().querySelectorAll('.jours .pastille')[2] as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(horaires()).toEqual(['11:00']);
  });
});
