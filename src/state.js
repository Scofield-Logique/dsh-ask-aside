export const LIMIT = Object.freeze({ selection: 1200, paragraph: 2400, originQuestion: 1000, reference: 1000,
  question: 600, answer: 2000, history: 4, keptTurns: 12, keptThreads: 24 });
const str = (value, max) => typeof value === 'string' ? value.trim().slice(0, max).replace(/[\uD800-\uDBFF]$/u, '') : '';
function recordId() {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}
const validPair = x => x && typeof x.question === 'string' && typeof x.answer === 'string' &&
  x.question.trim() && x.answer.trim() && x.question.length <= LIMIT.question && x.answer.length <= LIMIT.answer;

function anchorFrom(input) {
  if (!input || typeof input.sessionId !== 'string' || !input.sessionId || typeof input.messageId !== 'string' || !input.messageId) return null;
  return { sessionId: input.sessionId, messageId: input.messageId, position: str(input.position, 800),
    selection: str(input.selection, LIMIT.selection), paragraph: str(input.paragraph, LIMIT.paragraph),
    originQuestion: str(input.originQuestion, LIMIT.originQuestion), reference: str(input.reference, LIMIT.reference) };
}

export function createArchive(storage, scope = '/') {
  const prefix = `dsh-ask-aside:v1:${encodeURIComponent(scope)}:`;
  const start = sid => `${prefix}${encodeURIComponent(sid)}:`;
  const keyFor = r => start(r.sessionId) + r.id;
  const memory = new Map();
  let unavailable = !storage;
  function list(sessionId) {
    const rows = new Map();
    try {
      for (let i = 0; storage && i < storage.length; i++) {
        const key = storage.key(i);
        if (!key?.startsWith(start(sessionId))) continue;
        const raw = storage.getItem(key);
        if (!raw || raw.length > 60000) continue;
        let r;
        try { r = JSON.parse(raw); } catch { continue; }
        const a = anchorFrom(r);
        if (!a?.selection || !a.position || r.sessionId !== sessionId || typeof r.id !== 'string' ||
            !r.id || keyFor(r) !== key || !Number.isFinite(r.updated) || !Array.isArray(r.turns) ||
            !r.turns.length || !r.turns.every(validPair)) continue;
        rows.set(key, { ...a, id: r.id, updated: r.updated, turns: r.turns.slice(-LIMIT.keptTurns).map(({ question, answer }) => ({ question, answer })) });
      }
    } catch { unavailable = true; }
    for (const [key, r] of memory) if (r.sessionId === sessionId) rows.set(key, r);
    return [...rows.values()].sort((a, b) => b.updated - a.updated);
  }
  function remove(r) {
    const key = keyFor(r);
    try { storage?.removeItem(key); } catch { unavailable = true; return false; }
    memory.delete(key);
    return true;
  }
  function put(r) {
    const key = keyFor(r);
    memory.set(key, r);
    for (const old of list(r.sessionId).slice(LIMIT.keptThreads)) remove(old);
    try {
      if (storage) { storage.setItem(key, JSON.stringify(r)); memory.delete(key); unavailable = false; }
    } catch { unavailable = true; }
  }
  return { list, put, remove, get unavailable() { return unavailable; } };
}

export function payloadFor(thread, question) {
  return { selection: thread.selection, paragraph: thread.paragraph, originQuestion: thread.originQuestion,
    ...(thread.reference ? { reference: thread.reference } : {}), history: thread.turns.slice(-LIMIT.history).map(({ question, answer }) => ({ question, answer })), question };
}

