export function formatMoney(value: number) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Rs 0';
  return `Rs ${amount.toLocaleString('en-PK', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}
