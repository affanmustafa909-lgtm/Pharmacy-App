import assert from 'node:assert/strict'
import test from 'node:test'
import {
  addressesAfterFailedLoad,
  filterRealAddresses,
  formatLocationAge,
  hasPharmacyMapCoords,
  isCodPaymentLabel,
  isPlaceholderAddressId,
  isSimulatedCardPayment,
  orderSuccessSubtitle,
  paymentMethodCaption,
  showNotificationDot,
} from './customerCleanup.js'

test('failed signed-in address load yields empty list', () => {
  assert.deepEqual(addressesAfterFailedLoad(), [])
})

test('placeholder address ids are rejected', () => {
  assert.equal(isPlaceholderAddressId('a1'), true)
  assert.equal(isPlaceholderAddressId('a2'), true)
  assert.equal(isPlaceholderAddressId('fallback-home'), true)
  assert.equal(isPlaceholderAddressId('cmrealaddress'), false)
  assert.deepEqual(
    filterRealAddresses([{ id: 'a1' }, { id: 'real-1' }, { id: 'a2' }]).map((item) => item.id),
    ['real-1'],
  )
})

test('pharmacy map coords require finite lat/lng', () => {
  assert.equal(hasPharmacyMapCoords({ latitude: 33.68, longitude: 73.04 }), true)
  assert.equal(hasPharmacyMapCoords({ latitude: null, longitude: 73.04 }), false)
  assert.equal(hasPharmacyMapCoords({ latitude: 33.68, longitude: undefined }), false)
})

test('order success never invents demo order details', () => {
  assert.equal(orderSuccessSubtitle(null), null)
  const text = orderSuccessSubtitle({
    id: 'RX-10499',
    total: 35.5,
    paymentLabel: 'Cash on Delivery',
    paymentStatus: 'unpaid',
  })
  assert.ok(text)
  assert.match(text!, /RX-10499/)
  assert.match(text!, /35\.50/)
  assert.doesNotMatch(text!, /HR-20814/)
  assert.doesNotMatch(text!, /80\.08/)
  assert.match(text!, /Pay the rider in cash/i)
})

test('payment captions distinguish COD and card payments', () => {
  assert.match(paymentMethodCaption('Cash on Delivery'), /Pay the rider in cash/i)
  assert.match(paymentMethodCaption('Debit Card'), /Pay securely/i)
  assert.match(paymentMethodCaption('Credit Card', { paid: true, transactionId: 'TXN-1' }), /TXN-1/)
  assert.doesNotMatch(paymentMethodCaption('Debit Card'), /TEST MODE/i)
  assert.equal(isCodPaymentLabel('Cash on Delivery'), true)
  assert.equal(isSimulatedCardPayment({ type: 'debit_card', label: 'Debit Card' }), true)
})

test('notification badge reflects unread count', () => {
  assert.equal(showNotificationDot(0), false)
  assert.equal(showNotificationDot(2), true)
})

test('formatLocationAge only formats valid ageMs', () => {
  assert.equal(formatLocationAge(null), null)
  assert.equal(formatLocationAge(45000), '45s ago')
  assert.equal(formatLocationAge(180000), '3m ago')
})
