import { LIMIT } from './state.js';

const ID = 'dsh-ask-aside';
const SOURCE = '[data-text-interaction-source]';
const SEAT = '[data-chat-node-key]';
const EXCLUDE = '[hidden],[inert],[data-text-interaction-exclude],[data-variant="think"],[data-chat-group-part="reasoning"],[data-turn-process-hidden],button,input,textarea,[contenteditable="true"]';
const PARAGRAPH = 'p,li,pre,blockquote,td,th,dt,dd,h1,h2,h3,h4,h5,h6';
const element = node => node?.nodeType === 1 ? node : node?.parentElement;
const clip = (s, n) => s.slice(0, n).replace(/[\uD800-\uDBFF]$/u, '');

function chatArea(node) {
  const flowSelector = '[data-chat-flow]';
  for (let f = node?.closest(flowSelector); f; f = f.parentElement?.closest(flowSelector)) {
    if (f.querySelector(':scope > [data-text-interaction-surface]')) return f;
  }
  return null;
}

export function currentRange(doc, flow) {
  const selection = doc?.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount !== 1) return null;
  const range = selection.getRangeAt(0);
  const start = element(range.startContainer), end = element(range.endContainer);
  const source = start?.closest(SOURCE);
  if (!source || source !== end?.closest(SOURCE) || start.closest(EXCLUDE) || end.closest(EXCLUDE) ||
      (flow && (!flow.contains(source) || chatArea(source) !== flow))) return null;
  const seat = source.closest(SEAT);
  return seat?.dataset.chatFlowKind === 'assistant-step' ? { range, source, seat, selection } : null;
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
  return { paragraph: clip(text.slice(from), LIMIT.paragraph).replace(/^[\uDC00-\uDFFF]/u, '').trim(),
    needle: before + term + after, offsetInNeedle: before.length };
}

export function paragraphWindow(text, term, approximateOffset) {
  return readParagraph(text, term, approximateOffset).paragraph;
}

function selectedDetails(hit, projected) {
  const { range, source, seat } = hit;
  const text = (projected ?? hit.selection.toString()).trim();
  if (!text) return null;
  const selection = clip(text, LIMIT.selection);
  const sourceIndex = [...seat.querySelectorAll(SOURCE)].filter(s => !s.closest(EXCLUDE)).indexOf(source);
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
    if (n?.visibility !== 'visible' || (n.kind !== 'user' && n.kind !== 'steering') || n.data.source?.kind !== 'user') continue;
    let result = '';
    for (const b of n.data.content) {
      if (b.type !== 'text' || !b.text?.trim()) continue;
      result = clip((result ? `${result}\n` : '') + b.text.slice(0, LIMIT.originQuestion), LIMIT.originQuestion);
      if (result.length >= LIMIT.originQuestion - 1) break;
    }
    return result.trim();
  }
  return '';
}

const CN = ['一','二','三','四','五','六','七','八','九','十'];
const EN = ['one','two','three','four','five','six','seven','eight','nine','ten'];
const ORD = ['first','second','third','fourth','fifth','sixth','seventh','eighth','ninth','tenth'];
const CATEGORY = '(?:方案|方法|选项|思路|对策|策略|做法|路径)';
const E_CATEGORY = '(?:option|method|approach|alternative|plan|strategy)';
const choiceLanguage = /方案|方法|选项|思路|对策|策略|做法|路径|\b(?:options?|methods?|approach(?:es)?|alternatives?|plans?|strateg(?:y|ies))\b/iu;
function ordinal(text) {
  const values = [];
  for (let i = 1; i <= 10; i++) {
    const cn = `(?:${CN[i - 1]}|${i})(?![零一二三四五六七八九十百\\d])`;
    const ref = new RegExp(`第\\s*${cn}\\s*(?:个|种|套|项|条)?\\s*${CATEGORY}|${CATEGORY}\\s*${cn}|\\b(?:${ORD[i - 1]}\\s+${E_CATEGORY}|${E_CATEGORY}\\s+(?:#\\s*)?(?:${i}|${EN[i - 1]}))\\b`, 'iu');
    if (ref.test(text)) values.push(i);
  }
  return values.length === 1 ? values[0] : 0;
}

