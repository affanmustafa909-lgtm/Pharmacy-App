/** Shared card-input helpers for checkout / payment UI. */

export function formatCardNumber(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
}

export function formatExpiry(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function formatCvv(value: string) {
  return value.replace(/\D/g, '').slice(0, 4);
}

export function luhnOk(pan: string) {
  const digits = pan.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (Number.isNaN(n)) return false;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function cardFormMissingLabel(input: {
  cardholderName: string;
  cardNumber: string;
  expiry: string;
  cvv: string;
}): string | null {
  const pan = input.cardNumber.replace(/\D/g, '');
  const cvv = input.cvv.replace(/\D/g, '');
  if (input.cardholderName.trim().length < 2) return 'Enter card name';
  if (pan.length < 13 || pan.length > 19) return 'Enter card number';
  if (!luhnOk(pan)) return 'Enter a valid card number';
  if (!/^\d{2}\/\d{2}$/.test(input.expiry.trim())) return 'Enter expiry';
  if (cvv.length < 3) return 'Enter CVV';
  return null;
}

export function isCardFormReady(input: {
  cardholderName: string;
  cardNumber: string;
  expiry: string;
  cvv: string;
}) {
  return cardFormMissingLabel(input) === null;
}
