import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

import { Favorites } from './favorites';

type TestRequestFlush = TestRequest['flush'];

describe('Favorites', () => {
  let fixture: ComponentFixture<Favorites>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Favorites],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        // La page est protégée par le guard : on y arrive toujours connecté
        {
          provide: AuthService,
          useValue: { currentUser: signal({ id: 3, email: 'a@b.fr' }), estConnecte: signal(true) },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Favorites);
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  // Le service charge les favoris dès la connexion, et la page les recharge en s'ouvrant
  function repondreFavoris(...args: Parameters<TestRequestFlush>) {
    const requetes = httpMock.match((r) => r.url.endsWith('/favoris'));
    expect(requetes.length).toBeGreaterThan(0);
    requetes.forEach((req) => {
      expect(req.request.params.get('userId')).toBe('3');
      req.flush(...args);
    });
  }

  it('affiche les films favoris de l’utilisateur', async () => {
    repondreFavoris([{ id: 1, userId: 3, tmdbId: 99 }]);
    httpMock
      .expectOne((r) => r.url.endsWith('/movie/99'))
      .flush({ id: 99, title: 'Dune', poster_path: null });
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelectorAll('app-movie-card').length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Dune');
  });

  it('invite à découvrir des films quand il n’y a aucun favori', async () => {
    // json-server-auth répond 403 quand l'utilisateur n'a encore aucun favori
    repondreFavoris('Private resource access', { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('pas encore de film favori');
  });
});
