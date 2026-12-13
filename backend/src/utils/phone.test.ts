import assert from 'node:assert/strict';
import test from 'node:test';
import { nationalMobile, phoneKey, serviceNumber } from './phone.js';

test('keeps a 10-digit mobile and drops the country code', () => {
  assert.equal(nationalMobile('9876543210'), '9876543210');
  assert.equal(nationalMobile('+91 98765 43210'), '9876543210');
  assert.equal(nationalMobile('919876543210'), '9876543210');
  assert.equal(nationalMobile('09876543210'), '9876543210');
  assert.equal(phoneKey('+91-9876543210'), '9876543210');
});

test('rejects a mobile that is not 10 digits after the country code', () => {
  assert.equal(nationalMobile('987654321'), null);
  assert.equal(nationalMobile('98765432101'), null);
  assert.equal(nationalMobile('+1 202 555 0143'), null);
  assert.equal(phoneKey('12345'), null);
});

test('keeps short service numbers separate from mobiles', () => {
  assert.equal(serviceNumber('108'), '108');
  assert.equal(serviceNumber('112'), '112');
  assert.equal(nationalMobile('108'), null);
  assert.equal(serviceNumber('9876543210'), null);
});
