import en from '../locale/en.json';
import zh from '../locale/zh.json';
import { createArchive } from './state.js';
import { createPanel } from './panel.js';
import { draftWriter, registerAsideSlots } from './selection.js';
import { createSidebarPages, ID, registerSidebar } from './sidebar.js';
import { createTransport } from './transport.js';

window.__ModuleLoader__.load({ id: ID, factory(require) {
  const React = require('react');
  return { inject: ['slots', 'locale', 'sessions', 'conversation', 'uiConversation', 'sidebarRight', 'sidebarRightTabs'], apply(ctx) {
    ctx.effect(() => ctx.locale.register(ID, { en, zh }), `${ID}: dictionaries`);
    const t = ctx.locale.bind(ID);
    let storage;
    try { storage = window.localStorage; } catch {}
    const scope = new URL('.', document.baseURI).pathname;
    const pages = createSidebarPages(ctx.sidebarRight, {
      archive: createArchive(storage, scope), explain: createTransport(document.baseURI, t), t,
    }, sid => draftWriter(ctx, sid));
    ctx.effect(() => () => pages.dispose(), `${ID}: release sidebar threads`);
    registerSidebar(ctx, React, createPanel(React, pages), t);
    registerAsideSlots(ctx, React, pages);
  } };
} });
