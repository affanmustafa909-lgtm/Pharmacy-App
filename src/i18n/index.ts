import AsyncStorage from '@react-native-async-storage/async-storage';
import { I18nManager } from 'react-native';

import { en, type TranslationTree } from './en';
import { ur } from './ur';

export type AppLanguage = 'en' | 'ur';

const LANG_KEY = 'hera.customer.language';
const dictionaries: Record<AppLanguage, TranslationTree> = { en, ur };

let current: AppLanguage = 'en';
const listeners = new Set<() => void>();

function getByPath(tree: TranslationTree, path: string): string | undefined {
  const parts = path.split('.');
  let node: unknown = tree;
  for (const part of parts) {
    if (!node || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : undefined;
}

export function getLanguage(): AppLanguage {
  return current;
}

export function isRtl(): boolean {
  return current === 'ur';
}

export function t(path: string, fallback?: string): string {
  return getByPath(dictionaries[current], path) || getByPath(en, path) || fallback || path;
}

export function subscribeLanguage(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify() {
  listeners.forEach((listener) => listener());
}

export async function hydrateLanguage() {
  try {
    const stored = (await AsyncStorage.getItem(LANG_KEY)) as AppLanguage | null;
    if (stored === 'en' || stored === 'ur') {
      current = stored;
      applyRtl(current === 'ur');
      notify();
    }
  } catch {
    // keep default
  }
  return current;
}

function applyRtl(rtl: boolean) {
  if (I18nManager.isRTL !== rtl) {
    I18nManager.allowRTL(rtl);
    I18nManager.forceRTL(rtl);
  }
}

/**
 * Persist language. RTL flip may require an app restart on some Android builds;
 * we still apply forceRTL immediately for layout direction where supported.
 */
export async function setLanguage(lang: AppLanguage) {
  current = lang;
  await AsyncStorage.setItem(LANG_KEY, lang);
  applyRtl(lang === 'ur');
  notify();
  return lang;
}

export async function clearLanguagePreference() {
  await AsyncStorage.removeItem(LANG_KEY);
  current = 'en';
  applyRtl(false);
  notify();
}
