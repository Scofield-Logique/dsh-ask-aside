import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogNotice, createAsideModels, readModelCatalog, routeKey, withAsideModel } from '../src/models.js';

const a = { provider: 'account', model: 'vendor/family/v2' };
const b = { provider: 'key', model: a.model };
const catalog = (pairs = [a, b]) => ({ ok: true, value: { default: { ...a, reasoningEffort: 'high' },
  groups: pairs.map(r => ({ id: r.provider, name: r.provider + ' name', models: [{ id: r.model, name: 'Same model name', description: 'not needed' }] })), failures: [] } });
const t = k => k;
function storage() {
  const data = new Map();
  return { data, getItem: k => data.get(k), setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
}

test('the native catalog is lazy, groups identical model IDs by exact provider, and stores only the local pair', async () => {
  const disk = storage(), response = catalog(); let reads = 0;
  response.value.failures.push({ id: 'gone', name: 'gone', message: 'private error' });
  const load = () => { reads++; return response; };
  const models = createAsideModels(disk, '/app/', load);
  assert.equal(reads, 0); assert.equal(models.getSnapshot().selection, null);
  const pending = models.refresh(); assert.equal(models.refresh(), pending); await pending;
  assert.equal(reads, 1); assert.equal(models.getSnapshot().groups.length, 2);
  assert.deepEqual(models.getSnapshot().failedProviders, ['gone']); assert.doesNotMatch(JSON.stringify(models.getSnapshot()), /private error|not needed|reasoningEffort/);
  models.choose(routeKey(b)); assert.deepEqual(models.getSnapshot().selection, b);
  models.choose(routeKey({ ...b, model: 'invented' })); assert.deepEqual(models.getSnapshot().selection, b);
  assert.deepEqual([...disk.data.values()], [JSON.stringify(b)]);
  const reopened = createAsideModels(disk, '/app/', load); assert.deepEqual(reopened.getSnapshot().selection, b);
  assert.equal(createAsideModels(disk, '/other/', load).getSnapshot().selection, null);
  reopened.choose(''); assert.equal(disk.data.size, 0);
});

test('selection changes do not send; each send snapshots its pair or omits the field for the live Host default', async () => {
  const models = createAsideModels(storage(), '/', () => catalog()), calls = [], signal = new AbortController().signal;
  const explain = withAsideModel((payload, s) => { calls.push({ payload, signal: s }); return 'ok'; }, models, t);
  await models.refresh(); models.choose(routeKey(b)); assert.equal(calls.length, 0);
  const p = { question: 'q', history: [] }; explain(p, signal); models.choose(routeKey(a));
  assert.equal(calls.length, 1); assert.deepEqual(calls[0], { payload: { ...p, modelSelection: b }, signal });
  explain(p, signal); assert.deepEqual(calls[1].payload.modelSelection, a);
  models.choose(''); explain(p, signal); assert.equal(calls[2].payload, p); assert.equal(Object.hasOwn(p, 'modelSelection'), false);
});

test('catalog loss never converts a saved explicit route to default; refreshing or recovering does not send', async () => {
  const disk = storage(); let result = catalog(), sent = 0;
  const models = createAsideModels(disk, '/', () => result);
  const explain = withAsideModel(p => { sent++; return p.modelSelection; }, models, t);
  await models.refresh(); models.choose(routeKey(b)); result = catalog([a]); await models.refresh();
  assert.throws(() => explain({}), { message: 'modelUnavailable' }); assert.equal(sent, 0);
  result = { ok: false, error: { code: 'private' } }; await models.refresh();
  assert.equal(models.getSnapshot().status, 'error'); assert.deepEqual(models.getSnapshot().selection, b);
  result = catalog(); await models.refresh(); assert.equal(sent, 0); assert.deepEqual(explain({}), b);
  result = catalog([]); await models.refresh(); models.choose(''); assert.equal(explain({}), undefined);
});

test('distinguish empty, partial and all-provider failures without surfacing adapter error text', async () => {
  let result = catalog([]);
  const models = createAsideModels(storage(), '/', () => result);
  await models.refresh(); assert.equal(catalogNotice(models.getSnapshot()), 'modelsEmpty');
  result.value.failures = [{ id: 'a', message: 'private' }];
  await models.refresh(); assert.equal(catalogNotice(models.getSnapshot()), 'modelsAllFailed');
  result.value.groups = catalog([b]).value.groups;
  await models.refresh(); assert.equal(catalogNotice(models.getSnapshot()), 'modelsPartial');
  models.choose(routeKey(b)); result = catalog([a]); await models.refresh();
  assert.equal(catalogNotice(models.getSnapshot()), 'modelUnavailable');
});

test('bad stored values and unavailable storage or catalog do not break the default or a page-only choice', async () => {
  const disk = { getItem: () => '{broken', setItem() { throw Error('quota'); } };
  let reject = true;
  const models = createAsideModels(disk, '/', () => { if (reject) throw Error('adapter private info'); return catalog(); });
  await models.refresh(); assert.equal(models.getSnapshot().status, 'error'); assert.equal(models.getSnapshot().selection, null);
  assert.doesNotMatch(JSON.stringify(models.getSnapshot()), /adapter private info/);
  reject = false; await models.refresh(); models.choose(routeKey(a));
  assert.deepEqual(models.getSnapshot().selection, a); assert.equal(models.getSnapshot().memoryOnly, true);
});

test('a failed provider is distinct from a removed model, and a failed reload clears stale options', async () => {
  let response = catalog();
  const models = createAsideModels(storage(), '/', () => response);
  const explain = withAsideModel(() => assert.fail('no fallback'), models, t);
  await models.refresh(); models.choose(routeKey(b));
  response = catalog([a]); response.value.failures.push({ id: b.provider, message: 'private' });
  await models.refresh();
  assert.equal(catalogNotice(models.getSnapshot()), 'modelUnverified');
  assert.throws(() => explain({}), { message: 'modelUnverified' });
  response = { ok: false }; await models.refresh();
  assert.deepEqual(models.getSnapshot().groups, []);
  assert.deepEqual(models.getSnapshot().selection, b);
  assert.throws(() => explain({}), { message: 'modelsLoadError' });
  response = catalog([a]); await models.refresh();
  assert.equal(catalogNotice(models.getSnapshot()), 'modelUnavailable');
});

test('read the current DSH catalog and accept the previous session API on older hosts', async () => {
  const data = catalog().value;
  data.groups[0].models.push({ id: 'image-only', name: 'Image', inputModalities: ['image'] });
  const modern = { models: { catalog: async () => ({ ok: true, value: data }) }, session: { modelCatalog: () => assert.fail('legacy call') } };
  const legacy = { session: { modelCatalog: async () => ({ ok: true, value: data }) } };
  for (const remote of [modern, legacy]) {
    const ctx = { get: key => key === 'remote.models' ? remote.models : undefined, remote: { session: remote.session } };
    const models = createAsideModels(storage(), '/', () => readModelCatalog(ctx));
    await models.refresh();
    const snapshot = models.getSnapshot();
    assert.equal(snapshot.status, 'ready');
    assert.deepEqual(snapshot.defaultModel, a);
    assert.deepEqual(snapshot.groups[0].models.map(m => m.id), [a.model]);
  }
});
