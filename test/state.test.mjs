import test from 'node:test';
import assert from 'node:assert/strict';
import { createArchive, createController, LIMIT } from '../src/state.js';

function storage() {
  const m = new Map();
  return { get length() { return m.size; }, key: i => [...m.keys()][i], getItem: k => m.get(k),
    setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) };
}
const a = { sessionId: 's', messageId: 'm', position: 'node@0:3', selection: '词语', paragraph: '词语在这一段里出现', originQuestion: '原来的问题' };
const t = key => key;
const settled = async () => { await new Promise(resolve => setImmediate(resolve)); };
function app(archive = createArchive(storage()), unfinished) {
  const requests = [], writes = []; let counter = 0, clock = 200;
  const ctl = createController({ archive, unfinished, t, makeId: () => `r${++counter}`, now: () => ++clock,
    explain: (payload, signal) => new Promise((resolve, reject) => requests.push({ payload, signal, resolve, reject })) });
  return { ctl, archive, requests, writes, write: text => writes.push(text) };
}

test('browsing is free; asking and following up only disclose fields for one selected passage', async () => {
  const { ctl, requests, writes, write } = app();
  ctl.browse(a, write); assert.equal(requests.length, 0);
  ctl.open({ ...a, entireChat: 'not permitted' }, write);
  assert.deepEqual(requests[0].payload, { selection: a.selection, paragraph: a.paragraph, originQuestion: a.originQuestion, question: 'defaultQuestion', history: [] });
  requests[0].resolve('答复一'); await settled();
  const follow = ctl.ask('为什么？');
  assert.deepEqual(requests[1].payload.history, [{ question: 'defaultQuestion', answer: '答复一' }]);
  requests[1].resolve('答复二'); await follow;
  assert.equal(ctl.getSnapshot().notice, 'answerReady'); assert.equal(writes.length, 0);
  assert.equal(await ctl.quote(1), true); assert.match(writes[0], /词语.*\n为什么？\n答复二/u); assert.equal(writes.length, 1);
  ctl.close(); ctl.open(a, () => { throw new Error('locked'); });
  assert.equal(requests.length, 2); assert.equal(await ctl.quote(1), false); assert.equal(ctl.getSnapshot().error, 'draftError');
});

test('same text at another location is a new conversation; IDs, prior turns and late completions never leak', async () => {
  const { ctl, archive, requests, write } = app();
  ctl.open(a, write); requests[0].resolve('第一个位置'); await settled();
  void ctl.ask('第一个位置的追问');
  ctl.open({ ...a, position: 'node@30:33', reference: '方案二：隔离' }, write);
  assert.ok(requests[1].signal.aborted); assert.deepEqual(requests[2].payload.history, []);
  assert.equal(requests[2].payload.reference, '方案二：隔离');
  requests[1].resolve('迟到的回答'); requests[2].resolve('第二个位置'); await settled();
  assert.doesNotMatch(JSON.stringify(archive.list('s')), /迟到的回答/);
  ctl.open(a, write); assert.equal(ctl.getSnapshot().thread.turns[0].answer, '第一个位置');
  assert.equal(ctl.getSnapshot().draft, '第一个位置的追问');
  ctl.browse({ ...a, messageId: 'different' }, write); assert.equal(ctl.getSnapshot().rows.length, 0);
  ctl.browse({ ...a, sessionId: 'other' }, write); assert.equal(ctl.getSnapshot().rows.length, 0);
});

test('errors are retryable; closing and cancelling first requests restores the question without rerunning', async () => {
  const { ctl, requests, write } = app();
  ctl.open(a, write); ctl.close(); assert.ok(requests[0].signal.aborted); requests[0].resolve('过期');
  await settled(); assert.equal(ctl.getSnapshot(), null);
  ctl.open(a, write); assert.equal(requests.length, 1); assert.equal(ctl.getSnapshot().draft, 'defaultQuestion');
  const retry = ctl.ask('改问法'); requests[1].reject(new Error('networkError')); await retry;
  assert.equal(ctl.getSnapshot().draft, '改问法'); assert.equal(ctl.getSnapshot().error, 'networkError');
  void ctl.ask('再问'); ctl.cancel(); assert.ok(requests[2].signal.aborted); assert.equal(ctl.getSnapshot().draft, '再问');
  ctl.history(); ctl.resume(ctl.getSnapshot().rows[0].id); assert.equal(ctl.getSnapshot().draft, '再问');
  ctl.remove(); assert.equal(ctl.getSnapshot().rows.length, 0);
});

