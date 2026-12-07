import assert from 'node:assert/strict';
import test from 'node:test';

import {
  cardFormMissingLabel,
  formatCardNumber,
  formatCvv,
  formatExpiry,
  isCardFormReady,
} from './cardForm.js';

test('formatCardNumber groups digits and caps at 16', () => {
  assert.equal(formatCardNumber('4111111111111111'), '4111 1111 1111 1111');
  assert.equal(formatCardNumber('442167899876'), '4421 6789 9876');
  assert.equal(formatCardNumber('4111-1111-1111-1111999'), '4111 1111 1111 1111');
});

test('formatExpiry inserts slash after month', () => {
  assert.equal(formatExpiry('05'), '05');
  assert.equal(formatExpiry('0529'), '05/29');
  assert.equal(formatExpiry('05/29'), '05/29');
});

test('formatCvv keeps digits only up to 4', () => {
  assert.equal(formatCvv('12a3'), '123');
  assert.equal(formatCvv('12345'), '1234');
});

test('cardFormMissingLabel returns Enter card name first', () => {
  assert.equal(
    cardFormMissingLabel({
      cardholderName: 'a',
      cardNumber: '4111111111111111',
      expiry: '12/30',
      cvv: '123',
    }),
    'Enter card name',
  );
});

test('short 12-digit PAN stays incomplete with Enter card number', () => {
  assert.equal(
    cardFormMissingLabel({
      cardholderName: 'aliali',
      cardNumber: '442167899876',
      expiry: '05/29',
      cvv: '123456',
    }),
    'Enter card number',
  );
  assert.equal(
    isCardFormReady({
      cardholderName: 'aliali',
      cardNumber: '442167899876',
      expiry: '05/29',
      cvv: '123',
    }),
    false,
  );
});

test('invalid Luhn PAN asks for a valid card number', () => {
  assert.equal(
    cardFormMissingLabel({
      cardholderName: 'Ali Ali',
      cardNumber: '4111111111111112',
      expiry: '12/30',
      cvv: '123',
    }),
    'Enter a valid card number',
  );
});

test('valid Luhn card enables the form', () => {
  assert.equal(
    cardFormMissingLabel({
      cardholderName: 'Ali Ali',
      cardNumber: '4111 1111 1111 1111',
      expiry: '12/30',
      cvv: '123',
    }),
    null,
  );
  assert.equal(
    isCardFormReady({
      cardholderName: 'Ali Ali',
      cardNumber: '4242424242424242',
      expiry: '12/30',
      cvv: '123',
    }),
    true,
  );
});
