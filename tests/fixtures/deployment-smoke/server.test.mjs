import assert from 'node:assert/strict';
import { test } from 'node:test';
import { application, marker } from './server.mjs';
test('website and real backend share one runtime', async t => {
  const server = application();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const website = await fetch(base);
  assert.equal(website.status, 200);
  assert.match(await website.text(), /Your application is live/);
  assert.deepEqual(await (await fetch(`${base}/api/health`)).json(), { status: 'ok', marker });
  for (const checks of [1, 2]) assert.deepEqual(await (await fetch(`${base}/api/check`, { method: 'POST' })).json(), { checks, marker });
  assert.equal((await fetch(`${base}/absent`)).status, 404);
});
