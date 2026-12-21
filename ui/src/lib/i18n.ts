import type { CatalogMap, LangCode, ModeEntry } from './types';

export const LANGUAGES: Record<LangCode, string> = {
  tr: 'Türkçe',
  en: 'English',
  zh: '简体中文',
  es: 'Español',
  hi: 'हिन्दी',
  pt: 'Português',
  bn: 'বাংলা',
  ru: 'Русский',
  ja: '日本語',
  vi: 'Tiếng Việt'
};

export function getCatalogs(): CatalogMap {
  const c = window.__VEYRA_CATALOGS__;
  if (c && typeof c === 'object') return c;
  return {};
}

export function translate(lang: string, key: string): string {
  const cats = getCatalogs();
  return cats[lang]?.[key] ?? key;
}

export function formatNum(lang: string, value: number, maximumFractionDigits = 1): string {
  try {
    return Number(value).toLocaleString(lang, { maximumFractionDigits });
  } catch {
    return String(value);
  }
}

export function formatPct(lang: string, value: number): string {
  try {
    return new Intl.NumberFormat(lang, { style: 'percent' }).format(value / 100);
  } catch {
    return `${Math.round(value)}%`;
  }
}

export function localizeMode(m: ModeEntry, lang: string): ModeEntry {
  if (lang === 'tr') return m;
  const t = (k: string) => translate(lang, k);
  if (m.group === 'benim') return { ...m, desc: t('Özel ses profili') };
  const name = m.id === 'trrap' ? `${t('Türkçe Rap')} · 808` : t(m.name);
  const avg = (a: number, b: number) => {
    const slice = m.bands.slice(a, b);
    const val = Math.round((slice.reduce((acc, cur) => acc + cur, 0) / slice.length) * 10) / 10;
    return `${val > 0 ? '+' : ''}${formatNum(lang, val)} dB`;
  };
  return {
    ...m,
    name,
    desc: `${t('Bas tonları')} ${avg(0, 3)} · ${t('Orta tonlar')} ${avg(3, 7)} · ${t('Tizler')} ${avg(7, 10)}`
  };
}

export const GROUP_ORDER = ['g25', 'izle', 'muzik', 'oyun', 'genel', 'benim'] as const;

export function groupTitle(group: string, lang: string): string {
  const t = (k: string) => translate(lang, k);
  const map: Record<string, string> = {
    g25: t('G25F2A · Hoparlör'),
    genel: t('Genel'),
    izle: t('Film ve dizi'),
    oyun: t('Oyun ve konuşma'),
    muzik: t('Müzik'),
    benim: t('Kendi profillerim')
  };
  return map[group] || t('Diğer');
}
