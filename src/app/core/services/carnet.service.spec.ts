import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

import { CarnetService } from './carnet.service';

describe('CarnetService', () => {
  let service: CarnetService;
  let httpMock: HttpTestingController;
  const url = `${environment.apiUrl}/carnet`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser: signal({ id: 3, email: 'a@b.fr' }) } },
      ],
    });
    service = TestBed.inject(CarnetService);
    httpMock = TestBed.inject(HttpTestingController);
    TestBed.tick();
    // Chargement automatique à la connexion : le carnet est vide (403 de json-server-auth)
    httpMock
      .expectOne((r) => r.url === url)
      .flush('Private resource access', { status: 403, statusText: 'Forbidden' });
  });

  afterEach(() => httpMock.verify());

  it('ajoute, change puis retire le classement d’un film', () => {
    service.classer(7, 'a-voir').subscribe();
    const post = httpMock.expectOne({ method: 'POST', url });
    expect(post.request.body).toMatchObject({ userId: 3, tmdbId: 7, statut: 'a-voir' });
    post.flush({ ...post.request.body, id: 1 });
    expect(service.statutDe(7)).toBe('a-voir');

    // Vu et adoré : on change de catégorie
    service.classer(7, 'adore').subscribe();
    const patch = httpMock.expectOne({ method: 'PATCH', url: `${url}/1` });
    expect(patch.request.body).toMatchObject({ statut: 'adore' });
    patch.flush({ ...post.request.body, id: 1, statut: 'adore' });
    expect(service.statutDe(7)).toBe('adore');

    // Recliquer sur la même catégorie retire le film du carnet
    service.classer(7, 'adore').subscribe();
    httpMock.expectOne({ method: 'DELETE', url: `${url}/1` }).flush({});
    expect(service.statutDe(7)).toBeNull();
  });

  it('ignore un double clic pendant l’enregistrement', () => {
    service.classer(7, 'a-voir').subscribe();
    service.classer(7, 'a-voir').subscribe();

    httpMock
      .expectOne({ method: 'POST', url })
      .flush({ id: 1, userId: 3, tmdbId: 7, statut: 'a-voir', modifieLe: '' });
  });
});
