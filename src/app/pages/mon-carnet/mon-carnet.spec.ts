import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

import { MonCarnet } from './mon-carnet';

describe('MonCarnet', () => {
  let fixture: ComponentFixture<MonCarnet>;
  let httpMock: HttpTestingController;

  const entree = (id: number, tmdbId: number, statut: string, modifieLe: string) => ({
    id,
    userId: 3,
    tmdbId,
    statut,
    modifieLe,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MonCarnet],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: { currentUser: signal({ id: 3, email: 'a@b.fr' }), estConnecte: signal(true) },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MonCarnet);
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    // Le service charge le carnet à la connexion, la page le recharge en s'ouvrant
    httpMock
      .match((r) => r.url.endsWith('/carnet'))
      .forEach((r) =>
        r.flush([
          entree(1, 10, 'a-voir', '2026-11-01'),
          entree(2, 20, 'a-voir', '2026-11-20'),
          entree(3, 30, 'adore', '2026-11-10'),
        ]),
      );
    for (const id of [10, 20, 30]) {
      httpMock
        .expectOne((r) => r.url.endsWith(`/movie/${id}`))
        .flush({ id, title: `Film ${id}`, poster_path: null });
    }
    await fixture.whenStable();
  });

  const page = (): HTMLElement => fixture.nativeElement;
  const titres = () =>
    Array.from(page().querySelectorAll('.carte-film__titre')).map((t) => t.textContent);

  it('compte les films de chaque catégorie', () => {
    const compteurs = Array.from(page().querySelectorAll('[role="tab"] .compteur')).map(
      (c) => c.textContent,
    );
    expect(compteurs).toEqual(['2', '1', '0', '0']);
  });

  it('affiche les films « À voir », les derniers classés d’abord', () => {
    expect(titres()).toEqual(['Film 20', 'Film 10']);
  });

  it('change de catégorie avec les onglets, et explique une catégorie vide', () => {
    (page().querySelectorAll('[role="tab"]')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(titres()).toEqual(['Film 30']);

    (page().querySelectorAll('[role="tab"]')[3] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(page().querySelector('.etat-vide')?.textContent).toContain(
      'ne recommanderiez à personne',
    );
  });
});
