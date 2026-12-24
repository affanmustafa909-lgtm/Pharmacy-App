/** Backend registerSchema requires min 8 — keep client aligned. */
export const CUSTOMER_PASSWORD_MIN_LENGTH = 8;

export function validateCustomerPassword(password: string): string {
  if (!password) return 'Password is required';
  if (password.length < CUSTOMER_PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${CUSTOMER_PASSWORD_MIN_LENGTH} characters`;
  }
  return '';
}
