// Runs inside the owned TV page. Only return layout hints, never field contents.
export function fieldHint() {
  let el = document.activeElement;
  while (el) {
    const next = el.shadowRoot?.activeElement || el.contentDocument?.activeElement;
    if (!next) break;
    el = next;
  }
  if (!el || !(el.matches('input,textarea,[role=textbox],[role=spinbutton]') || el.isContentEditable))
    return null;
  const type = el.type || 'text';
  if (el.readOnly || el.matches('[aria-readonly=true],[aria-disabled=true],:disabled')) return null;
  if (
    el.matches('input') &&
    !['text', 'password', 'search', 'number', 'tel', 'email', 'url'].includes(type)
  )
    return null;
  const numeric =
    type === 'number' || el.matches('[role=spinbutton]') || ['[0-9]*', '\\d*'].includes(el.pattern);
  const mode =
    el.inputMode || (numeric ? (el.step && Number(el.step) !== 1 ? 'decimal' : 'numeric') : type);
  const doc = el.ownerDocument;
  const index = Array.prototype.indexOf.call(
    doc.querySelectorAll('input,textarea,[contenteditable],[role=textbox],[role=spinbutton]'),
    el,
  );
  return {
    mode: ['numeric', 'decimal', 'tel', 'email', 'url', 'search'].includes(mode) ? mode : 'text',
    secret:
      type === 'password' ||
      /(?:^|\s)(?:one-time-code|current-password|new-password|cc-csc)(?:\s|$)/i.test(
        el.autocomplete || '',
      ),
    id: doc.defaultView.performance.timeOrigin + ':' + index,
  };
}