test('the sidebar can browse all messages in its session and resume or quote without calling the model', async () => {
  const { ctl, archive, requests, writes, write } = app();
  const put = (id, messageId, sessionId, updated) => archive.put({ ...a, id, messageId, sessionId, updated,
    turns: [{ question: `Q${id}`, answer: `A${id}` }] });
  put('old', 'one', 's', 1); put('new', 'two', 's', 3); put('private', 'two', 'other', 4);
  ctl.browseSession('s', write);
  assert.equal(ctl.getSnapshot().mode, 'list'); assert.equal(ctl.getSnapshot().messageId, undefined);
  assert.deepEqual(ctl.getSnapshot().rows.map(r => r.id), ['new', 'old']);
  ctl.resume('private'); assert.equal(ctl.getSnapshot().mode, 'list');
  ctl.resume('new'); ctl.history();
  assert.equal(ctl.getSnapshot().messageId, 'two'); assert.deepEqual(ctl.getSnapshot().rows.map(r => r.id), ['new']);
  ctl.sessionHistory(); assert.deepEqual(ctl.getSnapshot().rows.map(r => r.id), ['new', 'old']);
  ctl.resume('old'); assert.equal(await ctl.quote(0), true); assert.match(writes[0], /Qold\nAold/);
  ctl.setDraft('do not restore this after deletion'); ctl.remove();
  assert.equal(ctl.getSnapshot().messageId, undefined); assert.deepEqual(ctl.getSnapshot().rows.map(r => r.id), ['new']);
  assert.deepEqual(archive.list('other').map(r => r.id), ['private']);
  ctl.browseSession('empty', write); assert.deepEqual(ctl.getSnapshot().rows, []);
  assert.equal(requests.length, 0);
});

test('disposing a sidebar tab hands off its pending question without clearing another session’s draft', async () => {
  const archive = createArchive(storage()), shared = new Map();
  const one = app(archive, shared), two = app(archive, shared);
  one.ctl.open(a, one.write);
  two.ctl.open({ ...a, sessionId: 'other' }, two.write); two.requests[0].resolve('other answer'); await settled();
  two.ctl.setDraft('other unsent question'); two.ctl.dispose();
  assert.equal(one.requests[0].signal.aborted, false);
  one.ctl.dispose(); assert.equal(one.requests[0].signal.aborted, true);
  const next = app(archive, shared);
  next.ctl.browseSession('s', next.write); next.ctl.resume('r1');
  assert.equal(next.ctl.getSnapshot().draft, 'defaultQuestion'); assert.equal(next.ctl.getSnapshot().notice, 'draftRestored');
  one.requests[0].resolve('late answer from a closed tab'); await settled();
  assert.deepEqual(archive.list('s'), []); assert.deepEqual(next.ctl.getSnapshot().thread.turns, []);
  next.ctl.browseSession('other', next.write); next.ctl.resume('r1');
  assert.equal(next.ctl.getSnapshot().draft, 'other unsent question'); assert.equal(await next.ctl.quote(0), true);
  assert.match(next.writes[0], /other answer/); assert.deepEqual(two.writes, []); assert.equal(next.requests.length, 0);
});

test('keep at most 12 turns per record and send only the last four; long and empty questions are not submitted', async () => {
  const { ctl, requests, write, archive } = app(); ctl.open(a, write); requests[0].resolve('first'); await settled();
  for (let i = 1; i <= 17; i++) { const done = ctl.ask(`Q${i}`); requests.at(-1).resolve(`A${i}`); await done; }
  assert.equal(archive.list('s')[0].turns.length, 12);
  assert.deepEqual(requests.at(-1).payload.history.map(p => p.question), ['Q13', 'Q14', 'Q15', 'Q16']);
  await ctl.ask(''); await ctl.ask('a'.repeat(601)); assert.equal(requests.length, 18);
});

test('reload, manual deletion, storage failure, and per-session limits are independent of the main chat', async () => {
  const backing = storage(), one = createArchive(backing, '/host'), other = createArchive(backing, '/else');
  backing.setItem('other-app-key', 'untouched'); backing.setItem('dsh-ask-aside:v1:%2Fhost:s:broken', '{');
  for (let i = 0; i < LIMIT.keptThreads + 1; i++) one.put({ ...a, id: `id${i}`, turns: [{ question: 'Q', answer: 'A' }], updated: i });
  const again = createArchive(backing, '/host'); assert.equal(again.list('s').length, LIMIT.keptThreads);
  assert.equal(again.list('s').some(r => r.id === 'id0'), false); assert.equal(again.list('other').length, 0);
  assert.deepEqual(other.list('s'), []); again.remove(again.list('s')[0]); assert.equal(one.list('s').length, LIMIT.keptThreads - 1);
  assert.equal(backing.getItem('other-app-key'), 'untouched');
  backing.setItem = () => { throw new Error('quota'); };
  const { ctl, requests } = app(createArchive(backing, '/full'));
  ctl.open(a, () => {}); requests[0].resolve('still readable'); await settled();
  assert.ok(ctl.getSnapshot().unavailable); ctl.close(); ctl.open(a, () => {});
  assert.equal(ctl.getSnapshot().thread.turns[0].answer, 'still readable');
});
