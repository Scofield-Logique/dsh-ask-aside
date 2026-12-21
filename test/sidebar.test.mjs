import test from 'node:test';
import assert from 'node:assert/strict';
import { createSidebarPages, ID, registerSidebar, TAB_SLOT } from '../src/sidebar.js';
import { createArchive } from '../src/state.js';

const anchor = { sessionId: 'a', messageId: 'one', position: '0@0:4', selection: 'seed', paragraph: 'one seed' };
const settled = () => new Promise(resolve => setImmediate(resolve));
function setup() {
  const opens = [], requests = [], writes = [], archive = createArchive();
  const sidebar = { mounted: { getSnapshot: () => 'a' }, openTab: (kind, options) => opens.push({ kind, ...options }) };
  const writer = sid => value => writes.push({ sid, value });
  const pages = createSidebarPages(sidebar, { archive, t: k => k, explain: (payload, signal) => new Promise(resolve => requests.push({ payload, signal, resolve })) }, writer);
  return { opens, requests, writes, archive, pages, writer };
}

test('Start uses a native guide card and matching native body without replacing any built-in seats', () => {
  let cleanup, definition, slot; const body = () => {}, ctx = {
    slots: { inject(name, register) { assert.equal(name, 'sidebar.right.pane.tab'); cleanup = [...register()]; },
      register(spec, component) { slot = { spec, component }; return () => { slot = undefined; }; } },
    sidebarRightTabs: { register(spec) { definition = spec; return () => { definition = undefined; }; } },
  };
  let lang = 'zh'; registerSidebar(ctx, {}, body, k => `${lang}:${k}`);
  assert.deepEqual(slot, { spec: { name: TAB_SLOT, key: ID, locale: ID }, component: body });
  assert.equal(definition.id, ID); assert.equal(definition.kind, ID); assert.equal(definition.keepMounted, true);
  assert.equal(definition.multiple, undefined); assert.equal(definition.guide.length, 1);
  assert.equal(definition.guide[0].title(), 'zh:title'); lang = 'en'; assert.equal(definition.guide[0].description(), 'en:guideHint');
  for (const off of cleanup.reverse()) off(); assert.equal(slot, undefined); assert.equal(definition, undefined);
});

test('Start and reply history are free; only a matching live selection ticket starts one ask', async () => {
  const { archive, pages, requests, opens, writer, writes } = setup();
  archive.put({ ...anchor, id: 'saved', position: '1@0:1', updated: 12, turns: [{ question: 'Q', answer: 'A' }] });
  archive.put({ ...anchor, sessionId: 'b', id: 'private', updated: 15, turns: [{ question: 'private', answer: 'b' }] });
  const occurrence = new AbortController(), visit = (revision, params) => pages.visit('a', occurrence.signal, { revision, params });
  const { ctl } = visit(0); assert.deepEqual(ctl.getSnapshot().rows.map(r => r.id), ['saved']);
  ctl.resume('saved'); await ctl.quote(0); assert.equal(writes[0].sid, 'a');
  visit(1); assert.equal(ctl.getSnapshot().mode, 'list');
  pages.browse({ ...anchor, messageId: 'missing' }, writer('a')); visit(2, opens.at(-1).params);
  assert.equal(ctl.getSnapshot().messageId, 'missing'); assert.deepEqual(ctl.getSnapshot().rows, []); assert.equal(requests.length, 0);
  pages.open({ ...anchor, sessionId: 'b' }, writer('b')); assert.equal(opens.length, 1);
  pages.open(anchor, writer('a')); const nav = opens.at(-1); assert.equal(nav.kind, ID); assert.deepEqual(Object.keys(nav.params), ['ticket']);
  assert.doesNotMatch(JSON.stringify(nav), /seed|one seed/);
  const other = pages.visit('b', new AbortController().signal, { revision: 1, params: nav.params });
  assert.equal(other.ctl.getSnapshot().rows[0].id, 'private'); assert.equal(requests.length, 0);
  visit(3, nav.params); visit(3, nav.params); visit(4, nav.params); visit(5);
  assert.equal(requests.length, 1); assert.equal(requests[0].signal.aborted, false); assert.equal(ctl.getSnapshot().busy, true);
  requests[0].resolve('answer'); await settled(); assert.equal(ctl.getSnapshot().thread.turns.length, 1);
  visit(6); assert.equal(ctl.getSnapshot().mode, 'list'); pages.dispose();
});

test('closing a tab stops only its own request; restoration, hidden tabs and stale tickets cannot replay it', async () => {
  const { archive, pages, requests, opens, writer } = setup();
  const first = new AbortController(), second = new AbortController();
  pages.open(anchor, writer('a')); const nav1 = { revision: 1, params: opens.at(-1).params };
  pages.visit('a', first.signal, nav1); pages.open({ ...anchor, position: '1@0:4' }, writer('a'));
  pages.visit('a', second.signal, { revision: 1, params: opens.at(-1).params });
  assert.equal(requests.length, 2); assert.equal(requests[0].signal.aborted, false);
  first.abort(); assert.equal(requests[0].signal.aborted, true); assert.equal(requests[1].signal.aborted, false);
  assert.equal(pages.visit('a', first.signal, nav1), null);
  const restored = pages.visit('a', new AbortController().signal, nav1).ctl;
  const rows = restored.getSnapshot().rows; assert.equal(rows.length, 1); restored.resume(rows[0].id);
  assert.equal(restored.getSnapshot().draft, 'defaultQuestion'); assert.equal(requests.length, 2);
  requests[0].resolve('discard'); await settled(); assert.deepEqual(archive.list('a'), []);
  pages.dispose(); assert.equal(requests[1].signal.aborted, true); assert.equal(pages.visit('a', second.signal, nav1), null);
});
