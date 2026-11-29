import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Video } from '../models/movie.model';

import { TmdbService } from './tmdb.service';

describe('TmdbService', () => {
  let service: TmdbService;
  let httpMock: HttpTestingController;

  const video = (key: string, type: string, official = true, site = 'YouTube'): Video => ({
    key,
    type,
    official,
    site,
  });
  const requeteVideos = (langue: string | null) =>
    httpMock.expectOne(
      (r) => r.url.endsWith('/movie/7/videos') && r.params.get('language') === langue,
    );

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TmdbService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('préfère la bande-annonce officielle française sur YouTube', () => {
    let cle: string | null = null;
    service.getBandeAnnonce(7).subscribe((c) => (cle = c));

    // Sans paramètre, l'intercepteur ajoute la langue française
    requeteVideos(null).flush({
      results: [
        video('teaser', 'Teaser'),
        video('vimeo', 'Trailer', true, 'Vimeo'),
        video('non-officielle', 'Trailer', false),
        video('officielle', 'Trailer'),
      ],
    });

    expect(cle).toBe('officielle');
  });

  it('se rabat sur la version originale quand il n’y a rien en français', () => {
    let cle: string | null = null;
    service.getBandeAnnonce(7).subscribe((c) => (cle = c));

    requeteVideos(null).flush({ results: [video('coulisses', 'Behind the Scenes')] });
    requeteVideos('en-US').flush({ results: [video('vo', 'Trailer')] });

    expect(cle).toBe('vo');
  });

  it('renvoie null quand le film n’a aucune bande-annonce', () => {
    let cle: string | null = 'pas encore';
    service.getBandeAnnonce(7).subscribe((c) => (cle = c));

    requeteVideos(null).flush({ results: [] });
    requeteVideos('en-US').flush({ results: [] });

    expect(cle).toBeNull();
  });
});