export function createController({ archive, explain, t, unfinished = new Map(), makeId = recordId, now = Date.now }) {
  let view = null, currentRequest, writer, returnToSession = false;
  const listeners = new Set();
  const draftKey = r => JSON.stringify([r.sessionId, r.id]);
  function stash() {
    if (!view?.thread) return;
    const draft = view.busy ? view.pending : view.draft;
    const key = draftKey(view.thread);
    if (!draft?.trim()) { unfinished.delete(key); return; }
    unfinished.delete(key);
    unfinished.set(key, { thread: view.thread, draft });
    if (unfinished.size > LIMIT.keptThreads) unfinished.delete(unfinished.keys().next().value);
  }
  function publish(next) { view = next; for (const fn of [...listeners]) fn(); }
  function stop() { const old = currentRequest; currentRequest = undefined; old?.abort(); }
  function close() { stash(); stop(); writer = undefined; publish(null); }
  function base(mode, a) {
    return { mode, sessionId: a.sessionId, messageId: a.messageId, originQuestion: a.originQuestion,
      busy: false, draft: '', error: '', notice: '', unavailable: archive.unavailable };
  }
  function records(sid, mid) {
    const included = r => r.sessionId === sid && (mid === undefined || r.messageId === mid);
    const rows = new Map(archive.list(sid).filter(included).map(r => [r.id, r]));
    for (const { thread: r } of unfinished.values()) {
      if (included(r) && !rows.has(r.id)) rows.set(r.id, r);
    }
    return [...rows.values()].sort((a, b) => b.updated - a.updated);
  }
  function list(a, draftWriter) {
    stash(); stop(); writer = draftWriter; returnToSession = a.messageId === undefined;
    const rows = records(a.sessionId, a.messageId);
    publish({ ...base('list', a), rows });
  }
  function browse(input, draftWriter) {
    const a = anchorFrom(input); if (a) list(a, draftWriter);
  }
  function browseSession(sessionId, draftWriter) {
    if (typeof sessionId === 'string' && sessionId) list({ sessionId }, draftWriter);
  }
  function show(thread) {
    const draft = unfinished.get(draftKey(thread))?.draft || '';
    publish({ ...base('detail', thread), fromSession: returnToSession, thread, draft, notice: draft ? t('draftRestored') : '' });
  }
  function open(input, draftWriter) {
    const a = anchorFrom(input); if (!a?.selection || !a.position) return;
    const same = r => r && r.sessionId === a.sessionId && r.messageId === a.messageId && r.position === a.position && r.selection === a.selection;
    if (same(view?.thread)) { writer = draftWriter; return; }
    stash(); stop(); writer = draftWriter; returnToSession = false;
    const saved = records(a.sessionId, a.messageId).find(same);
    if (saved) return show(saved);
    show({ ...a, id: makeId(), turns: [], updated: now() });
    void ask(t('defaultQuestion'));
  }
  async function ask(question) {
    const thread = view?.thread;
    if (!thread || currentRequest || typeof question !== 'string') return;
    question = question.trim();
    if (!question || question.length > LIMIT.question) return;
    const req = new AbortController(); currentRequest = req;
    publish({ ...view, busy: true, pending: question, error: '', notice: '' });
    try {
      const answer = await explain(payloadFor(thread, question), req.signal);
      if (currentRequest !== req) return;
      const pair = { question, answer };
      if (!validPair(pair)) throw new Error(t('noAnswer'));
      const next = { ...thread, updated: now(), turns: [...thread.turns, pair].slice(-LIMIT.keptTurns) };
      archive.put(next); unfinished.delete(draftKey(thread));
      publish({ ...view, thread: next, draft: '', pending: '', busy: false, notice: t('answerReady'), unavailable: archive.unavailable });
    } catch (err) {
      if (currentRequest === req) publish({ ...view, busy: false, pending: '', draft: question,
        error: err instanceof Error ? err.message : t('networkError') });
    } finally { if (currentRequest === req) currentRequest = undefined; }
  }
  function cancel() {
    if (!currentRequest) return;
    stop(); publish({ ...view, busy: false, draft: view.pending, pending: '', notice: t('cancelled') });
  }
  async function quote(index) {
    const thread = view?.thread, pair = thread?.turns[index], write = writer;
    if (!pair || typeof write !== 'function') return false;
    try {
      await write(`${t('quoteLabel')}「${thread.selection}」\n${pair.question}\n${pair.answer}`);
      if (view?.thread?.id === thread.id) publish({ ...view, notice: t('inDraft'), error: '' });
      return true;
    } catch {
      if (view?.thread?.id === thread.id) publish({ ...view, error: t('draftError'), notice: '' });
      return false;
    }
  }
  return { t, open, browse, browseSession, close, ask, cancel, quote,
    sessionHistory() { if (view) browseSession(view.sessionId, writer); },
    getSnapshot: () => view, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    setDraft(draft) { if (view && !view.busy) publish({ ...view, draft: draft.slice(0, LIMIT.question), error: '', notice: '' }); },
    history() { if (view) browse(view, writer); },
    resume(id) { const r = view?.rows?.find(r => r.id === id); if (r) { stop(); show(r); } },
    remove() {
      if (!view?.thread) return;
      stop();
      if (!archive.remove(view.thread)) { publish({ ...view, busy: false, error: t('deleteError') }); return; }
      unfinished.delete(draftKey(view.thread));
      const previous = view; view = null;
      if (returnToSession) browseSession(previous.sessionId, writer); else browse(previous, writer);
    },
    dispose() { close(); listeners.clear(); },
  };
}
