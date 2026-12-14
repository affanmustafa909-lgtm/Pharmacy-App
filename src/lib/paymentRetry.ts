export type PendingCardPayment = {
  fingerprint: string;
  idempotencyKey: string;
  paymentTransactionId: string;
  amount: number;
};

/** Stable fingerprint so retries with the same card + amount reuse the same simulate key. */
export function buildCardPaymentFingerprint(input: {
  amount: number;
  method: string;
  cardholderName: string;
  cardNumber: string;
  expiry: string;
}) {
  const pan = input.cardNumber.replace(/\D/g, '');
  const name = input.cardholderName.trim().toLowerCase();
  const expiry = input.expiry.trim();
  const amount = Math.round(Number(input.amount) * 100) / 100;
  return `${amount}|${input.method}|${pan}|${expiry}|${name}`;
}

export function shouldReusePendingCardPayment(
  pending: PendingCardPayment | null | undefined,
  fingerprint: string,
  amount: number,
): pending is PendingCardPayment {
  if (!pending) return false;
  const normalizedAmount = Math.round(Number(amount) * 100) / 100;
  return (
    pending.fingerprint === fingerprint &&
    Math.abs(pending.amount - normalizedAmount) < 0.01 &&
    Boolean(pending.idempotencyKey) &&
    Boolean(pending.paymentTransactionId)
  );
}

export function newCardPaymentIdempotencyKey() {
  return `mobilepay_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
