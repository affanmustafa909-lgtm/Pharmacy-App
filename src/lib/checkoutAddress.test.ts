import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  normalizeCheckoutAddressCoords,
  validateCheckoutCityMatchesPin,
} from './checkoutAddress';

describe('normalizeCheckoutAddressCoords', () => {
  it('maps latitude/longitude into lat/lng without inventing values', () => {
    const next = normalizeCheckoutAddressCoords({
      label: 'Home',
      recipientName: 'Ayesha',
      phone: '+923001234567',
      houseNo: '12',
      street: 'Main Blvd',
      area: 'Clifton',
      city: 'Karachi',
      latitude: 24.8138,
      longitude: 67.0224,
    });
    assert.ok(next);
    assert.equal(next!.lat, 24.8138);
    assert.equal(next!.lng, 67.0224);
    assert.equal(next!.latitude, 24.8138);
    assert.equal(next!.longitude, 67.0224);
    assert.equal(next!.street, 'Main Blvd');
    assert.equal(next!.city, 'Karachi');
  });

  it('preserves existing lat/lng aliases from saved addresses', () => {
    const next = normalizeCheckoutAddressCoords({
      id: 'addr-1',
      line: 'House 5, Sea View, Karachi',
      lat: 24.86,
      lng: 67.01,
      latitude: 24.86,
      longitude: 67.01,
    });
    assert.equal(next!.lat, 24.86);
    assert.equal(next!.lng, 67.01);
  });

  it('prefers lat/lng when both alias pairs differ (explicit checkout fields win)', () => {
    const next = normalizeCheckoutAddressCoords({
      lat: 24.9,
      lng: 67.1,
      latitude: 24.1,
      longitude: 67.2,
    });
    assert.equal(next!.lat, 24.9);
    assert.equal(next!.lng, 67.1);
  });

  it('leaves coordinates null when missing — never invents defaults', () => {
    const next = normalizeCheckoutAddressCoords({
      street: 'No pin street',
      city: 'Lahore',
    });
    assert.equal(next!.lat, null);
    assert.equal(next!.lng, null);
    assert.equal(next!.latitude, null);
    assert.equal(next!.longitude, null);
    assert.equal(next!.city, 'Lahore');
  });

  it('rejects out-of-range coordinates instead of fabricating', () => {
    const next = normalizeCheckoutAddressCoords({
      latitude: 120,
      longitude: 67,
    });
    assert.equal(next!.lat, null);
    assert.equal(next!.lng, null);
  });

  it('returns undefined for empty input', () => {
    assert.equal(normalizeCheckoutAddressCoords(undefined), undefined);
    assert.equal(normalizeCheckoutAddressCoords(null), undefined);
  });
});

describe('validateCheckoutCityMatchesPin', () => {
  it('flags Karachi text with Islamabad pin', () => {
    const result = validateCheckoutCityMatchesPin({
      city: 'Karachi',
      lat: 33.64,
      lng: 73.16,
    });
    assert.equal(result.ok, false);
  });
});
