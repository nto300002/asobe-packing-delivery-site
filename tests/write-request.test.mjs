import test from 'node:test';
import assert from 'node:assert/strict';
import { rejectWriteRequest } from '../lib/write-request.mjs';

const url = 'https://asobe-packing-delivery.samonkntd.workers.dev/api/action';

test('only same-origin JSON writes pass', () => {
  const good = new Request(url, { method: 'POST', headers: { Origin: new URL(url).origin, 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(rejectWriteRequest(good), null);
  for (const origin of ['https://attacker.example', 'null', undefined]) {
    const headers = { 'Content-Type': 'application/json' };
    if (origin !== undefined) headers.Origin = origin;
    assert.equal(rejectWriteRequest(new Request(url, { method: 'POST', headers, body: '{}' })).status, 403);
  }
  assert.equal(rejectWriteRequest(new Request(url, { method: 'POST', headers: { Origin: new URL(url).origin, 'Content-Type': 'text/plain' }, body: '{}' })).status, 415);
});
