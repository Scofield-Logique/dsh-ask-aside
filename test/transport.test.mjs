import test from 'node:test';
import assert from 'node:assert/strict';
import { createTransport } from '../src/transport.js';

test('uses only the relative same-origin owner route with no redirects or ambient third-party calls', async () => {
  const body = { selection: 'example' }, signal = new AbortController().signal;
  const explain = createTransport('https://test.invalid/dsh/', k => k, async (url, init) => {
    assert.equal(url.href, 'https://test.invalid/dsh/api/ask-aside.explain');
    assert.deepEqual([init.method, init.signal, init.mode, init.credentials, init.cache, init.redirect], ['POST', signal, 'same-origin', 'same-origin', 'no-store', 'error']);
    assert.equal(new Headers(init.headers).has('X-DSH-Ask-Aside-Client'), false);
    assert.deepEqual(JSON.parse(init.body), body); return Response.json({ answer: 'text only' });
  });
  assert.equal(await explain(body, signal), 'text only');
});

test('only the exact Desktop app gets the forwarding marker; native fetch keeps its receiver', async t => {
  let marker;
  t.mock.method(globalThis, 'fetch', function (_url, init) {
    assert.equal(this, globalThis);
    marker = new Headers(init.headers).get('x-dsh-ask-aside-client');
    return Response.json({ answer: 'ok' });
  });
  for (const [base, expected] of [['dsh-app://app/', 'desktop'], ['https://app/', null],
    ['dsh-app://app.example/', null], ['dsh-app://app:8080/', null]]) {
    await createTransport(base, k => k)({}, new AbortController().signal);
    assert.equal(marker, expected);
  }
});

test('HTTP, malformed, and provider errors use safe actionable UI strings', async () => {
  for (const [response, expected] of [[new Response('<html>private detail</html>', {status:403}), 'unauthorized'],
    [new Response('provider error', {status:503}), 'modelError'], [new Response(null, {status:429}), 'busyError'],
    [new Response(null, {status:504}), 'timeout'], [new Response(null, {status:422}), 'sensitive'], [Response.json({}), 'noAnswer'],
    [new Response('invalid json'), 'noAnswer']]) {
    const run = createTransport('https://test.invalid/', k => k, async () => response);
    await assert.rejects(run({}, new AbortController().signal), { message: expected });
  }
});
