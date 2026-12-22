import { ROUTE, createExplainHandler } from './host.js';

export const name = 'ask-aside';
export const inject = ['connection', 'connection.authentication', 'webServer', 'agentDefaultModel', 'llm'];

export function apply(ctx) {
  ctx.effect(() => {
    const lifetime = new AbortController();
    const unregister = ctx.connection.fetch.register({
      path: ROUTE,
      methods: ['POST'],
      // The carrier's buffered body limit is much larger than this endpoint's.
      requestBody: 'streaming',
      fetch: createExplainHandler(ctx, { lifetime: lifetime.signal }),
    });
    return () => {
      lifetime.abort();
      return unregister();
    };
  }, 'ask-aside: owner-only explanation endpoint');
}
