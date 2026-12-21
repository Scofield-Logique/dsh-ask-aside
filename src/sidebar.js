import { createController } from './state.js';

export const ID = 'dsh-ask-aside';
export const TAB_SLOT = 'sidebar.right.pane.tab';

export function createSidebarPages(sidebar, options, writerFor) {
  const pages = new Map(), unfinished = new Map();
  const prefix = globalThis.crypto.getRandomValues(new Uint32Array(2)).join('-');
  let sequence = 0, pending, disposed = false;
  function navigate(action, anchor, write) {
    if (disposed || sidebar.mounted.getSnapshot() !== anchor.sessionId) return;
    const ticket = `${prefix}:${++sequence}`;
    pending = { ticket, action, anchor, write };
    try { sidebar.openTab(ID, { params: { ticket } }); }
    catch (error) { pending = undefined; throw error; }
  }
  function visit(sessionId, signal, navigation) {
    if (disposed || signal.aborted) return null;
    let page = pages.get(signal);
    if (!page) {
      const ctl = createController({ ...options, unfinished });
      const release = () => { pages.delete(signal); signal.removeEventListener('abort', release); ctl.dispose(); };
      page = { sessionId, signal, ctl, release, revision: -1 };
      pages.set(signal, page);
      signal.addEventListener('abort', release, { once: true });
    }
    if (page.sessionId !== sessionId) return null;
    if (page.revision === navigation.revision) return page;
    page.revision = navigation.revision;
    const ticket = navigation.params?.ticket, state = page.ctl.getSnapshot();
    if (pending && pending.ticket === ticket && pending.anchor.sessionId === sessionId) {
      const { action, anchor, write } = pending; pending = undefined;
      page.ctl[action](anchor, write);
    } else if (!state || (!ticket && !state.busy)) {
      page.ctl.browseSession(sessionId, writerFor(sessionId));
    }
    return page;
  }
  return { visit,
    open: (anchor, write) => navigate('open', anchor, write),
    browse: (anchor, write) => navigate('browse', anchor, write),
    dispose() {
      disposed = true; pending = undefined;
      for (const page of pages.values()) page.release();
      unfinished.clear();
    },
  };
}

export function registerSidebar(ctx, React, Body, t) {
  function Icon({ size = 20, className, style }) {
    return React.createElement('svg', { width: size, height: size, viewBox: '0 0 36 36', fill: 'none', stroke: 'currentColor',
      strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, className, style },
      React.createElement('path', { d: 'M6.5 10.5h12m-12 5h8m-8 5h4 M16.5 15.5h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H21L16 28v-3.5a2 2 0 0 1-1.5-2v-5a2 2 0 0 1 2-2Z M19 20h6' }));
  }
  const title = () => t('title');
  ctx.slots.inject(TAB_SLOT, function* () {
    yield ctx.slots.register({ name: TAB_SLOT, key: ID, locale: ID }, Body);
    yield ctx.sidebarRightTabs.register({ id: ID, kind: ID, title, keepMounted: true,
      guide: [{ id: 'history', order: 70, title, description: () => t('guideHint'), icon: Icon }] });
  });
}
