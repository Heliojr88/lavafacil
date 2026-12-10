export const APP_ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  PRIVACY: '/privacidade',
  PRIVACY_ALIAS: '/politica-de-privacidade',
  TERMS: '/termos',
  TERMS_ALIAS: '/termos-de-uso',
} as const;

export type AppRouteView = 'home' | 'login' | 'privacy' | 'terms' | 'not_found';

export function normalizePathname(pathname: string): string {
  const raw = (pathname || '/').trim();
  if (!raw || raw === '/') return '/';
  const withoutTrailing = raw.replace(/\/+$/, '');
  return withoutTrailing.toLowerCase() || '/';
}

export function resolveAppRoute(pathname: string): AppRouteView {
  const normalized = normalizePathname(pathname);
  if (normalized === '/' || normalized === '/index.html') return 'home';
  if (normalized === APP_ROUTES.LOGIN) return 'login';
  if (
    normalized === APP_ROUTES.PRIVACY ||
    normalized === APP_ROUTES.PRIVACY_ALIAS
  ) {
    return 'privacy';
  }
  if (
    normalized === APP_ROUTES.TERMS ||
    normalized === APP_ROUTES.TERMS_ALIAS
  ) {
    return 'terms';
  }
  return 'not_found';
}
