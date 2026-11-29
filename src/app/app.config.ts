import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import {
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withViewTransitions,
} from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth-interceptor';
import { tmdbInterceptor } from './core/interceptors/tmdb-interceptor';

// Dates affichées en français (« mercredi 2 décembre »)
registerLocaleData(localeFr);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      // Les paramètres d'URL (:id, ?q=) arrivent directement dans les input() des pages
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
      // Fondu enchaîné entre deux pages (API View Transitions du navigateur)
      withViewTransitions(),
    ),
    provideHttpClient(withInterceptors([tmdbInterceptor, authInterceptor])),
    { provide: LOCALE_ID, useValue: 'fr' },
  ],
};
