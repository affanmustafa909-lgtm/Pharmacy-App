import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CUSTOMER_PASSWORD_MIN_LENGTH,
  validateCustomerPassword,
} from './passwordValidation';

describe('validateCustomerPassword', () => {
  it('requires a password', () => {
    assert.equal(validateCustomerPassword(''), 'Password is required');
  });

  it('rejects passwords shorter than backend minimum', () => {
    assert.equal(CUSTOMER_PASSWORD_MIN_LENGTH, 8);
    assert.equal(
      validateCustomerPassword('abcdef'),
      'Password must be at least 8 characters',
    );
    assert.equal(
      validateCustomerPassword('abcdefg'),
      'Password must be at least 8 characters',
    );
  });

  it('accepts passwords meeting the backend minimum', () => {
    assert.equal(validateCustomerPassword('abcdefgh'), '');
    assert.equal(validateCustomerPassword('secure-pass-1'), '');
  });
});
