import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { createArchive, createController, LIMIT } from '../src/state.js';
import { createTransport } from '../src/transport.js';
import { createAsideModels, routeKey, withAsideModel } from '../src/models.js';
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
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-api-remotes'));
  const { inject } = defs[0].factory(() => ({}));
  for (const service of ['remote', 'remote.session', 'sidebarRight', 'sidebarRightTabs']) assert.ok(inject.includes(service));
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

test('an explicit aside model is validated before dispatch and never included in the prompt', async () => {
  const peer = { id: 'browser', principal: { kind: 'owner' } };
  const choice = { provider: 'second', model: 'shared/id' };
  const calls = [];
  let advertised = [{ provider: choice.provider, id: choice.model }];
  const host = createExplainHandler({ connection: { admit: () => ({ peer }), browserPeer: peer },
    agentDefaultModel: { currentSelection: () => ({ provider: 'first', model: 'default' }) },
    llm: { listProviders: () => [{ id: 'second' }],
      listModels: async () => advertised,
      async *stream(request) {
        calls.push(request);
        yield { type: 'text-delta', index: 0, text: 'OK' };
        yield { type: 'finish', reason: { kind: 'stop' } };
      } } });
  const send = modelSelection => host(new Request('https://example.test/api/ask-aside.explain', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://example.test', host: 'example.test', 'sec-fetch-site': 'same-origin' },
    body: JSON.stringify({ selection: 'queue', question: 'why?', modelSelection }),
  }));
  assert.equal((await send(choice)).status, 200);
  assert.deepEqual(calls.map(o => [o.provider, o.model]), [[choice.provider, choice.model]]);
  assert.equal(Object.hasOwn(JSON.parse(calls[0].messages[0].content[0].text), 'modelSelection'), false);
  for (const invalid of [null, {}, { ...choice, model: ' ' }, { ...choice, reasoningEffort: 'high' }]) {
    assert.equal((await send(invalid)).status, 400);
  }
  for (const entries of [[], [{ provider: choice.provider, id: choice.model, inputModalities: ['image'] }],
    [{ provider: 'somewhere-else', id: choice.model }]]) {
    advertised = entries;
    assert.equal((await send(choice)).status, 409);
  }
  assert.equal(calls.length, 1);
});

test('sidebar choices reach exactly the selected model on a first ask and follow-up; stale routes keep the draft', async () => {
  const a = { provider: 'account', model: 'vendor/same' }, b = { provider: 'key', model: 'vendor/same' };
  const catalog = [a, b].map(r => ({ id: r.provider, name: r.provider, models: [{ id: r.model, name: 'Same' }] }));
  const models = createAsideModels(undefined, '/', async () => ({ ok: true, value: { groups: catalog, failures: [] } }));
  const peer = { id: 'browser', principal: { kind: 'owner' }, signal: new AbortController().signal };
  const calls = []; let defaultReads = 0, available = [a, b];
  const host = createExplainHandler({ connection: { admit: () => ({ peer }), browserPeer: peer }, webServer: { protocol: 'https:' },
    agentDefaultModel: { currentSelection() { defaultReads++; return { provider: 'default', model: 'host', reasoningEffort: 'high' }; } },
    llm: { listProviders: () => available.map(r => ({ id: r.provider, name: r.provider })),
      listModels: async provider => available.filter(r => r.provider === provider).map(r => ({ id: r.model, name: 'Same', provider })),
      async *stream(o) { calls.push(o); yield { type: 'text-delta', index: 0, text: 'OK' }; yield { type: 'finish', reason: { kind: 'stop' } }; } } });
  const transport = createTransport('https://example.test/', k => k, (url, init) => host(new Request(url, {
    ...init, headers: { ...init.headers, origin: url.origin, host: url.host, 'sec-fetch-site': 'same-origin' } })));
  const ctl = createController({ archive: createArchive(), explain: withAsideModel(transport, models, k => k), t: k => k });
  await models.refresh(); ctl.browseSession('s'); models.choose(routeKey(b)); assert.equal(calls.length, 0);
  const done = new Promise(resolve => { const off = ctl.subscribe(() => { const v = ctl.getSnapshot();
    if (v?.thread?.turns.length || v?.error) { off(); resolve(); }
  }); });
  ctl.open({ sessionId: 's', messageId: 'm', position: 'n@1:2', selection: 'term' }); await done;
  assert.equal(ctl.getSnapshot().error, ''); assert.deepEqual(calls.map(o => [o.provider, o.model]), [[b.provider, b.model]]);
  models.choose(routeKey(a)); assert.equal(calls.length, 1); await ctl.ask('Why?');
  assert.deepEqual(calls.map(o => [o.provider, o.model]), [[b.provider, b.model], [a.provider, a.model]]);
  assert.equal(defaultReads, 0); assert.equal(calls[1].reasoningEffort, undefined);
  const content = JSON.parse(calls[1].messages[0].content[0].text);
  assert.equal(content.modelSelection, undefined); assert.deepEqual(content.history, [{ question: 'defaultQuestion', answer: 'OK' }]);
  available = [b]; await ctl.ask('Try again');
  assert.equal(calls.length, 2); assert.equal(defaultReads, 0); assert.equal(ctl.getSnapshot().error, 'modelUnavailable');
  assert.equal(ctl.getSnapshot().draft, 'Try again'); models.choose(''); assert.equal(calls.length, 2);
  await ctl.ask(ctl.getSnapshot().draft); assert.deepEqual([calls[2].provider, calls[2].model, calls[2].reasoningEffort], ['default', 'host', 'high']);
  assert.equal(defaultReads, 1); ctl.dispose();
});

