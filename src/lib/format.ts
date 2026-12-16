import { formatAppMoney, useCurrencyConfig } from './currency';

export function formatMoney(value: number) {
  return formatAppMoney(value);
}

/** Subscribe in screens that must re-render immediately when admin changes currency. */
export function useMoneyFormatter() {
  useCurrencyConfig();
  return formatMoney;
}
