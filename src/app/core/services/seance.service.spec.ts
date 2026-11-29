import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { Seance } from '../models/seance.model';

import { SeanceService } from './seance.service';

describe('SeanceService', () => {
  let service: SeanceService;
  let httpMock: HttpTestingController;

  const seance = (id: number, date: string, heure: string) => ({ id, date, heure }) as Seance;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SeanceService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => vi.useRealTimers());

  it('getByFilm ne garde que les séances qui n’ont pas encore commencé', () => {
    // On est le 2 décembre 2026 à 18 h
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T18:00'));

    let ids: number[] = [];
    service.getByFilm(42).subscribe((seances) => (ids = seances.map((s) => s.id)));

    // json-server ne renvoie que les séances à partir d'aujourd'hui
    const req = httpMock.expectOne((r) => r.url === `${environment.apiUrl}/seances`);
    expect(req.request.params.get('date_gte')).toBe('2026-12-02');

    req.flush([
      seance(1, '2026-12-02', '14:00'),
      seance(2, '2026-12-02', '20:30'),
      seance(3, '2026-12-03', '10:00'),
    ]);

    // La séance de 14 h est déjà commencée
    expect(ids).toEqual([2, 3]);
  });
});
