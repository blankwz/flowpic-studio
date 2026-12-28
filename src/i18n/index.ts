import { useFlowStore } from '../store/useFlowStore';
import { biText, pickText } from './core';

export { LOCALE_OPTIONS, biText, loadInitialLocale, pickText, saveLocale, type AppLocale } from './core';

export function useI18n() {
  const locale = useFlowStore((s) => s.locale);
  const setLocale = useFlowStore((s) => s.setLocale);
  const cycleLocale = useFlowStore((s) => s.cycleLocale);

  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const bi = (zh: string, en: string, sep = ' ') => biText(locale, zh, en, sep);

  return { locale, setLocale, cycleLocale, t, bi };
}
