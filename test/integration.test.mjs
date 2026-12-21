import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { createArchive, createController, LIMIT } from '../src/state.js';
import { createTransport } from '../src/transport.js';
import { createExplainHandler, LIMITS } from '../host.js';

const at = path => new URL(`../${path}`, import.meta.url);
test('the checked-in browser module registers the same lazy factory as the published DSH manifest', async () => {
  for (const field of ['selection', 'paragraph', 'originQuestion', 'reference', 'question', 'answer', 'history']) {
    assert.equal(LIMIT[field], LIMITS[field], `client/host limit: ${field}`);
  }
  const manifest = JSON.parse(await fs.readFile(at('package.json'), 'utf8'));
  const defs = [];
  vm.runInNewContext(await fs.readFile(at(manifest.exports['./client']), 'utf8'), { window: { __ModuleLoader__: { load: d => defs.push(d) } } });
  assert.equal(defs.length, 1); assert.equal(defs[0].id, manifest.name); assert.equal(typeof defs[0].factory, 'function');
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar-right'));
  const { inject } = defs[0].factory(() => ({}));
  for (const service of ['sidebarRight', 'sidebarRightTabs']) assert.ok(inject.includes(service));
  const patch = await fs.readFile(at(manifest.dsh.bundle.patch), 'utf8'); assert.ok(patch.includes('name: ' + manifest.name));
  const languages = await Promise.all(['en', 'zh'].map(async l => JSON.parse(await fs.readFile(at(`locale/${l}.json`), 'utf8'))));
  assert.deepEqual(Object.keys(languages[0]).sort(), Object.keys(languages[1]).sort());
  for (const l of languages) assert.ok(l.meta.title && l.meta.description);
});

test('controller → transport → host → text model and back; aside-only history, no main-side action until quote', async () => {
  const peer = { id: 'test-browser', principal: { kind: 'owner' }, signal: new AbortController().signal };
  const inputs = [], draft = ['already typed'];
  const host = createExplainHandler({ connection: { admit: () => ({ peer }), browserPeer: peer }, webServer: { protocol: 'https:' },
    agentDefaultModel: { currentSelection: () => ({ provider: 'test', model: 'fake' }) },
    llm: { stream: async function* (options) {
      assert.equal(options.sessionId, undefined); assert.equal(options.tools, undefined);
      const data = JSON.parse(options.messages[0].content[0].text); inputs.push(data);
      yield { type: 'text-delta', index: 0, text: `answer ${inputs.length}` }; yield { type: 'finish', reason: { kind: 'stop' } };
    } } });
  const transport = createTransport('https://test.invalid/', k => k, (url, init) => {
    assert.equal(url.pathname, '/api/ask-aside.explain');
    return host(new Request(url, { ...init, headers: { ...init.headers, origin: url.origin, host: url.host, 'sec-fetch-site': 'same-origin' } }));
  });
  const ctl = createController({ archive: createArchive(), explain: transport, t: k => k, makeId: () => 'id' });
  const ready = new Promise(resolve => { const off = ctl.subscribe(() => {
    if (ctl.getSnapshot()?.thread?.turns.length) { off(); resolve(); }
  }); });
  ctl.open({ sessionId: 'main', messageId: 'm', selection: 'queue', paragraph: 'queued work', originQuestion: 'when?', position: 'n@0:5' }, s => draft.push(s));
  await ready; await ctl.ask('another question'); assert.equal(inputs.length, 2);
  assert.deepEqual(inputs[1].history, [{ question: 'defaultQuestion', answer: 'answer 1' }]);
  assert.deepEqual(draft, ['already typed']); await ctl.quote(1);
  assert.equal(draft.length, 2); assert.match(draft[1], /answer 2/); ctl.dispose();
});

test('Desktop protocol forwarding without browser origin headers reaches the model exactly once', async () => {
  const listener = new URL('http://127.0.0.1:40713');
  const peer = { id: 'desktop-browser-fixture', principal: { kind: 'owner' }, signal: new AbortController().signal };
  let requests = 0, calls = 0;
  const host = createExplainHandler({ connection: { admit: () => ({ peer }), browserPeer: peer },
    webServer: { getOrigin: () => listener.origin },
    agentDefaultModel: { currentSelection: () => ({ provider: 'test', model: 'fake' }) },
    llm: { stream: async function* () {
      calls++; yield { type: 'text-delta', index: 0, text: 'desktop answer' }; yield { type: 'finish', reason: { kind: 'stop' } };
    } } });
  const explain = createTransport('dsh-app://app/', k => k, (url, init) => {
    requests++;
    assert.equal(url.href, 'dsh-app://app/api/ask-aside.explain');
    assert.equal(init.mode, 'same-origin'); assert.equal(init.credentials, 'same-origin');
    const headers = new Headers(init.headers);
    headers.delete('origin'); headers.delete('sec-fetch-site'); headers.set('host', listener.host);
    return host(new Request('http://dsh.internal' + url.pathname, { ...init, headers }));
  });
  assert.equal(await explain({ selection: 'example', question: 'why?' }, new AbortController().signal), 'desktop answer');
  assert.deepEqual([requests, calls], [1, 1]);
});
