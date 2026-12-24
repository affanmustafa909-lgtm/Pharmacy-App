import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type CurrencyCode = 'PKR' | 'USD';

export type CurrencyConfig = {
  code: CurrencyCode;
  symbol: string;
  name: string;
  locale: string;
  fractionDigits: number;
  convertsAmounts: false;
  updatedAt: string | null;
};

export type AppCurrency = 'Rs' | '$';

const STORAGE_KEY = 'hera.currency.config.v1';

const CATALOG: Record<CurrencyCode, Omit<CurrencyConfig, 'updatedAt'>> = {
  PKR: {
    code: 'PKR',
    symbol: 'Rs.',
    name: 'Pakistani Rupee',
    locale: 'en-PK',
    fractionDigits: 2,
    convertsAmounts: false,
  },
  USD: {
    code: 'USD',
    symbol: '$',
    name: 'US Dollar',
    locale: 'en-US',
    fractionDigits: 2,
    convertsAmounts: false,
  },
};

let current: CurrencyConfig = { ...CATALOG.PKR, updatedAt: null };
const listeners = new Set<() => void>();

export function normalizeCurrencyCode(raw: unknown): CurrencyCode {
  const value = String(raw ?? '')
    .trim()
    .replace(/\.$/, '')
    .toUpperCase();
  if (value === 'USD' || value === '$' || value === 'DOLLAR' || value === 'DOLLARS') return 'USD';
  return 'PKR';
}

export function normalizeCurrency(raw: unknown): AppCurrency {
  return normalizeCurrencyCode(raw) === 'USD' ? '$' : 'Rs';
}

export function buildCurrencyConfig(raw: unknown = 'PKR', updatedAt: string | null = null): CurrencyConfig {
  const code = normalizeCurrencyCode(raw);
  return { ...CATALOG[code], updatedAt };
}

function notify() {
  listeners.forEach((listener) => listener());
}

export function setAppCurrency(raw: unknown, options?: { fromServer?: boolean }) {
  const next =
    typeof raw === 'object' && raw && 'code' in (raw as object)
      ? buildCurrencyConfig((raw as CurrencyConfig).code, (raw as CurrencyConfig).updatedAt ?? null)
      : buildCurrencyConfig(raw);
  if (options?.fromServer) serverCurrencyApplied = true;
  const changed = next.code !== current.code || next.symbol !== current.symbol;
  current = next;
  void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => undefined);
  if (changed) notify();
}

export function getCurrencyConfig(): CurrencyConfig {
  return current;
}

export function getAppCurrency(): AppCurrency {
  return normalizeCurrency(current.code);
}

export function currencySymbol(codeOrLegacy: unknown = current.code) {
  return buildCurrencyConfig(codeOrLegacy).symbol;
}

export function subscribeCurrency(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useCurrencyConfig(): CurrencyConfig {
  return useSyncExternalStore(subscribeCurrency, getCurrencyConfig, getCurrencyConfig);
}

let serverCurrencyApplied = false;

/** Mark that a live `/system/currency` response has been applied. */
export function markServerCurrencyApplied() {
  serverCurrencyApplied = true;
}

export async function hydrateCurrencyFromCache() {
  // Never overwrite a fresher server value with stale disk cache.
  if (serverCurrencyApplied) return;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as CurrencyConfig;
    if (parsed?.code && !serverCurrencyApplied) setAppCurrency(parsed);
  } catch {
    // ignore corrupt cache
  }
}

export function formatAppMoney(amount: number, codeOrLegacy: unknown = current.code) {
  const config = buildCurrencyConfig(codeOrLegacy);
  const value = Number(amount);
  if (!Number.isFinite(value)) {
    return config.code === 'USD' ? '$0.00' : `${config.symbol} 0`;
  }
  if (config.code === 'USD') {
    return `$${value.toFixed(config.fractionDigits)}`;
  }
  return `${config.symbol} ${value.toLocaleString(config.locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: config.fractionDigits,
  })}`;
}
