import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PackAchete } from '../models/pack.model';
import { AuthService } from './auth.service';
import { PaiementRefuseError, PaiementService } from './paiement.service';

import {
  CodeInconnuError,
  PackDejaDansLeCompteError,
  PackInsuffisantError,
  PackInutilisableError,
  PackService,
} from './pack.service';

describe('PackService', () => {
  let service: PackService;
  let httpMock: HttpTestingController;
  const url = `${environment.apiUrl}/packs`;
  const payer = vi.fn();
  const rembourser = vi.fn(() => of(undefined));
  const carte = { titulaire: 'A B', numero: '1234567812345678', expiration: '12/40', cvc: '123' };
  const paiement = { montant: 54, carte: { marque: 'Visa', derniersChiffres: '5678' } };

  const packAchete = (modif: Partial<PackAchete> = {}): PackAchete => ({
    id: 9,
    userId: 3,
    formule: 'noel',
    code: 'CS-AAAA-BBBB',
    places: 6,
    placesRestantes: 6,
    acheteLe: '2026-11-01',
    expireLe: '2099-01-01',
    aOffrir: false,
    paiement,
    ...modif,
  });

  beforeEach(() => {
    payer.mockReset().mockReturnValue(of(paiement));
    rembourser.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser: signal({ id: 3, email: 'a@b.fr' }) } },
        { provide: PaiementService, useValue: { payer, rembourser } },
      ],
    });
    service = TestBed.inject(PackService);
    httpMock = TestBed.inject(HttpTestingController);
    TestBed.tick();
    // Chargement automatique à la connexion : aucun pack pour l'instant
    httpMock.expectOne((r) => r.url === url && r.params.get('userId') === '3').flush([]);
  });

  afterEach(() => httpMock.verify());

  describe('achat', () => {
    it('paie le prix du pack puis l’enregistre avec un code et toutes ses places', () => {
      let achete: PackAchete | undefined;
      service.acheter('noel', true, carte).subscribe((p) => (achete = p));

      expect(payer).toHaveBeenCalledWith(carte, 54);
      const post = httpMock.expectOne({ method: 'POST', url });
      expect(post.request.body).toMatchObject({
        userId: 3,
        formule: 'noel',
        places: 6,
        placesRestantes: 6,
        aOffrir: true,
      });
      expect(post.request.body.code).toMatch(/^CS-/);
      // Valable un an
      expect(
        new Date(post.request.body.expireLe).getFullYear() -
          new Date(post.request.body.acheteLe).getFullYear(),
      ).toBe(1);
      post.flush({ ...post.request.body, id: 9 });

      expect(achete?.id).toBe(9);
      expect(service.mesPacks().length).toBe(1);
      // Acheté pour être offert : on ne le propose pas à l'acheteur pour ses réservations
      expect(service.utilisables()).toEqual([]);
    });

    it('n’enregistre rien si la banque refuse', () => {
      payer.mockReturnValue(throwError(() => new PaiementRefuseError()));
      let erreur: unknown;
      service.acheter('duo', false, carte).subscribe({ error: (e) => (erreur = e) });

      expect(erreur).toBeInstanceOf(PaiementRefuseError);
      httpMock.expectNone({ method: 'POST', url });
    });

    it('rembourse si le pack ne peut pas être enregistré', () => {
      service.acheter('duo', false, carte).subscribe({ error: () => undefined });
      httpMock.expectOne({ method: 'POST', url }).flush({}, { status: 500, statusText: 'Erreur' });

      expect(rembourser).toHaveBeenCalled();
    });
  });

  describe('codes cadeaux', () => {
    it('retrouve un pack par son code, même mal tapé', () => {
      let trouve: PackAchete | undefined;
      service.trouverParCode('cs aaaa bbbb').subscribe((p) => (trouve = p));

      const req = httpMock.expectOne((r) => r.url === url && r.params.has('code'));
      expect(req.request.params.get('code')).toBe('CS-AAAA-BBBB');
      req.flush([packAchete({ userId: 8 })]);
      expect(trouve?.id).toBe(9);
    });

    it('refuse un code inconnu, un pack épuisé ou expiré', () => {
      const erreurs: unknown[] = [];
      for (const reponse of [
        [],
        [packAchete({ placesRestantes: 0 })],
        [packAchete({ expireLe: '2020-01-01' })],
      ]) {
        service.trouverParCode('CS-AAAA-BBBB').subscribe({ error: (e) => erreurs.push(e) });
        httpMock.expectOne((r) => r.params.has('code')).flush(reponse);
      }
      expect(erreurs[0]).toBeInstanceOf(CodeInconnuError);
      expect(erreurs[1]).toBeInstanceOf(PackInutilisableError);
      expect(erreurs[2]).toBeInstanceOf(PackInutilisableError);
    });

    it('active un pack offert : il passe dans le compte de la personne', () => {
      service.activer('CS-AAAA-BBBB').subscribe();
      httpMock
        .expectOne((r) => r.params.has('code'))
        .flush([packAchete({ userId: 8, aOffrir: true })]);

      const patch = httpMock.expectOne({ method: 'PATCH', url: `${url}/9` });
      expect(patch.request.body).toEqual({ userId: 3, aOffrir: false });
      patch.flush(packAchete());
      expect(service.utilisables().map((p) => p.id)).toEqual([9]);
    });

    it('refuse d’activer un pack déjà dans le compte', () => {
      let erreur: unknown;
      service.activer('CS-AAAA-BBBB').subscribe({ error: (e) => (erreur = e) });
      httpMock.expectOne((r) => r.params.has('code')).flush([packAchete()]);

      expect(erreur).toBeInstanceOf(PackDejaDansLeCompteError);
    });
  });

  describe('décompte des places', () => {
    it('décompte à partir du nombre de places relu juste avant', () => {
      service.consommer(9, 2).subscribe();
      // Entre-temps, une place a servi ailleurs : il en reste 5, pas 6
      httpMock
        .expectOne({ method: 'GET', url: `${url}/9` })
        .flush(packAchete({ placesRestantes: 5 }));
      const patch = httpMock.expectOne({ method: 'PATCH', url: `${url}/9` });
      expect(patch.request.body).toEqual({ placesRestantes: 3 });
      patch.flush({ placesRestantes: 3 });
    });

    it('refuse s’il ne reste pas assez de places', () => {
      let erreur: unknown;
      service.consommer(9, 3).subscribe({ error: (e) => (erreur = e) });
      httpMock
        .expectOne({ method: 'GET', url: `${url}/9` })
        .flush(packAchete({ placesRestantes: 2 }));

      expect(erreur).toBeInstanceOf(PackInsuffisantError);
      httpMock.expectNone({ method: 'PATCH', url: `${url}/9` });
    });

    it('recrédite sans dépasser la taille du pack', () => {
      service.recrediter(9, 3).subscribe();
      httpMock
        .expectOne({ method: 'GET', url: `${url}/9` })
        .flush(packAchete({ placesRestantes: 5 }));
      const patch = httpMock.expectOne({ method: 'PATCH', url: `${url}/9` });
      expect(patch.request.body).toEqual({ placesRestantes: 6 });
      patch.flush({ placesRestantes: 6 });
    });
  });
});