function evidence(text, n) {
  const lines = text.split(/\r?\n/u);
  const cn = `(?:${CN[n - 1]}|${n})`;
  const label = new RegExp(`^(?:(?:第\\s*${cn}\\s*(?:个|种|套|项|条)?\\s*${CATEGORY}|${CATEGORY}\\s*${cn})|(?:${ORD[n - 1]}\\s+${E_CATEGORY}|${E_CATEGORY}\\s+(?:#\\s*)?(?:${n}|${EN[n - 1]})))\\s*(?:[：:—–\\-]\\s*(.*)|$)`, 'iu');
  const numbered = /^(?:\(([1-9]|10)\)|([1-9]|10)[.)、．]|([一二三四五六七八九十])[、．])\s*(.+)$/u;
  const clean = s => s.trim().replace(/^#{1,6}\s+|^[-+*]\s+/u, '').replace(/\*\*|__/gu, '').trim();
  const found = new Set();
  let lastNumber = 0, choiceList = false, fenced = false, labelBeforeList = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*(?:```|~~~)/u.test(lines[i])) { fenced = !fenced; choiceList = false; labelBeforeList = false; continue; }
    const line = clean(lines[i]);
    if (fenced || !line || line.startsWith('>')) continue;
    const item = numbered.exec(line);
    const num = item && (Number(item[1] ?? item[2]) || CN.indexOf(item[3]) + 1);
    if (item) {
      if (num === 1) choiceList = labelBeforeList;
      else if (num !== lastNumber + 1) choiceList = false;
      lastNumber = num;
    } else { choiceList = false; lastNumber = 0; }
    const mark = label.exec(item ? item[4] : line);
    if (mark || (choiceList && num === n)) {
      let candidate = line;
      if (mark && !mark[1]?.trim()) {
        const next = clean(lines[i + 1] ?? '');
        if (!next || numbered.test(next) || ordinal(next) || /^[>`~#]/u.test(next)) continue;
        candidate += `\n${next}`;
      }
      if (!/[<>]|\]\s*[(\[]|^\s*\[[^\]]+\]:/mu.test(candidate)) found.add(clip(candidate, 1000));
    }
    labelBeforeList = !item && choiceLanguage.test(line) && /[:：]\s*$/.test(line);
  }
  return [...found];
}

export function ordinalReference(selection, sources) {
  const n = ordinal(selection);
  if (!n) return '';
  for (const text of sources) {
    if (typeof text !== 'string') continue;
    const found = evidence(text.slice(-6000), n);
    if (found.length) return found.length === 1 ? found[0] : '';
  }
  return '';
}

function* referenceCandidates(node, details, nodes, locations) {
  const chunks = node.data.blocks.filter(b => b.kind === 'text' && b.text?.trim());
  const current = chunks[details.sourceIndex]?.text;
  if (typeof current !== 'string') return;
  const unique = needle => {
    const at = needle ? current.indexOf(needle) : -1;
    return at >= 0 && current.indexOf(needle, at + 1) < 0 ? at : -1;
  };
  const match = unique(details.needle);
  const at = match >= 0 ? match + details.offsetInNeedle : unique(details.selection);
  if (at < 0) return;
  yield current.slice(Math.max(0, at - 6000), at);
  for (let i = Math.min(details.sourceIndex, chunks.length) - 1; i >= Math.max(0, details.sourceIndex - 3); i--) yield chunks[i].text.slice(-6000);
  const turn = node.data.turn;
  let remaining = 6;
  for (let t = turn; t >= Math.max(1, turn - 2) && remaining; t--) {
    const keys = locations.getTurn(t);
    const end = t === turn ? keys.indexOf(node.key) : keys.length;
    for (let i = end - 1; i >= Math.max(0, end - 60) && remaining; i--) {
      const other = nodes.get(keys[i]);
      if (other?.visibility !== 'visible') continue;
      let texts;
      if ((other?.kind === 'user' || other?.kind === 'steering') && other.data.source?.kind === 'user') {
        texts = other.data.content.filter(b => b.type === 'text');
      } else if (other?.kind === 'assistant-step' && other.data.status === 'settled' && other.data.finalNode?.messageId) {
        texts = other.data.blocks.filter(b => b.kind === 'text');
      } else continue;
      remaining--;
      for (const b of texts.slice(-3).reverse()) if (typeof b.text === 'string') yield b.text.slice(-6000);
    }
  }
}

