export function formatMoney(value: number) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Rs. 0.00';
  return `Rs. ${amount.toFixed(2)}`;
}
