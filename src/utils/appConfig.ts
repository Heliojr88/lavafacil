/**
 * Habilita atalhos de preenchimento rápido e provisionamento automático de contas demo
 * apenas quando VITE_ENABLE_DEMO_QUICK_LOGIN="true" estiver definido explicitamente.
 * Em produção e por padrão, permanece desabilitado.
 */
export const IS_DEMO_MODE_ENABLED =
  String(import.meta.env?.VITE_ENABLE_DEMO_QUICK_LOGIN || '')
    .trim()
    .toLowerCase() === 'true';
