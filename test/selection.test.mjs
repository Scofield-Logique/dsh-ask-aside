import test from 'node:test';
import assert from 'node:assert/strict';
import { draftWriter, ordinalReference } from '../src/selection.js';

test('explicit option refs resolve only labelled definitions or an actual, unambiguous option list', () => {
  assert.equal(ordinalReference('沿用第二个方案', ['为此可用两个方案：\n1. 放在原会话\n2. 新建旁问卡']), '2. 新建旁问卡');
  assert.equal(ordinalReference('use the second approach', ['**Approach two**: side card', 'Option 2: older unrelated answer']), 'Approach two: side card');
  assert.equal(ordinalReference('Option 2', ['Steps:\n1. wait\n2. click', 'unrelated']), '');
  assert.equal(ordinalReference('第二种方法', ['与第二种方法类似。', '没有更多关于方法的说明']), '');
  assert.equal(ordinalReference('方案二', ['方案二：A\n方案二：B']), '');
  assert.equal(ordinalReference('方案一和方案二', ['方案一：A\n方案二：B']), '');
  assert.equal(ordinalReference('方案十一', ['方案十：A']), '');
  assert.equal(ordinalReference('方案二', ['```txt\n方案二：not a visible definition\n```']), '');
  assert.equal(ordinalReference('方案二', ['方案二：[x](https://private.invalid)']), '');
  assert.equal(ordinalReference('plan 2', ['Plan 2: ' + 'x'.repeat(3000)]).length, 1000);
  const skipped = { *[Symbol.iterator]() { throw new Error('ordinary term scanned unrelated turns'); } };
  assert.equal(ordinalReference('queue', skipped), '');
});

test('explicit quote appends against captured Session binding only; rejection never submits or overwrites', () => {
  let binding = { sessionId: 'main' }, result = 'applied'; const calls = [];
  const ctx = { sessions: { binding: id => id === 'main' ? binding : null }, conversation: { input: {
    requestDraftInitialization(b, options) { assert.equal(b, binding); calls.push(options); return result; },
  } } };
  const write = draftWriter(ctx, 'main'); assert.equal(calls.length, 0);
  write('excerpt'); assert.deepEqual(calls, [{ prompt: 'excerpt', whenDraftExists: 'append' }]);
  for (result of ['preserved', 'blocked']) assert.throws(() => write('excerpt'), /draft unavailable/);
  binding = { sessionId: 'main' }; assert.throws(() => write('retry'), /draft unavailable/); assert.equal(calls.length, 3);
  assert.throws(() => draftWriter(ctx, 'other')('no'), /draft unavailable/); assert.equal(calls.length, 3);
});
