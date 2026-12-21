import { LIMIT } from './state.js';
import styles from './style.css';

export function createPanel(React, pages) {
  const h = React.createElement;
  function Button({ children, ...props }) { return h('button', { type: 'button', ...props }, children); }
  function ThreadPage({ ctl, t }) {
    const v = React.useSyncExternalStore(ctl.subscribe, ctl.getSnapshot, ctl.getSnapshot);
    const title = React.useRef(null), scroll = React.useRef(null), latest = React.useRef(null);
    const titleId = React.useId(), inputId = React.useId();
    const [confirmDelete, setConfirmDelete] = React.useState(false);
    const thread = v?.thread, turns = thread?.turns || [];
    React.useEffect(() => { setConfirmDelete(false); }, [thread?.id]);
    const last = React.useRef({});
    React.useLayoutEffect(() => {
      const previous = last.current;
      const answered = previous.id === thread?.id && previous.busy && !v?.busy && !v?.error && !v?.draft;
      if (scroll.current && (v?.busy || answered) && latest.current) {
        scroll.current.scrollTop = Math.max(0, latest.current.offsetTop - 8);
      } else if (scroll.current && (previous.id !== thread?.id || previous.mode !== v?.mode)) {
        scroll.current.scrollTop = 0;
      }
      last.current = { id: thread?.id, mode: v?.mode, busy: v?.busy };
    }, [v?.mode, thread?.id, thread?.updated, turns.length, v?.busy]);
    if (!v) return null;
    const detail = v.mode === 'detail', sessionList = !detail && !v.messageId;
    const navigate = fn => () => { fn(); title.current?.focus({ preventScroll: true }); };
    const backToReply = detail && !v.fromSession;
    return h('section', { className: 'dsha-page', 'aria-labelledby': titleId },
      h('header', { className: 'dsha-head' },
        h('h2', { id: titleId, ref: title, tabIndex: -1 }, t(detail ? 'thread' : sessionList ? 'sessionRecords' : 'recordsTitle')),
        !sessionList && h(Button, { onClick: navigate(backToReply ? ctl.history : ctl.sessionHistory), disabled: v.busy }, t(backToReply ? 'history' : 'sessionHistory'))),
      v.unavailable && h('p', { className: 'dsha-warn', role: 'status' }, t('noStorage')),
      h('div', { className: 'dsha-scroll', ref: scroll },
        !detail ? h('div', { className: 'dsha-records' },
          v.rows.length === 0 ? h('p', { className: 'dsha-empty' }, t(sessionList ? 'noSessionRecords' : 'noRecords')) : h('ul', null, v.rows.map(r =>
            h('li', { key: r.id }, h(Button, { className: 'dsha-row', onClick: navigate(() => ctl.resume(r.id)) },
              h('strong', { dir: 'auto' }, r.selection), h('span', { dir: 'auto' }, r.paragraph || r.originQuestion || r.turns.at(-1)?.question))))),
          h('p', { className: 'dsha-hint' }, t('selectHint')),
          h('p', { className: 'dsha-muted' }, t('privacyHint'))) : h(React.Fragment, null,
          h('div', { className: 'dsha-anchor' }, h('div', { className: 'dsha-kicker' }, t('selected')), h('blockquote', { dir: 'auto' }, thread.selection),
            h('details', { key: thread.id }, h('summary', null, t('context')), h('p', null, thread.paragraph || thread.selection),
              thread.originQuestion && h('p', null, h('b', null, t('originQuestion')), ' ', thread.originQuestion),
              thread.reference && h('p', null, h('b', null, t('reference')), ' ', thread.reference))),
          h('p', { className: 'dsha-muted' }, t('privacyHint')),
          turns.map((p, i) => h('article', { key: `${i}:${p.question.slice(0, 24)}`, ref: !v.busy && i === turns.length - 1 ? latest : undefined },
            h('h3', { dir: 'auto' }, p.question), h('div', { className: 'dsha-answer', dir: 'auto' }, p.answer),
            h(Button, { className: 'dsha-link', onClick: () => { void ctl.quote(i); } }, t('quoteDraft')))),
          v.busy && h('div', { className: 'dsha-pending', ref: latest, role: 'status' }, h('strong', null, v.pending), h('p', null, t('thinking'))))),
      detail && h('form', { className: 'dsha-form', onSubmit(e) { e.preventDefault(); e.stopPropagation(); if (!v.busy) void ctl.ask(v.draft); } },
        h('label', { htmlFor: inputId }, t('followup')),
        h('textarea', { id: inputId, value: v.draft, readOnly: v.busy, maxLength: LIMIT.question, rows: 2,
          placeholder: t('placeholder'), onChange: e => ctl.setDraft(e.target.value),
          onKeyDown(e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent?.isComposing) { e.preventDefault(); e.stopPropagation(); if (!v.busy) void ctl.ask(v.draft); } } }),
        v.error && h('p', { className: 'dsha-error', role: 'alert' }, v.error),
        h('div', { className: 'dsha-notice', role: 'status', 'aria-live': 'polite' }, v.notice),
        h('div', { className: 'dsha-footer' },
          !v.busy && (confirmDelete ? h(React.Fragment, null,
            h(Button, { onClick: navigate(ctl.remove), className: 'dsha-danger' }, t('confirmDelete')),
            h(Button, { onClick: () => setConfirmDelete(false) }, t('keep'))) : h(Button, { onClick: () => setConfirmDelete(true), className: 'dsha-link' }, t('delete'))),
          v.busy ? h(Button, { className: 'dsha-send', onClick: ctl.cancel }, t('stop')) : h('button', { className: 'dsha-send', type: 'submit', disabled: !v.draft.trim() }, t('send')))));
  }
  return function AsideTab({ sessionId, useTabInfo, t }) {
    const { tab } = useTabInfo();
    const [page, setPage] = React.useState(null);
    React.useLayoutEffect(() => {
      setPage(pages.visit(sessionId, tab.signal, tab.navigation));
    }, [sessionId, tab.signal, tab.navigation]);
    return page?.signal === tab.signal && page.sessionId === sessionId && !tab.signal.aborted
      ? h(React.Fragment, null, h('style', null, styles), h(ThreadPage, { ctl: page.ctl, t })) : null;
  };
}
