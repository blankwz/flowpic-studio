export type AppLocale = 'zh' | 'en' | 'bilingual';

const LOCALE_STORAGE_KEY = 'flowpic_locale';

export const LOCALE_OPTIONS: { key: AppLocale; short: string; label: string }[] = [
  { key: 'zh', short: '中', label: '简体中文' },
  { key: 'en', short: 'EN', label: 'English' },
  { key: 'bilingual', short: '双语', label: '中英双语 Bilingual' },
];

export function loadInitialLocale(): AppLocale {
  let loc: AppLocale = 'bilingual';
  try {
    const raw = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (raw === 'zh' || raw === 'en' || raw === 'bilingual') loc = raw;
  } catch {
    // ignore storage errors
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = loc === 'en' ? 'en' : 'zh-CN';
  }
  return loc;
}

export function saveLocale(locale: AppLocale): void {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // ignore storage errors
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN';
  }
}

export function pickText(locale: AppLocale, zh: string, en: string): string {
  if (locale === 'en') return en;
  return zh;
}

export function biText(locale: AppLocale, zh: string, en: string, sep = ' '): string {
  if (locale === 'zh') return zh;
  if (locale === 'en') return en;
  if (!zh) return en;
  if (!en || zh === en) return zh;
  return `${zh}${sep}${en}`;
}
