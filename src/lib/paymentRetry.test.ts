import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildCardPaymentFingerprint,
  shouldReusePendingCardPayment,
  type PendingCardPayment,
} from './paymentRetry.js'

test('card payment fingerprint is stable for the same inputs', () => {
  const a = buildCardPaymentFingerprint({
    amount: 12.5,
    method: 'debit_card',
    cardholderName: 'Test Customer',
    cardNumber: '4111 1111 1111 1111',
    expiry: '12/30',
  })
  const b = buildCardPaymentFingerprint({
    amount: 12.5,
    method: 'debit_card',
    cardholderName: ' test customer ',
    cardNumber: '4111111111111111',
    expiry: '12/30',
  })
  assert.equal(a, b)
})

test('pending card payment is reused only for matching fingerprint and amount', () => {
  const fingerprint = buildCardPaymentFingerprint({
    amount: 20,
    method: 'credit_card',
    cardholderName: 'A',
    cardNumber: '4111111111111111',
    expiry: '12/30',
  })
  const pending: PendingCardPayment = {
    fingerprint,
    idempotencyKey: 'mobilepay_1',
    paymentTransactionId: 'pay_1',
    amount: 20,
  }
  assert.equal(shouldReusePendingCardPayment(pending, fingerprint, 20), true)
  assert.equal(shouldReusePendingCardPayment(pending, fingerprint, 21), false)
  assert.equal(shouldReusePendingCardPayment(null, fingerprint, 20), false)
  assert.equal(
    shouldReusePendingCardPayment(pending, fingerprint + '|x', 20),
    false,
  )
})