test('mounted Desktop route authenticates through declared services and calls the model once', async t => {
  const listener = new URL('http://127.0.0.1:40713');
  const peer = { id: 'desktop-browser-fixture', principal: { kind: 'owner' }, signal: new AbortController().signal };
  let requests = 0, calls = 0;
  const { apply, inject } = await import('../index.js');
  let route;
  const connection = {
    get authentication() {
      if (!inject.includes('connection.authentication')) throw new Error('missing connection.authentication injection');
      return { authenticate: () => ({ peer }) };
    },
    admit(request) { return this.authentication.authenticate(request); },
    browserPeer: { id: 'in-process' },
    fetch: { register(value) { route = value; return () => { route = undefined; }; } },
  };
  apply({ connection, effect(setup) { t.after(setup()); },
    webServer: { getOrigin: () => listener.origin },
    agentDefaultModel: { currentSelection: () => ({ provider: 'test', model: 'fake' }) },
    llm: { stream: async function* () {
      calls++; yield { type: 'text-delta', index: 0, text: 'desktop answer' }; yield { type: 'finish', reason: { kind: 'stop' } };
    } } });
  const explain = createTransport('dsh-app://app/', k => k, (url, init) => {
    requests++;
    assert.equal(url.href, 'dsh-app://app/api/ask-aside.explain');
    assert.equal(route.path, url.pathname);
    assert.equal(init.credentials, 'same-origin'); assert.equal(init.redirect, 'error');
    const headers = new Headers(init.headers);
    headers.delete('origin'); headers.delete('sec-fetch-site'); headers.set('host', listener.host);
    headers.set('cookie', 'dsh-desktop-session=fixture');
    return route.fetch(new Request('http://dsh.internal' + url.pathname, { ...init, headers }));
  });
  assert.equal(await explain({ selection: 'example', question: 'why?' }, new AbortController().signal), 'desktop answer');
  assert.deepEqual([requests, calls], [1, 1]);
});

test('Web login is bound to its own device, separate from in-process and API owners', async () => {
  const login = { id: 'login', principal: { kind: 'owner' }, signal: new AbortController().signal };
  const hub = { lookup: peer => peer === login ? { kind: 'browser' } : undefined };
  let peer = login, calls = 0;
  const host = createExplainHandler({
    connection: { admit: () => ({ peer }), browserPeer: { id: 'in-process' } },
    get: name => name === 'deviceHub' ? hub : undefined, webServer: { protocol: 'https:' },
    agentDefaultModel: { currentSelection: () => ({ provider: 'test', model: 'fake' }) },
    llm: { stream: async function* () {
      calls++; yield { type: 'text-delta', index: 0, text: 'web answer' }; yield { type: 'finish', reason: { kind: 'stop' } };
    } },
  });
  const post = origin => host(new Request('http://dsh.internal/api/ask-aside.explain', {
    method: 'POST', headers: { origin, host: 'test.invalid', 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' },
    body: JSON.stringify({ selection: 'example', question: 'why?' }),
  }));
  assert.equal((await post('https://test.invalid')).status, 200);
  assert.equal((await post('https://other.invalid')).status, 403);
  peer = { ...login, id: 'api' };
  assert.equal((await post('https://test.invalid')).status, 403);
  assert.equal(calls, 1);
});

test('Desktop forwarding still requires owner admission, desktop login, and the local listener', async () => {
  const peer = { id: 'desktop', principal: { kind: 'owner' }, signal: new AbortController().signal };
  let admission = { peer }, calls = 0;
  const host = createExplainHandler({
    connection: { admit: () => admission, browserPeer: { id: 'in-process' } },
    webServer: { getOrigin: () => 'http://127.0.0.1:40713' },
    agentDefaultModel: { currentSelection() { calls++; } },
  });
  const post = extra => host(new Request('http://dsh.internal/api/ask-aside.explain', {
    method: 'POST', headers: { host: '127.0.0.1:40713', 'content-type': 'application/json',
      'x-dsh-ask-aside-client': 'desktop', cookie: 'dsh-desktop-session=fixture', ...extra },
    body: JSON.stringify({ selection: 'example', question: 'why?' }),
  }));
  for (const headers of [{ cookie: '' }, { cookie: 'api=fixture' }, { cookie: 'dsh-desktop-session=fixture; api=fixture' },
    { 'x-dsh-ask-aside-client': '' }, { host: '127.0.0.1:40714' }, { 'sec-fetch-site': 'cross-site' }]) {
    assert.equal((await post(headers)).status, 403);
  }
  admission = { peer: { ...peer, principal: { kind: 'guest' } } };
  assert.equal((await post()).status, 403);
  admission = { rejection: 401 };
  assert.equal((await post()).status, 401);
  assert.equal(calls, 0);
});
