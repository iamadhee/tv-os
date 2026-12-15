import { randomInt, randomUUID, timingSafeEqual } from 'node:crypto';

// One visible TV dialog, one short-lived invitation. All phones share its attempt limit.
export function createPairing(now = Date.now) {
  let invitation;
  function state() {
    if (invitation?.state === 'waiting' && now() >= invitation.deadline) finish('expired');
    return invitation?.state ?? 'closed';
  }
  function finish(result) {
    invitation = { id: invitation.id, state: result };
  }
  return {
    start() {
      const id = randomUUID();
      const code = String(randomInt(1_000_000)).padStart(6, '0');
      invitation = { id, code, deadline: now() + 300_000, attempts: 5, state: 'waiting' };
      return { id, code };
    },
    check(id) {
      return invitation && invitation.id === id ? state() : 'closed';
    },
    close(id) {
      if (invitation?.id === id) invitation = undefined;
    },
    redeem(code) {
      if (state() !== 'waiting') return 'closed';
      if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return 'invalid';
      if (timingSafeEqual(Buffer.from(code), Buffer.from(invitation.code))) {
        finish('paired');
        return 'paired';
      }
      if (--invitation.attempts === 0) {
        finish('locked');
        return 'locked';
      }
      return 'invalid';
    },
  };
}
