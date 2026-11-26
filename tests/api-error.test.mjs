import test from 'node:test';
import assert from 'node:assert/strict';
import { readApiResponse } from '../lib/client-api-error.mjs';
import { networkError } from '../lib/client-api-error.mjs';
import { adminApiResponse, parseAdminInput } from '../lib/admin-api-error.mjs';

test('non-JSON server failures become Japanese without parser internals', async () => {
  const response = new Response('<html>Internal Server Error</html>', { status: 500, headers: { 'Content-Type': 'text/html' } });
  await assert.rejects(readApiResponse(response, '読み込み'), /読み込み中にサーバーで問題が発生しました/);
});

test('Japanese API errors remain visible', async () => {
  const response = Response.json({ error: '職員権限がありません' }, { status: 403 });
  await assert.rejects(readApiResponse(response, '読み込み'), /職員権限がありません/);
});

test('timeout text is Japanese and tells the user to verify the outcome', () => {
  assert.match(networkError(new DOMException('timed out', 'TimeoutError'), '保存'), /結果を確認/);
});

test('malformed admin JSON uses 400 and backend errors remain private', async () => {
  const invalid = await parseAdminInput(new Request('https://example.test', { method: 'PATCH', body: '{' }));
  assert.equal(invalid.status, 400);
  const failed = await adminApiResponse(async () => { throw new Error('SQLITE_ERROR private table'); });
  assert.equal(failed.status, 500);
  assert.deepEqual(await failed.json(), { error: '管理情報を処理できませんでした。時間をおいて再試行してください' });
});
