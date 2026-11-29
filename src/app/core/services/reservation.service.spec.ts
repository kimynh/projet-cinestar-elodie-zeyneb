import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CarteBancaire, Paiement } from '../models/paiement.model';
import { PlaceReservee } from '../models/reservation.model';
import { Seance } from '../models/seance.model';
import { AuthService } from './auth.service';
import { PackService } from './pack.service';
import { PaiementRefuseError, PaiementService } from './paiement.service';

import {
  CommandeReservation,
  ReservationService,
  SeanceCommenceeError,
  SiegesDejaPrisError,
} from './reservation.service';

describe('ReservationService', () => {
  let service: ReservationService;
  let httpMock: HttpTestingController;
  const url = environment.apiUrl;

  const seance: Seance = {
    id: 7,
    tmdbId: 1,
    cinemaId: 1,
    salleId: 1,
    date: '2030-12-02',
    heure: '20:30',
    version: 'VF',
    siegesPris: ['A1'],
  };

  const payer = vi.fn();
  const rembourser = vi.fn();
  const consommer = vi.fn();
  const recrediter = vi.fn();

  const place = (
    siege: string,
    tarifId: PlaceReservee['tarifId'] = 'plein',
    prix = 11.5,
  ): PlaceReservee => ({
    siege,
    tarifId,
    prix,
  });
  const carte: CarteBancaire = {
    titulaire: 'A B',
    numero: '4242424242424242',
    expiration: '12/40',
    cvc: '123',
  };
  const paiementEnLigne: Paiement = {
    montant: 20.5,
    carte: { marque: 'Visa', derniersChiffres: '4242' },
    transactionId: 'PAY-TEST',
  };
  const commande = (...places: PlaceReservee[]): CommandeReservation => ({ places, carte });

  beforeEach(() => {
    payer.mockReset();
    // Par défaut, la banque accepte le paiement
    payer.mockReturnValue(of(paiementEnLigne));
    rembourser.mockReset();
    rembourser.mockReturnValue(of(undefined));
    consommer.mockReset().mockReturnValue(of({}));
    recrediter.mockReset().mockReturnValue(of({}));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser: () => ({ id: 3, email: 'a@b.fr' }) } },
        { provide: PaiementService, useValue: { payer, rembourser } },
        { provide: PackService, useValue: { consommer, recrediter } },
      ],
    });
    service = TestBed.inject(ReservationService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('marque les sièges comme pris puis enregistre la réservation', () => {
    let id: number | undefined;
    service.reserver(7, commande(place('C4'), place('C5'))).subscribe((resa) => (id = resa.id));

    httpMock.expectOne((r) => r.url === `${url}/seances/7`).flush(seance);

    const patch = httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` });
    expect(patch.request.body).toEqual({ siegesPris: ['A1', 'C4', 'C5'] });
    patch.flush({});

    const post = httpMock.expectOne({ method: 'POST', url: `${url}/reservations` });
    expect(post.request.body).toMatchObject({
      userId: 3,
      seanceId: 7,
      sieges: ['C4', 'C5'],
      total: 23,
    });
    post.flush({ ...post.request.body, id: 12 });

    expect(id).toBe(12);
  });

  it('refuse si un siège a été pris entre-temps, sans rien modifier', () => {
    let erreur: unknown;
    service
      .reserver(7, commande(place('A1'), place('C4')))
      .subscribe({ error: (e) => (erreur = e) });

    httpMock.expectOne((r) => r.url === `${url}/seances/7`).flush(seance);

    expect(erreur).toBeInstanceOf(SiegesDejaPrisError);
    expect((erreur as SiegesDejaPrisError).sieges).toEqual(['A1']);
  });

  it('refuse une séance déjà commencée, sans prendre de siège ni payer', () => {
    let erreur: unknown;
    service.reserver(7, commande(place('C4'))).subscribe({ error: (e) => (erreur = e) });

    httpMock
      .expectOne((r) => r.url === `${url}/seances/7`)
      .flush({ ...seance, date: '2020-01-01' });

    expect(erreur).toBeInstanceOf(SeanceCommenceeError);
    expect(payer).not.toHaveBeenCalled();
  });

  it('libère les sièges si la réservation ne peut pas être enregistrée', () => {
    let echec = false;
    service.reserver(7, commande(place('C4'))).subscribe({ error: () => (echec = true) });

    httpMock.expectOne((r) => r.url === `${url}/seances/7`).flush(seance);
    httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` }).flush({});
    httpMock
      .expectOne({ method: 'POST', url: `${url}/reservations` })
      .flush({}, { status: 500, statusText: 'Erreur' });

    const annulation = httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` });
    expect(annulation.request.body).toEqual({ siegesPris: ['A1'] });
    annulation.flush({});

    expect(echec).toBe(true);
  });

  it('enregistre les tarifs et le total avec la réservation', () => {
    payer.mockReturnValue(of(paiementEnLigne));
    service
      .reserver(7, commande(place('C4', 'plein', 11.5), place('C5', 'enfant', 6.5)))
      .subscribe();

    httpMock.expectOne((r) => r.url === `${url}/seances/7`).flush(seance);
    httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` }).flush({});
    const post = httpMock.expectOne({ method: 'POST', url: `${url}/reservations` });

    expect(post.request.body).toMatchObject({
      places: [
        { siege: 'C4', tarifId: 'plein', prix: 11.5 },
        { siege: 'C5', tarifId: 'enfant', prix: 6.5 },
      ],
      total: 18,
    });
    expect(payer).toHaveBeenCalledWith(carte, 18);
    post.flush({ id: 1 });
  });

  it('paie en ligne après avoir bloqué les sièges, sans jamais enregistrer la carte', () => {
    payer.mockReturnValue(of(paiementEnLigne));
    service.reserver(7, commande(place('C4'), place('C5', 'etudiant', 9))).subscribe();

    httpMock.expectOne((r) => r.url === `${url}/seances/7`).flush(seance);
    // Les sièges sont bloqués avant le débit
    expect(payer).not.toHaveBeenCalled();
    httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` }).flush({});

    expect(payer).toHaveBeenCalledWith(carte, 20.5);
    const post = httpMock.expectOne({ method: 'POST', url: `${url}/reservations` });
    expect(post.request.body.paiement).toEqual(paiementEnLigne);
    expect(JSON.stringify(post.request.body)).not.toContain('4242424242424242');
    expect(JSON.stringify(post.request.body)).not.toContain('"cvc"');
    post.flush({ id: 1 });
  });

  it('libère les sièges et ne crée aucune réservation si le paiement est refusé', () => {
    payer.mockReturnValue(throwError(() => new PaiementRefuseError()));
    let erreur: unknown;
    service.reserver(7, commande(place('C4'))).subscribe({ error: (e) => (erreur = e) });

    httpMock.expectOne((r) => r.url === `${url}/seances/7`).flush(seance);
    httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` }).flush({});

    const liberation = httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` });
    expect(liberation.request.body).toEqual({ siegesPris: ['A1'] });
    liberation.flush({});

    httpMock.expectNone({ method: 'POST', url: `${url}/reservations` });
    expect(erreur).toBeInstanceOf(PaiementRefuseError);
  });

  it('rembourse la carte si la réservation échoue après le paiement', () => {
    payer.mockReturnValue(of(paiementEnLigne));
    let echec = false;
    service.reserver(7, commande(place('C4'))).subscribe({ error: () => (echec = true) });

    httpMock.expectOne((r) => r.url === `${url}/seances/7`).flush(seance);
    httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` }).flush({});
    httpMock
      .expectOne({ method: 'POST', url: `${url}/reservations` })
      .flush({}, { status: 500, statusText: 'Erreur' });

    expect(rembourser).toHaveBeenCalledWith(paiementEnLigne);
    httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` }).flush({});
    expect(echec).toBe(true);
  });

  it('getMesReservations complète la séance avec sa salle et son cinéma', () => {
    let resultat: unknown[] = [];
    service.getMesReservations().subscribe((r) => (resultat = r));

    httpMock
      .expectOne((r) => r.url === `${url}/reservations`)
      .flush([{ id: 1, userId: 3, seanceId: 7, sieges: ['C4'], createdAt: '', seance }]);
    httpMock.expectOne(`${url}/salles`).flush([{ id: 1, nom: 'Salle 3' }]);
    httpMock.expectOne(`${url}/cinemas`).flush([{ id: 1, nom: 'Ciné Star' }]);

    expect(resultat).toMatchObject([
      { id: 1, seance: { salle: { nom: 'Salle 3' }, cinema: { nom: 'Ciné Star' } } },
    ]);
  });

  it('getMesReservations renvoie une liste vide quand json-server répond 403', () => {
    let resultat: unknown[] | undefined;
    service.getMesReservations().subscribe((r) => (resultat = r));

    httpMock
      .expectOne((r) => r.url === `${url}/reservations`)
      .flush('Private resource access', { status: 403, statusText: 'Forbidden' });
    httpMock.expectOne(`${url}/salles`).flush([]);
    httpMock.expectOne(`${url}/cinemas`).flush([]);

    expect(resultat).toEqual([]);
  });

  it('annuler supprime la réservation puis libère seulement ses sièges', () => {
    let fini = false;
    service
      .annuler({ id: 5, userId: 3, seanceId: 7, sieges: ['C4', 'C5'], createdAt: '' })
      .subscribe(() => (fini = true));

    httpMock.expectOne({ method: 'DELETE', url: `${url}/reservations/5` }).flush({});
    // Entre-temps, quelqu'un d'autre a réservé D1 : il doit rester pris
    httpMock
      .expectOne((r) => r.url === `${url}/seances/7`)
      .flush({ ...seance, siegesPris: ['A1', 'C4', 'C5', 'D1'] });

    const patch = httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` });
    expect(patch.request.body).toEqual({ siegesPris: ['A1', 'D1'] });
    patch.flush({});

    expect(fini).toBe(true);
  });

  describe('avec un pack', () => {
    const avecPack = (
      siege: string,
      tarifId: PlaceReservee['tarifId'] = 'plein',
    ): PlaceReservee => ({
      siege,
      tarifId,
      prix: 0,
      packId: 4,
    });

    it('réserve sans passer par la banque quand le pack couvre toutes les places', () => {
      let id: number | undefined;
      service
        .reserver(7, { places: [avecPack('C4'), avecPack('C5')] })
        .subscribe((r) => (id = r.id));

      httpMock.expectOne((r) => r.url === `${url}/seances/7`).flush(seance);
      httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` }).flush({});

      expect(consommer).toHaveBeenCalledWith(4, 2);
      expect(payer).not.toHaveBeenCalled();
      const post = httpMock.expectOne({ method: 'POST', url: `${url}/reservations` });
      expect(post.request.body).toMatchObject({ total: 0, places: [{ packId: 4 }, { packId: 4 }] });
      expect(post.request.body.paiement).toBeUndefined();
      post.flush({ id: 12 });
      expect(id).toBe(12);
    });

    it('décompte le pack puis paie le reste par carte', () => {
      payer.mockReturnValue(of(paiementEnLigne));
      service.reserver(7, commande(avecPack('C4'), place('C5', 'etudiant', 9))).subscribe();

      httpMock.expectOne((r) => r.url === `${url}/seances/7`).flush(seance);
      httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` }).flush({});

      expect(consommer).toHaveBeenCalledWith(4, 1);
      expect(payer).toHaveBeenCalledWith(carte, 9);
      httpMock.expectOne({ method: 'POST', url: `${url}/reservations` }).flush({ id: 1 });
    });

    it('rend ses places au pack et libère les sièges si le paiement du reste est refusé', () => {
      payer.mockReturnValue(throwError(() => new PaiementRefuseError()));
      let erreur: unknown;
      service
        .reserver(7, commande(avecPack('C4'), place('C5')))
        .subscribe({ error: (e) => (erreur = e) });

      httpMock.expectOne((r) => r.url === `${url}/seances/7`).flush(seance);
      httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` }).flush({});

      expect(recrediter).toHaveBeenCalledWith(4, 1);
      httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` }).flush({});
      httpMock.expectNone({ method: 'POST', url: `${url}/reservations` });
      expect(erreur).toBeInstanceOf(PaiementRefuseError);
    });

    it('ne paie rien et libère les sièges si le pack n’a plus assez de places', () => {
      consommer.mockReturnValue(throwError(() => new Error('Pas assez de places dans le pack')));
      service
        .reserver(7, commande(avecPack('C4'), place('C5')))
        .subscribe({ error: () => undefined });

      httpMock.expectOne((r) => r.url === `${url}/seances/7`).flush(seance);
      httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` }).flush({});
      httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` }).flush({});

      expect(payer).not.toHaveBeenCalled();
      // Rien n'a été décompté : rien à rendre
      expect(recrediter).not.toHaveBeenCalled();
    });

    it('rend ses places au pack quand on annule la réservation', () => {
      service
        .annuler({
          id: 5,
          userId: 3,
          seanceId: 7,
          sieges: ['C4', 'C5', 'C6'],
          places: [avecPack('C4'), avecPack('C5'), place('C6')],
          createdAt: '',
        })
        .subscribe();

      httpMock.expectOne({ method: 'DELETE', url: `${url}/reservations/5` }).flush({});
      httpMock
        .expectOne((r) => r.url === `${url}/seances/7`)
        .flush({ ...seance, siegesPris: ['C4', 'C5', 'C6'] });
      httpMock.expectOne({ method: 'PATCH', url: `${url}/seances/7` }).flush({});

      expect(recrediter).toHaveBeenCalledWith(4, 2);
    });
  });
});
