import test from 'node:test';
import assert from 'node:assert/strict';
import { createPairing } from '../pairing.mjs';

test('Pairing codes expire after five minutes and work once', () => {
  let time = 0;
  const pairing = createPairing(() => time);
  const first = pairing.start();
  assert.match(first.code, /^\d{6}$/);
  assert.equal(pairing.redeem([first.code]), 'invalid');
  time += 300_000;
  assert.equal(pairing.redeem(first.code), 'closed');
  assert.equal(pairing.check(first.id), 'expired');
  const next = pairing.start();
  pairing.close(first.id);
  assert.equal(pairing.check(first.id), 'closed');
  assert.equal(pairing.check(next.id), 'waiting');
  assert.equal(pairing.redeem(next.code), 'paired');
  assert.equal(pairing.check(next.id), 'paired');
  assert.equal(pairing.redeem(next.code), 'closed');
});

test('Five wrong guesses lock the invitation until someone requests a new code on TV', () => {
  const pairing = createPairing();
  const { id, code } = pairing.start();
  const wrong = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 4; i++) assert.equal(pairing.redeem(wrong), 'invalid');
  assert.equal(pairing.redeem(wrong), 'locked');
  assert.equal(pairing.check(id), 'locked');
  assert.equal(pairing.redeem(code), 'closed');
  const next = pairing.start();
  pairing.close(next.id);
  assert.equal(pairing.redeem(next.code), 'closed');
});
