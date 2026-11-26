import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizePacking } from '../lib/access-policy.mjs';

test('ChatGPT sign-in grants shared read access without a staff record', () => {
  assert.equal(authorizePacking(null, null, 'viewer').status, 401);
  assert.deepEqual(authorizePacking({ sub: 'person', email: 'p@example.com' }, null, 'viewer'), { status: 200, role: 'viewer' });
});

test('writes still require active staff roles', () => {
  const identity = { sub: 'person', email: 'p@example.com' };
  assert.equal(authorizePacking(identity, null, 'editor').status, 403);
  assert.equal(authorizePacking(identity, { role: 'editor', active: 0 }, 'editor').status, 403);
  assert.equal(authorizePacking(identity, { role: 'editor', active: 1 }, 'editor').status, 200);
  assert.equal(authorizePacking(identity, { role: 'editor', active: 1 }, 'admin').status, 403);
  assert.equal(authorizePacking(identity, { role: 'admin', active: 1 }, 'admin').status, 200);
});
