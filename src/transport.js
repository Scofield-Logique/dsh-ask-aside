const statusKey = status => ({ 400: 'invalid', 401: 'unauthorized', 403: 'unauthorized', 404: 'notFound',
  409: 'modelUnavailable', 413: 'invalid', 415: 'invalid', 422: 'sensitive', 429: 'busyError', 499: 'cancelled', 504: 'timeout' })[status] || 'modelError';

export function createTransport(base, t, fetchImpl = (url, init) => globalThis.fetch(url, init)) {
  const url = new URL('api/ask-aside.explain', base);
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  const desktop = url.protocol === 'dsh-app:' && url.host === 'app';
  if (desktop) headers['X-DSH-Ask-Aside-Client'] = 'desktop';
  return async function explain(payload, signal) {
    let res;
    try {
      res = await fetchImpl(url, { method: 'POST', mode: desktop ? 'cors' : 'same-origin',
        credentials: 'same-origin', redirect: 'error', cache: 'no-store',
        signal, headers, body: JSON.stringify(payload) });
    } catch (err) { if (signal.aborted) throw err; throw new Error(t('networkError')); }
    if (!res.ok) throw new Error(t(statusKey(res.status)));
    let value;
    try { value = await res.json(); } catch { throw new Error(t('noAnswer')); }
    if (typeof value?.answer !== 'string' || !value.answer.trim()) throw new Error(t('noAnswer'));
    return value.answer;
  };
}
