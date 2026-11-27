(() => {
  // locale/en.json
  var en_default = {
    meta: { title: "Ask aside", description: "Select a phrase in an AI reply for a contextual explanation and private follow-ups outside the main thread. Only an explicit quote adds text to the draft." },
    title: "Ask aside",
    askSelection: "Ask aside",
    browseMessage: "Aside history",
    close: "Close",
    stopClose: "Stop and close",
    answerReady: "Your explanation is ready.",
    draftRestored: "Your unsent question has been restored.",
    history: "Reply history",
    privacyHint: "Saved in this browser, not in the main chat. Your default model gets the selection, relevant excerpts and the last four turns from this aside.",
    actionHint: "With a selection, send the passage and nearby context to the default model. Without one, open this reply’s history.",
    selected: "Your selection",
    context: "Context sent with the question",
    originQuestion: "Original question:",
    reference: "Earlier passage:",
    thread: "Questions about this passage",
    defaultQuestion: "What does this mean here? Explain it in plain language and give one short example that fits the context.",
    recordsTitle: "Asides on this reply",
    noRecords: "No asides on this reply yet.",
    selectHint: "Select a phrase in the reply, then choose Ask aside below that reply or right-click the selection. The built-in Quote action is separate.",
    copySelection: "Copy selection",
    followup: "Ask about this passage",
    placeholder: "For example: how does this differ from the previous concept?",
    send: "Send aside",
    thinking: "Getting an explanation…",
    stop: "Stop",
    cancelled: "Stopped. You can edit your question and try again.",
    quoteDraft: "Quote in main draft",
    quoteLabel: "Aside excerpt: ",
    inDraft: "Added to the main draft, not sent.",
    draftError: "The main draft is not writable. Nothing was added. Try again or copy the answer yourself.",
    noStorage: "Browser storage is unavailable. New answers are still available on this page.",
    delete: "Delete this aside",
    confirmDelete: "Confirm deletion",
    keep: "Keep",
    deleteError: "Could not delete the saved record. Check this site's storage permissions.",
    noAnswer: "No usable text answer was received. Your question is ready to retry.",
    networkError: "Could not reach DSH. Check your connection and try again.",
    unauthorized: "This page is not authorized as the DSH owner. Reconnect and try again.",
    notFound: "The aside service is not loaded. Check whether the plugin is enabled.",
    sensitive: "This excerpt may contain a credential. Nothing was sent to the model. Choose a different passage.",
    invalid: "The selection or question is not valid. Try a shorter passage or question.",
    busyError: "Too many asides are running. Try again shortly.",
    timeout: "The aside timed out. Try again with a shorter question.",
    modelError: "The default model could not answer. Check the DSH default model and its connection, then retry."
  };

  // locale/zh.json
  var zh_default = {
    meta: { title: "问这段", description: "选中 AI 回复里的词句，用当前语境单独解释、继续追问。旁问不会进入主对话；只有你点引用，内容才会加入草稿。" },
    title: "问这段",
    askSelection: "问这段",
    browseMessage: "旁问记录",
    close: "收起",
    stopClose: "停止并收起",
    answerReady: "解释已就绪。",
    draftRestored: "已恢复未发出的旁问。",
    history: "本条记录",
    privacyHint: "不写入主对话，记录保存在本浏览器。默认模型会收到选区、相关原文和本处最近四轮旁问。",
    actionHint: "选中词句后点击，将原文和少量语境发给默认模型；未选择时只查看记录。",
    selected: "你选中的原文",
    context: "查看随问题发送的语境",
    originQuestion: "原问题：",
    reference: "对应的前文：",
    thread: "这处原文的旁问",
    defaultQuestion: "这段话在这里是什么意思？请用白话解释，举一个贴合上下文的小例子。",
    recordsTitle: "这条回复的旁问",
    noRecords: "这条回复还没有旁问。",
    selectHint: "选中回复正文里的词句，再点这条回复下方的「问这段」，或右键选区选择「问这段」。原生「引用」不是旁问。",
    copySelection: "复制所选文字",
    followup: "继续问这一处",
    placeholder: "例如：这里说的和上一个概念有什么区别？",
    send: "发送旁问",
    thinking: "正在解释…",
    stop: "停止",
    cancelled: "已停止。问题还在，可以修改后重试。",
    quoteDraft: "引用到主对话草稿",
    quoteLabel: "旁问摘录：",
    inDraft: "已加入主输入框，尚未发送。",
    draftError: "主输入框暂时不可写，未加入草稿。你可以稍后重试或手动复制。",
    noStorage: "浏览器暂时不能保存记录。新回答仍可在当前页面查看。",
    delete: "删除此处记录",
    confirmDelete: "确认删除",
    keep: "保留",
    deleteError: "无法删除浏览器中的记录，请检查站点存储权限。",
    noAnswer: "没有收到可用的文字回答。问题已保留，可以重试。",
    networkError: "未能连接 DSH。请检查连接后重试。",
    unauthorized: "当前页面未获得 DSH 所有者授权。请重新连接后重试。",
    notFound: "DSH 未加载旁问服务。请检查插件是否启用。",
    sensitive: "语境中可能带有密钥或登录凭据，本次未发给模型。请避开敏感段落再试。",
    invalid: "这次旁问的文本不符合要求。请缩短选区或问题后重试。",
    busyError: "同时进行的旁问太多，请稍后重试。",
    timeout: "旁问超时了。可以缩短问题后再试。",
    modelError: "默认模型暂时无法回答。请检查 DSH 的默认模型与连接，再重试。"
  };

  // src/state.js
  var LIMIT = Object.freeze({
    selection: 1200,
    paragraph: 2400,
    originQuestion: 1e3,
    reference: 1e3,
    question: 600,
    answer: 2e3,
    history: 4,
    keptTurns: 12,
    keptThreads: 24
  });
  var str = (value, max) => typeof value === "string" ? value.trim().slice(0, max).replace(/[\uD800-\uDBFF]$/u, "") : "";
  function recordId() {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  var validPair = (x) => x && typeof x.question === "string" && typeof x.answer === "string" && x.question.trim() && x.answer.trim() && x.question.length <= LIMIT.question && x.answer.length <= LIMIT.answer;
  function anchorFrom(input) {
    if (!input || typeof input.sessionId !== "string" || !input.sessionId || typeof input.messageId !== "string" || !input.messageId) return null;
    return {
      sessionId: input.sessionId,
      messageId: input.messageId,
      position: str(input.position, 800),
      selection: str(input.selection, LIMIT.selection),
      paragraph: str(input.paragraph, LIMIT.paragraph),
      originQuestion: str(input.originQuestion, LIMIT.originQuestion),
      reference: str(input.reference, LIMIT.reference)
    };
  }
  function createArchive(storage, scope = "/") {
    const prefix = `dsh-ask-aside:v1:${encodeURIComponent(scope)}:`;
    const start = (sid) => `${prefix}${encodeURIComponent(sid)}:`;
    const keyFor = (r) => start(r.sessionId) + r.id;
    const memory = /* @__PURE__ */ new Map();
    let unavailable = !storage;
    function list(sessionId) {
      const rows = /* @__PURE__ */ new Map();
      try {
        for (let i = 0; storage && i < storage.length; i++) {
          const key = storage.key(i);
          if (!key?.startsWith(start(sessionId))) continue;
          const raw = storage.getItem(key);
          if (!raw || raw.length > 6e4) continue;
          let r;
          try {
            r = JSON.parse(raw);
          } catch {
            continue;
          }
          const a = anchorFrom(r);
          if (!a?.selection || !a.position || r.sessionId !== sessionId || typeof r.id !== "string" || !r.id || keyFor(r) !== key || !Number.isFinite(r.updated) || !Array.isArray(r.turns) || !r.turns.length || !r.turns.every(validPair)) continue;
          rows.set(key, { ...a, id: r.id, updated: r.updated, turns: r.turns.slice(-LIMIT.keptTurns).map(({ question, answer }) => ({ question, answer })) });
        }
      } catch {
        unavailable = true;
      }
      for (const [key, r] of memory) if (r.sessionId === sessionId) rows.set(key, r);
      return [...rows.values()].sort((a, b) => b.updated - a.updated);
    }
    function remove(r) {
      const key = keyFor(r);
      try {
        storage?.removeItem(key);
      } catch {
        unavailable = true;
        return false;
      }
      memory.delete(key);
      return true;
    }
    function put(r) {
      const key = keyFor(r);
      memory.set(key, r);
      for (const old of list(r.sessionId).slice(LIMIT.keptThreads)) remove(old);
      try {
        if (storage) {
          storage.setItem(key, JSON.stringify(r));
          memory.delete(key);
          unavailable = false;
        }
      } catch {
        unavailable = true;
      }
    }
    return { list, put, remove, get unavailable() {
      return unavailable;
    } };
  }
  function payloadFor(thread, question) {
    return {
      selection: thread.selection,
      paragraph: thread.paragraph,
      originQuestion: thread.originQuestion,
      ...thread.reference ? { reference: thread.reference } : {},
      history: thread.turns.slice(-LIMIT.history).map(({ question: question2, answer }) => ({ question: question2, answer })),
      question
    };
  }
  function createController({ archive, explain, t, makeId = recordId, now = Date.now }) {
    let view = null, currentRequest, writer;
    const listeners = /* @__PURE__ */ new Set(), unfinished = /* @__PURE__ */ new Map();
    function stash() {
      if (!view?.thread) return;
      const draft = view.busy ? view.pending : view.draft;
      if (!draft?.trim()) {
        unfinished.delete(view.thread.id);
        return;
      }
      unfinished.delete(view.thread.id);
      unfinished.set(view.thread.id, { thread: view.thread, draft });
      if (unfinished.size > LIMIT.keptThreads) unfinished.delete(unfinished.keys().next().value);
    }
    function publish(next) {
      view = next;
      for (const fn of [...listeners]) fn();
    }
    function stop() {
      const old = currentRequest;
      currentRequest = void 0;
      old?.abort();
    }
    function close() {
      stash();
      stop();
      writer = void 0;
      publish(null);
    }
    function base(mode, a) {
      return {
        mode,
        sessionId: a.sessionId,
        messageId: a.messageId,
        originQuestion: a.originQuestion,
        busy: false,
        draft: "",
        error: "",
        notice: "",
        unavailable: archive.unavailable
      };
    }
    function forMessage(sid, mid) {
      const rows = new Map(archive.list(sid).filter((r) => r.messageId === mid).map((r) => [r.id, r]));
      for (const { thread: r } of unfinished.values()) {
        if (r.sessionId === sid && r.messageId === mid && !rows.has(r.id)) rows.set(r.id, r);
      }
      return [...rows.values()].sort((a, b) => b.updated - a.updated);
    }
    function browse(input, draftWriter2) {
      const a = anchorFrom(input);
      if (!a) return;
      stash();
      stop();
      writer = draftWriter2;
      const rows = forMessage(a.sessionId, a.messageId);
      publish({ ...base("list", a), rows });
    }
    function show(thread) {
      const draft = unfinished.get(thread.id)?.draft || "";
      publish({ ...base("detail", thread), thread, draft, notice: draft ? t("draftRestored") : "" });
    }
    function open(input, draftWriter2) {
      const a = anchorFrom(input);
      if (!a?.selection || !a.position) return;
      const same = (r) => r && r.sessionId === a.sessionId && r.messageId === a.messageId && r.position === a.position && r.selection === a.selection;
      if (same(view?.thread)) {
        writer = draftWriter2;
        return;
      }
      stash();
      stop();
      writer = draftWriter2;
      const saved = forMessage(a.sessionId, a.messageId).find(same);
      if (saved) return show(saved);
      show({ ...a, id: makeId(), turns: [], updated: now() });
      void ask(t("defaultQuestion"));
    }
    async function ask(question) {
      const thread = view?.thread;
      if (!thread || currentRequest || typeof question !== "string") return;
      question = question.trim();
      if (!question || question.length > LIMIT.question) return;
      const req = new AbortController();
      currentRequest = req;
      publish({ ...view, busy: true, pending: question, error: "", notice: "" });
      try {
        const answer = await explain(payloadFor(thread, question), req.signal);
        if (currentRequest !== req) return;
        const pair = { question, answer };
        if (!validPair(pair)) throw new Error(t("noAnswer"));
        const next = { ...thread, updated: now(), turns: [...thread.turns, pair].slice(-LIMIT.keptTurns) };
        archive.put(next);
        unfinished.delete(thread.id);
        publish({ ...view, thread: next, draft: "", pending: "", busy: false, notice: t("answerReady"), unavailable: archive.unavailable });
      } catch (err) {
        if (currentRequest === req) publish({
          ...view,
          busy: false,
          pending: "",
          draft: question,
          error: err instanceof Error ? err.message : t("networkError")
        });
      } finally {
        if (currentRequest === req) currentRequest = void 0;
      }
    }
    function cancel() {
      if (!currentRequest) return;
      stop();
      publish({ ...view, busy: false, draft: view.pending, pending: "", notice: t("cancelled") });
    }
    async function quote(index) {
      const thread = view?.thread, pair = thread?.turns[index], write = writer;
      if (!pair || typeof write !== "function") return false;
      try {
        await write(`${t("quoteLabel")}「${thread.selection}」
${pair.question}
${pair.answer}`);
        if (view?.thread?.id === thread.id) publish({ ...view, notice: t("inDraft"), error: "" });
        return true;
      } catch {
        if (view?.thread?.id === thread.id) publish({ ...view, error: t("draftError"), notice: "" });
        return false;
      }
    }
    return {
      t,
      open,
      browse,
      close,
      ask,
      cancel,
      quote,
      getSnapshot: () => view,
      subscribe: (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
      setDraft(draft) {
        if (view && !view.busy) publish({ ...view, draft: draft.slice(0, LIMIT.question), error: "", notice: "" });
      },
      history() {
        if (view) browse(view, writer);
      },
      resume(id) {
        const r = view?.rows?.find((r2) => r2.id === id);
        if (r) {
          stop();
          show(r);
        }
      },
      remove() {
        if (!view?.thread) return;
        stop();
        if (!archive.remove(view.thread)) {
          publish({ ...view, busy: false, error: t("deleteError") });
          return;
        }
        unfinished.delete(view.thread.id);
        const previous = view;
        view = null;
        browse(previous, writer);
      },
      dispose() {
        close();
        unfinished.clear();
        listeners.clear();
      }
    };
  }

  // src/style.css
  var style_default = ".dsha-card { position: fixed; z-index: 40; inset-inline-end: max(1rem, env(safe-area-inset-right)); bottom: max(1rem, env(safe-area-inset-bottom)); width: min(27rem, calc(100vw - 2rem)); max-height: min(46rem, calc(100dvh - 2rem)); box-sizing: border-box; display: flex; flex-direction: column; overflow: auto; overscroll-behavior: contain; isolation: isolate; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; box-shadow: 0 8px 32px var(--dsw-alias-border-l1); font: inherit; font-size: 14px; line-height: 1.5; }\n.dsha-action, .dsha-selection { border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; padding: .18rem .45rem; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: .8rem; line-height: 1.4; cursor: pointer; }\n.dsha-action:hover, .dsha-selection:hover { background: var(--dsw-alias-bg-layer-2); }\n.dsha-action:focus-visible, .dsha-selection:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }\n.dsha-card *, .dsha-card *::before, .dsha-card *::after { box-sizing: border-box; }\n.dsha-card .dsha-head, .dsha-card .dsha-footer { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }\n.dsha-card .dsha-head { padding: .8rem 1rem 0; }\n.dsha-card h2 { font-size: 1.08rem; margin: 0; margin-inline-end: auto; }\n.dsha-card h3 { font-size: .92rem; margin: 0 0 .4rem; overflow-wrap: anywhere; }\n.dsha-card button { font: inherit; font-size: .86em; color: inherit; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; padding: .3rem .6rem; cursor: pointer; line-height: 1.4; }\n.dsha-card button:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }\n.dsha-card button:disabled { opacity: .55; cursor: not-allowed; }\n.dsha-card :focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }\n.dsha-card .dsha-subtitle, .dsha-card .dsha-muted, .dsha-card .dsha-kicker, .dsha-card summary { color: var(--dsw-alias-label-secondary); font-size: .84em; }\n.dsha-card .dsha-subtitle { margin: .3rem 1rem .75rem; }\n.dsha-card .dsha-anchor { margin: 0 1rem; padding: .6rem .75rem; border-inline-start: 3px solid var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-1); border-radius: 4px; overflow: auto; max-height: 25dvh; flex-shrink: 0; }\n.dsha-card blockquote, .dsha-card details p { margin: .2rem 0; white-space: pre-wrap; overflow-wrap: anywhere; }\n.dsha-card summary { cursor: pointer; }\n.dsha-card .dsha-log, .dsha-card .dsha-records { position: relative; min-height: 2rem; max-height: 45dvh; overflow: auto; overscroll-behavior: contain; padding: .75rem 1rem; }\n.dsha-card article + article, .dsha-card article + .dsha-pending { border-top: 1px solid var(--dsw-alias-border-l1); padding-top: .75rem; margin-top: .75rem; }\n.dsha-card .dsha-answer, .dsha-card .dsha-pending { white-space: pre-wrap; overflow-wrap: anywhere; }\n.dsha-card .dsha-link { color: var(--dsw-alias-brand-primary); background: transparent; border: 0; padding-inline: 0; }\n.dsha-card .dsha-form { border-top: 1px solid var(--dsw-alias-border-l1); padding: .65rem 1rem .9rem; }\n.dsha-card label { display: block; font-weight: 600; margin-bottom: .3rem; font-size: .88em; }\n.dsha-card textarea { display: block; width: 100%; resize: vertical; min-height: 2.5rem; max-height: 18dvh; font: inherit; font-size: .94em; color: inherit; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; padding: .4rem .55rem; }\n.dsha-card .dsha-footer { margin-top: .45rem; }\n.dsha-card .dsha-send { margin-inline-start: auto; border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }\n.dsha-card .dsha-danger, .dsha-card .dsha-error { color: var(--dsw-alias-state-error-primary); }\n.dsha-card .dsha-error, .dsha-card .dsha-notice, .dsha-card .dsha-warn { font-size: .9em; margin: .4rem 0; }\n.dsha-card .dsha-warn { margin-inline: 1rem; }\n.dsha-card .dsha-records { max-height: 58dvh; }\n.dsha-card .dsha-records ul { list-style: none; padding: 0; margin: 0; }\n.dsha-card .dsha-row { display: grid; gap: .2rem; width: 100%; text-align: start; padding: .5rem; margin: .4rem 0; }\n.dsha-card .dsha-row strong, .dsha-card .dsha-row span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }\n.dsha-card .dsha-row span { color: var(--dsw-alias-label-secondary); }\n@media (max-width: 36rem) { .dsha-card { inset-inline: .5rem; width: auto; max-height: calc(100dvh - 1rem); bottom: max(.5rem, env(safe-area-inset-bottom)); } }\n";

  // src/panel.js
  function createPanel(React, createPortal, ctl) {
    const h = React.createElement;
    function Button({ children, ...props }) {
      return h("button", { type: "button", ...props }, children);
    }
    function Card({ v, t }) {
      const root = React.useRef(null), title = React.useRef(null), log = React.useRef(null), latest = React.useRef(null);
      const titleId = React.useId(), inputId = React.useId();
      const [confirmDelete, setConfirmDelete] = React.useState(false);
      const thread = v.thread, turns = thread?.turns || [];
      React.useEffect(() => {
        const previous = document.activeElement, node = root.current;
        title.current?.focus({ preventScroll: true });
        return () => {
          if (previous?.isConnected && (node?.contains(document.activeElement) || document.activeElement === document.body)) previous.focus?.({ preventScroll: true });
        };
      }, []);
      React.useEffect(() => {
        setConfirmDelete(false);
      }, [thread?.id]);
      React.useLayoutEffect(() => {
        if (log.current && latest.current) log.current.scrollTop = Math.max(0, latest.current.offsetTop - 8);
      }, [thread?.id, thread?.updated, turns.length, v.busy]);
      return h(
        "section",
        {
          className: "dsha-card",
          ref: root,
          role: "dialog",
          "aria-modal": false,
          "aria-labelledby": titleId,
          onKeyDown(e) {
            if (e.key === "Escape" && !e.nativeEvent?.isComposing) {
              e.preventDefault();
              e.stopPropagation();
              ctl.close();
            }
          }
        },
        h(
          "header",
          { className: "dsha-head" },
          h("h2", { id: titleId, ref: title, tabIndex: -1 }, t("title")),
          v.mode === "detail" && h(Button, { onClick: ctl.history, disabled: v.busy }, t("history")),
          h(Button, { onClick: ctl.close }, t(v.busy ? "stopClose" : "close"))
        ),
        h("p", { className: "dsha-subtitle" }, t("privacyHint")),
        v.unavailable && h("p", { className: "dsha-warn", role: "status" }, t("noStorage")),
        v.mode === "list" ? h(
          "div",
          { className: "dsha-records" },
          h("h3", null, t("recordsTitle")),
          v.rows.length === 0 ? h("p", null, t("noRecords")) : h("ul", null, v.rows.map((r) => h("li", { key: r.id }, h(
            Button,
            { className: "dsha-row", onClick: () => ctl.resume(r.id) },
            h("strong", null, r.selection),
            h("span", null, r.paragraph || r.turns.at(-1)?.question)
          )))),
          h("p", { className: "dsha-muted" }, t("selectHint"))
        ) : h(
          React.Fragment,
          null,
          h(
            "div",
            { className: "dsha-anchor" },
            h("div", { className: "dsha-kicker" }, t("selected")),
            h("blockquote", null, thread.selection),
            h(
              "details",
              { key: thread.id },
              h("summary", null, t("context")),
              h("p", null, thread.paragraph || thread.selection),
              thread.originQuestion && h("p", null, h("b", null, t("originQuestion")), " ", thread.originQuestion),
              thread.reference && h("p", null, h("b", null, t("reference")), " ", thread.reference)
            )
          ),
          h(
            "div",
            { className: "dsha-log", ref: log, "aria-label": t("thread") },
            turns.map((p, i) => h(
              "article",
              { key: `${i}:${p.question.slice(0, 24)}`, ref: !v.busy && i === turns.length - 1 ? latest : void 0 },
              h("h3", null, p.question),
              h("div", { className: "dsha-answer", dir: "auto" }, p.answer),
              h(Button, { className: "dsha-link", onClick: () => {
                void ctl.quote(i);
              } }, t("quoteDraft"))
            )),
            v.busy && h("div", { className: "dsha-pending", ref: latest, role: "status" }, h("strong", null, v.pending), h("p", null, t("thinking")))
          ),
          h(
            "form",
            { className: "dsha-form", onSubmit(e) {
              e.preventDefault();
              e.stopPropagation();
              if (!v.busy) void ctl.ask(v.draft);
            } },
            h("label", { htmlFor: inputId }, t("followup")),
            h("textarea", {
              id: inputId,
              value: v.draft,
              readOnly: v.busy,
              maxLength: LIMIT.question,
              rows: 2,
              placeholder: t("placeholder"),
              onChange: (e) => ctl.setDraft(e.target.value),
              onKeyDown(e) {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.nativeEvent?.isComposing) {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!v.busy) void ctl.ask(v.draft);
                }
              }
            }),
            v.error && h("p", { className: "dsha-error", role: "alert" }, v.error),
            h("div", { className: "dsha-notice", role: "status", "aria-live": "polite" }, v.notice),
            h(
              "div",
              { className: "dsha-footer" },
              !v.busy && (confirmDelete ? h(
                React.Fragment,
                null,
                h(Button, { onClick: ctl.remove, className: "dsha-danger" }, t("confirmDelete")),
                h(Button, { onClick: () => setConfirmDelete(false) }, t("keep"))
              ) : h(Button, { onClick: () => setConfirmDelete(true), className: "dsha-link" }, t("delete"))),
              v.busy ? h(Button, { className: "dsha-send", onClick: ctl.cancel }, t("stop")) : h("button", { className: "dsha-send", type: "submit", disabled: !v.draft.trim() }, t("send"))
            )
          )
        )
      );
    }
    return function AsidePanel({ sessionId, t }) {
      const v = React.useSyncExternalStore(ctl.subscribe, ctl.getSnapshot, () => null);
      React.useEffect(() => () => {
        if (ctl.getSnapshot()?.sessionId === sessionId) ctl.close();
      }, [sessionId]);
      return h(
        React.Fragment,
        null,
        h("style", null, style_default),
        v && v.sessionId === sessionId ? createPortal(h(Card, { v, t }), document.body) : null
      );
    };
  }

  // src/selection.js
  var ID = "dsh-ask-aside";
  var SOURCE = "[data-text-interaction-source]";
  var SEAT = "[data-chat-node-key]";
  var EXCLUDE = '[hidden],[inert],[data-text-interaction-exclude],[data-variant="think"],[data-chat-group-part="reasoning"],[data-turn-process-hidden],button,input,textarea,[contenteditable="true"]';
  var PARAGRAPH = "p,li,pre,blockquote,td,th,dt,dd,h1,h2,h3,h4,h5,h6";
  var element = (node) => node?.nodeType === 1 ? node : node?.parentElement;
  var clip = (s, n) => s.slice(0, n).replace(/[\uD800-\uDBFF]$/u, "");
  function chatArea(node) {
    const flowSelector = "[data-chat-flow]";
    for (let f = node?.closest(flowSelector); f; f = f.parentElement?.closest(flowSelector)) {
      if (f.querySelector(":scope > [data-text-interaction-surface]")) return f;
    }
    return null;
  }
  function currentRange(doc, flow) {
    const selection = doc?.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount !== 1) return null;
    const range = selection.getRangeAt(0);
    const start = element(range.startContainer), end = element(range.endContainer);
    const source = start?.closest(SOURCE);
    if (!source || source !== end?.closest(SOURCE) || start.closest(EXCLUDE) || end.closest(EXCLUDE) || flow && (!flow.contains(source) || chatArea(source) !== flow)) return null;
    const seat = source.closest(SEAT);
    return seat?.dataset.chatFlowKind === "assistant-step" ? { range, source, seat, selection } : null;
  }
  function offsetTo(root, range) {
    const prefix = range.cloneRange();
    prefix.selectNodeContents(root);
    prefix.setEnd(range.startContainer, range.startOffset);
    return prefix.toString().length;
  }
  function readParagraph(text, term, approximateOffset) {
    if (!text || !term) return { paragraph: term };
    const left = text.lastIndexOf(term, approximateOffset), right = text.indexOf(term, approximateOffset);
    const at = left < 0 ? right : right < 0 || approximateOffset - left <= right - approximateOffset ? left : right;
    if (at < 0) return { paragraph: term };
    const from = Math.max(0, Math.min(text.length - LIMIT.paragraph, at - Math.floor((LIMIT.paragraph - term.length) / 2)));
    const before = text.slice(Math.max(0, at - 64), at), after = text.slice(at + term.length, at + term.length + 64);
    return {
      paragraph: clip(text.slice(from), LIMIT.paragraph).replace(/^[\uDC00-\uDFFF]/u, "").trim(),
      needle: before + term + after,
      offsetInNeedle: before.length
    };
  }
  function selectedDetails(hit, projected) {
    const { range, source, seat } = hit;
    const text = (projected ?? hit.selection.toString()).trim();
    if (!text) return null;
    const selection = clip(text, LIMIT.selection);
    const sourceIndex = [...seat.querySelectorAll(SOURCE)].filter((s) => !s.closest(EXCLUDE)).indexOf(source);
    if (sourceIndex < 0) return null;
    const start = offsetTo(source, range);
    const end = start + range.toString().length;
    const position = `${sourceIndex}@${start}:${end}`;
    let block = element(range.startContainer)?.closest(PARAGRAPH);
    if (!block || !source.contains(block) || !block.contains(range.endContainer)) block = null;
    const context = block && !block.querySelector(EXCLUDE) ? readParagraph(block.innerText, selection, offsetTo(block, range)) : { paragraph: selection };
    return { selection, position, sourceIndex, ...context };
  }
  function originQuestion(nodes, locations, node) {
    const keys = locations.getTurn(node.data.turn);
    for (let i = keys.indexOf(node.key) - 1; i >= 0; i--) {
      const n = nodes.get(keys[i]);
      if (n?.visibility !== "visible" || n.kind !== "user" && n.kind !== "steering" || n.data.source?.kind !== "user") continue;
      let result = "";
      for (const b of n.data.content) {
        if (b.type !== "text" || !b.text?.trim()) continue;
        result = clip((result ? `${result}
` : "") + b.text.slice(0, LIMIT.originQuestion), LIMIT.originQuestion);
        if (result.length >= LIMIT.originQuestion - 1) break;
      }
      return result.trim();
    }
    return "";
  }
  var CN = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
  var EN = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  var ORD = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
  var CATEGORY = "(?:方案|方法|选项|思路|对策|策略|做法|路径)";
  var E_CATEGORY = "(?:option|method|approach|alternative|plan|strategy)";
  var choiceLanguage = /方案|方法|选项|思路|对策|策略|做法|路径|\b(?:options?|methods?|approach(?:es)?|alternatives?|plans?|strateg(?:y|ies))\b/iu;
  function ordinal(text) {
    const values = [];
    for (let i = 1; i <= 10; i++) {
      const cn = `(?:${CN[i - 1]}|${i})(?![零一二三四五六七八九十百\\d])`;
      const ref = new RegExp(`第\\s*${cn}\\s*(?:个|种|套|项|条)?\\s*${CATEGORY}|${CATEGORY}\\s*${cn}|\\b(?:${ORD[i - 1]}\\s+${E_CATEGORY}|${E_CATEGORY}\\s+(?:#\\s*)?(?:${i}|${EN[i - 1]}))\\b`, "iu");
      if (ref.test(text)) values.push(i);
    }
    return values.length === 1 ? values[0] : 0;
  }
  function evidence(text, n) {
    const lines = text.split(/\r?\n/u);
    const cn = `(?:${CN[n - 1]}|${n})`;
    const label = new RegExp(`^(?:(?:第\\s*${cn}\\s*(?:个|种|套|项|条)?\\s*${CATEGORY}|${CATEGORY}\\s*${cn})|(?:${ORD[n - 1]}\\s+${E_CATEGORY}|${E_CATEGORY}\\s+(?:#\\s*)?(?:${n}|${EN[n - 1]})))\\s*(?:[：:—–\\-]\\s*(.*)|$)`, "iu");
    const numbered = /^(?:\(([1-9]|10)\)|([1-9]|10)[.)、．]|([一二三四五六七八九十])[、．])\s*(.+)$/u;
    const clean = (s) => s.trim().replace(/^#{1,6}\s+|^[-+*]\s+/u, "").replace(/\*\*|__/gu, "").trim();
    const found = /* @__PURE__ */ new Set();
    let lastNumber = 0, choiceList = false, fenced = false, labelBeforeList = false;
    for (let i = 0; i < lines.length; i++) {
      if (/^\s*(?:```|~~~)/u.test(lines[i])) {
        fenced = !fenced;
        choiceList = false;
        labelBeforeList = false;
        continue;
      }
      const line = clean(lines[i]);
      if (fenced || !line || line.startsWith(">")) continue;
      const item = numbered.exec(line);
      const num = item && (Number(item[1] ?? item[2]) || CN.indexOf(item[3]) + 1);
      if (item) {
        if (num === 1) choiceList = labelBeforeList;
        else if (num !== lastNumber + 1) choiceList = false;
        lastNumber = num;
      } else {
        choiceList = false;
        lastNumber = 0;
      }
      const mark = label.exec(item ? item[4] : line);
      if (mark || choiceList && num === n) {
        let candidate = line;
        if (mark && !mark[1]?.trim()) {
          const next = clean(lines[i + 1] ?? "");
          if (!next || numbered.test(next) || ordinal(next) || /^[>`~#]/u.test(next)) continue;
          candidate += `
${next}`;
        }
        if (!/[<>]|\]\s*[(\[]|^\s*\[[^\]]+\]:/mu.test(candidate)) found.add(clip(candidate, 1e3));
      }
      labelBeforeList = !item && choiceLanguage.test(line) && /[:：]\s*$/.test(line);
    }
    return [...found];
  }
  function ordinalReference(selection, sources) {
    const n = ordinal(selection);
    if (!n) return "";
    for (const text of sources) {
      if (typeof text !== "string") continue;
      const found = evidence(text.slice(-6e3), n);
      if (found.length) return found.length === 1 ? found[0] : "";
    }
    return "";
  }
  function* referenceCandidates(node, details, nodes, locations) {
    const chunks = node.data.blocks.filter((b) => b.kind === "text" && b.text?.trim());
    const current = chunks[details.sourceIndex]?.text;
    if (typeof current !== "string") return;
    const unique = (needle) => {
      const at2 = needle ? current.indexOf(needle) : -1;
      return at2 >= 0 && current.indexOf(needle, at2 + 1) < 0 ? at2 : -1;
    };
    const match = unique(details.needle);
    const at = match >= 0 ? match + details.offsetInNeedle : unique(details.selection);
    if (at < 0) return;
    yield current.slice(Math.max(0, at - 6e3), at);
    for (let i = Math.min(details.sourceIndex, chunks.length) - 1; i >= Math.max(0, details.sourceIndex - 3); i--) yield chunks[i].text.slice(-6e3);
    const turn = node.data.turn;
    let remaining = 6;
    for (let t = turn; t >= Math.max(1, turn - 2) && remaining; t--) {
      const keys = locations.getTurn(t);
      const end = t === turn ? keys.indexOf(node.key) : keys.length;
      for (let i = end - 1; i >= Math.max(0, end - 60) && remaining; i--) {
        const other = nodes.get(keys[i]);
        if (other?.visibility !== "visible") continue;
        let texts;
        if ((other?.kind === "user" || other?.kind === "steering") && other.data.source?.kind === "user") {
          texts = other.data.content.filter((b) => b.type === "text");
        } else if (other?.kind === "assistant-step" && other.data.status === "settled" && other.data.finalNode?.messageId) {
          texts = other.data.blocks.filter((b) => b.kind === "text");
        } else continue;
        remaining--;
        for (const b of texts.slice(-3).reverse()) if (typeof b.text === "string") yield b.text.slice(-6e3);
      }
    }
  }
  function anchorFor(hit, projected, sessionId, nodes, locations, expectedMessage) {
    if (!hit) return null;
    const node = nodes.get(hit.seat.dataset.chatNodeKey);
    const messageId = node?.data?.finalNode?.messageId;
    if (node?.kind !== "assistant-step" || node.visibility !== "visible" || node.data.status !== "settled" || !messageId || expectedMessage && expectedMessage !== messageId) return null;
    const d = selectedDetails(hit, projected);
    if (!d) return null;
    return {
      sessionId,
      messageId,
      selection: d.selection,
      paragraph: d.paragraph,
      position: d.position,
      originQuestion: originQuestion(nodes, locations, node),
      reference: ordinalReference(d.selection, referenceCandidates(node, d, nodes, locations))
    };
  }
  function draftWriter(ctx, sessionId) {
    const binding = ctx.sessions.binding(sessionId);
    return (text) => {
      if (!binding || ctx.sessions.binding(sessionId) !== binding || typeof text !== "string" || !text.trim() || ctx.conversation.input.requestDraftInitialization(binding, { prompt: text, whenDraftExists: "append" }) !== "applied") {
        throw new Error("Aside draft unavailable");
      }
    };
  }
  var getNodes = (snapshot) => snapshot.nodes;
  var getLocations = (snapshot) => snapshot.locations;
  var keepSelection = (event) => {
    if (event.button === 0) event.preventDefault();
  };
  function registerAsideSlots(ctx, React, controller) {
    const h = React.createElement;
    const textSlot = "conversation.chat.text-interaction", messageSlot = "conversation.chat.assistant-actions";
    ctx.slots.inject(textSlot, function* () {
      const targets = /* @__PURE__ */ new WeakMap();
      yield ctx.uiConversation.interactions.register({ id: ID, onInteraction(request) {
        const menu = request.trigger === "contextmenu";
        if (!menu && (request.trigger !== "selection" || ctx.uiConversation.interactions.getSnapshot().some((key) => key !== ID))) return;
        if (!request.hasSelection || !request.readText()) return;
        const hit = currentRange(globalThis.document), flow = chatArea(hit?.source);
        if (!flow) return;
        targets.set(flow, { ...hit, range: hit.range.cloneRange() });
        if (menu) request.preventDefault();
        request.open();
      } });
      yield ctx.slots.register({ name: textSlot, key: ID, locale: ID }, function SelectionAction(props) {
        const { sessionId, useChat, readText, trigger, dismiss, clearSelection, t } = props;
        const nodes = useChat(getNodes), locations = useChat(getLocations);
        return h(
          React.Fragment,
          null,
          h("button", {
            type: "button",
            className: "dsha-selection",
            title: t("actionHint"),
            onPointerDown: keepSelection,
            onClick(event) {
              const button = event.currentTarget, flow = chatArea(button);
              const text = readText(), hit = flow && targets.get(flow);
              const anchor = text && hit && flow.contains(hit.source) && anchorFor(hit, text, sessionId, nodes, locations);
              if (flow) targets.delete(flow);
              if (anchor) {
                controller.open(anchor, draftWriter(ctx, sessionId));
                clearSelection();
              }
              dismiss();
            }
          }, t("askSelection")),
          trigger === "contextmenu" && h("button", {
            type: "button",
            className: "dsha-selection",
            onPointerDown: keepSelection,
            onClick(event) {
              const doc = event.currentTarget.ownerDocument, text = readText();
              if (!text) {
                dismiss();
                return;
              }
              if (!doc.execCommand?.("copy")) void doc.defaultView?.navigator.clipboard?.writeText(text).catch(() => {
              });
              dismiss();
            }
          }, t("copySelection"))
        );
      });
    });
    ctx.slots.inject(messageSlot, () => ctx.slots.register({ name: messageSlot, id: ID, locale: ID }, function MessageAction(props) {
      const { sessionId, messageId, useChat, t } = props;
      const nodes = useChat(getNodes), locations = useChat(getLocations);
      return h("button", {
        type: "button",
        className: "dsha-action",
        title: t("actionHint"),
        "aria-label": t("actionHint"),
        onPointerDown(event) {
          if (event.currentTarget.ownerDocument.getSelection()?.isCollapsed === false) keepSelection(event);
        },
        onClick(event) {
          const button = event.currentTarget, flow = chatArea(button);
          const anchor = flow && anchorFor(currentRange(button.ownerDocument, flow), null, sessionId, nodes, locations, messageId);
          const write = draftWriter(ctx, sessionId);
          if (anchor) controller.open(anchor, write);
          else controller.browse({ sessionId, messageId, selection: "", position: "", paragraph: "", originQuestion: "" }, write);
        }
      }, t("askSelection"));
    }));
  }

  // src/transport.js
  var statusKey = (status) => ({
    400: "invalid",
    401: "unauthorized",
    403: "unauthorized",
    404: "notFound",
    413: "invalid",
    415: "invalid",
    422: "sensitive",
    429: "busyError",
    499: "cancelled",
    504: "timeout"
  })[status] || "modelError";
  function createTransport(base, t, fetchImpl = globalThis.fetch) {
    const url = new URL("api/ask-aside.explain", base);
    return async function explain(payload, signal) {
      let res;
      try {
        res = await fetchImpl(url, {
          method: "POST",
          mode: "same-origin",
          credentials: "same-origin",
          redirect: "error",
          cache: "no-store",
          signal,
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify(payload)
        });
      } catch (err) {
        if (signal.aborted) throw err;
        throw new Error(t("networkError"));
      }
      if (!res.ok) throw new Error(t(statusKey(res.status)));
      let value;
      try {
        value = await res.json();
      } catch {
        throw new Error(t("noAnswer"));
      }
      if (typeof value?.answer !== "string" || !value.answer.trim()) throw new Error(t("noAnswer"));
      return value.answer;
    };
  }

  // src/client.js
  var ID2 = "dsh-ask-aside";
  window.__ModuleLoader__.load({ id: ID2, factory(require2) {
    const React = require2("react");
    const { createPortal } = require2("react-dom");
    return { inject: ["slots", "locale", "sessions", "conversation", "uiConversation"], apply(ctx) {
      ctx.effect(() => ctx.locale.register(ID2, { en: en_default, zh: zh_default }), `${ID2}: dictionaries`);
      const t = ctx.locale.bind(ID2);
      let storage;
      try {
        storage = window.localStorage;
      } catch {
      }
      const scope = new URL(".", document.baseURI).pathname;
      const ctl = createController({ archive: createArchive(storage, scope), explain: createTransport(document.baseURI, t), t });
      ctx.effect(() => () => ctl.dispose(), `${ID2}: cancel and release side-thread requests`);
      registerAsideSlots(ctx, React, ctl);
      const Panel = createPanel(React, createPortal, ctl);
      ctx.slots.inject("conversation.input.overlay", () => ctx.slots.register({ name: "conversation.input.overlay", id: ID2, locale: ID2 }, Panel));
    } };
  } });
})();