export function anchorFor(hit, projected, sessionId, nodes, locations, expectedMessage) {
  if (!hit) return null;
  const node = nodes.get(hit.seat.dataset.chatNodeKey);
  const messageId = node?.data?.finalNode?.messageId;
  if (node?.kind !== 'assistant-step' || node.visibility !== 'visible' || node.data.status !== 'settled' || !messageId ||
      (expectedMessage && expectedMessage !== messageId)) return null;
  const d = selectedDetails(hit, projected);
  if (!d) return null;
  return { sessionId, messageId, selection: d.selection, paragraph: d.paragraph, position: d.position,
    originQuestion: originQuestion(nodes, locations, node),
    reference: ordinalReference(d.selection, referenceCandidates(node, d, nodes, locations)) };
}

export function draftWriter(ctx, sessionId) {
  const binding = ctx.sessions.binding(sessionId);
  return text => {
    if (!binding || ctx.sessions.binding(sessionId) !== binding || typeof text !== 'string' || !text.trim() ||
        ctx.conversation.input.requestDraftInitialization(binding, { prompt: text, whenDraftExists: 'append' }) !== 'applied') {
      throw new Error('Aside draft unavailable');
    }
  };
}

const getNodes = snapshot => snapshot.nodes;
const getLocations = snapshot => snapshot.locations;
const keepSelection = event => { if (event.button === 0) event.preventDefault(); };
const actionStyle = { color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-layer-1)',
  border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 6, padding: '.18rem .45rem',
  font: 'inherit', fontSize: '.8rem', lineHeight: 1.4, cursor: 'pointer' };

export function registerAsideSlots(ctx, React, controller) {
  const h = React.createElement;
  const textSlot = 'conversation.chat.text-interaction', messageSlot = 'conversation.chat.assistant-actions';
  ctx.slots.inject(textSlot, function* () {
    const targets = new WeakMap();
    yield ctx.uiConversation.interactions.register({ id: ID, onInteraction(request) {
      const menu = request.trigger === 'contextmenu';
      if (!menu && (request.trigger !== 'selection' || ctx.uiConversation.interactions.getSnapshot().some(key => key !== ID))) return;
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
      return h(React.Fragment, null,
        h('button', { type: 'button', className: 'dsha-selection', style: actionStyle, title: t('actionHint'), onPointerDown: keepSelection,
          onClick(event) {
            const button = event.currentTarget, flow = chatArea(button);
            const text = readText(), hit = flow && targets.get(flow);
            const anchor = text && hit && flow.contains(hit.source) && anchorFor(hit, text, sessionId, nodes, locations);
            if (flow) targets.delete(flow);
            if (anchor) { controller.open(anchor, draftWriter(ctx, sessionId)); clearSelection(); }
            dismiss();
          } }, t('askSelection')),
        trigger === 'contextmenu' && h('button', { type: 'button', className: 'dsha-selection', style: actionStyle, onPointerDown: keepSelection,
          onClick(event) {
            const doc = event.currentTarget.ownerDocument, text = readText();
            if (!text) { dismiss(); return; }
            if (!doc.execCommand?.('copy')) void doc.defaultView?.navigator.clipboard?.writeText(text).catch(() => {});
            dismiss();
          } }, t('copySelection')));
    });
  });
  ctx.slots.inject(messageSlot, () => ctx.slots.register({ name: messageSlot, id: ID, locale: ID }, function MessageAction(props) {
    const { sessionId, messageId, useChat, t } = props;
    const nodes = useChat(getNodes), locations = useChat(getLocations);
    return h('button', { type: 'button', className: 'dsha-action', style: actionStyle, title: t('actionHint'), 'aria-label': t('actionHint'),
      onPointerDown(event) { if (event.currentTarget.ownerDocument.getSelection()?.isCollapsed === false) keepSelection(event); },
      onClick(event) {
        const button = event.currentTarget, flow = chatArea(button);
        const anchor = flow && anchorFor(currentRange(button.ownerDocument, flow), null, sessionId, nodes, locations, messageId);
        const write = draftWriter(ctx, sessionId);
        if (anchor) controller.open(anchor, write);
        else controller.browse({ sessionId, messageId, selection: '', position: '', paragraph: '', originQuestion: '' }, write);
      } }, t('askSelection'));
  }));
}
