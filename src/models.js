const validId = id => typeof id === 'string' && id.length > 0 && id.length <= 256 && id === id.trim() && !/[\u0000-\u001f\u007f-\u009f]/u.test(id);
const route = r => validId(r?.provider) && validId(r?.model) ? { provider: r.provider, model: r.model } : null;
export const routeKey = r => r ? JSON.stringify([r.provider, r.model]) : '';
export const findModel = (groups, r) => groups.find(g => g.id === r?.provider)?.models.find(m => m.id === r.model);

export function catalogNotice({ status, selection, groups, failedProviders }) {
  if (status === 'loading') return 'modelsLoading';
  if (status === 'error') return 'modelsLoadError';
  if (status !== 'ready') return null;
  if (selection && !findModel(groups, selection)) {
    return failedProviders.includes(selection.provider) ? 'modelUnverified' : 'modelUnavailable';
  }
  if (failedProviders.length) return groups.length ? 'modelsPartial' : 'modelsAllFailed';
  return groups.length ? null : 'modelsEmpty';
}

export function readModelCatalog(ctx) {
  const models = ctx.get('remote.models');
  if (models) return models.catalog();
  return ctx.remote.session.modelCatalog();
}

export function createAsideModels(storage, scope, readCatalog) {
  const key = `dsh-ask-aside:model:v1:${encodeURIComponent(scope)}`;
  let selection = null, memoryOnly = !storage;
  try {
    const raw = storage?.getItem(key);
    if (raw && raw.length <= 4096) selection = route(JSON.parse(raw));
  } catch {}
  let state = { selection, memoryOnly, status: 'idle', groups: [], defaultModel: null, failedProviders: [] }, inflight;
  const listeners = new Set();
  function update(patch) { state = { ...state, ...patch }; for (const fn of listeners) fn(); }
  function refresh() {
    if (inflight) return inflight;
    inflight = Promise.resolve().then(readCatalog).then(result => {
      if (!result?.ok || !Array.isArray(result.value?.groups)) throw new Error();
      const catalog = result.value;
      const groups = [];
      for (const g of catalog.groups) {
        if (!validId(g?.id) || !Array.isArray(g.models)) continue;
        const models = g.models.filter(m => validId(m?.id) && (m.inputModalities === undefined ||
          (Array.isArray(m.inputModalities) && m.inputModalities.includes('text'))))
          .map(m => ({ id: m.id, name: m.name || m.id }));
        if (models.length) groups.push({ id: g.id, name: g.name || g.id, models });
      }
      const failedProviders = (catalog.failures ?? []).map(f => f.id);
      update({ groups, defaultModel: route(catalog.default), failedProviders, status: 'ready' });
    }).catch(() => update({ status: 'error', groups: [], defaultModel: null, failedProviders: [] }))
      .finally(() => { inflight = undefined; });
    update({ status: 'loading' });
    return inflight;
  }
  function choose(value) {
    let next = null;
    if (value !== '') {
      try { const [provider, model] = JSON.parse(value); next = route({ provider, model }); } catch { return; }
      if (!next || !findModel(state.groups, next)) return;
    }
    try {
      if (next) storage?.setItem(key, JSON.stringify(next)); else storage?.removeItem(key);
      memoryOnly = !storage;
    } catch { memoryOnly = true; }
    update({ selection: next, memoryOnly });
  }
  return { refresh, choose, getSnapshot: () => state,
    subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); } };
}

export function withAsideModel(explain, models, t) {
  return (payload, signal) => {
    const state = models.getSnapshot();
    const { selection, groups, status } = state;
    if (!selection) return explain(payload, signal);
    if (status === 'error' || (status === 'ready' && !findModel(groups, selection))) {
      throw new Error(t(catalogNotice(state)));
    }
    return explain({ ...payload, modelSelection: { ...selection } }, signal);
  };
}
