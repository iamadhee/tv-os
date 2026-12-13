import React, { useEffect, useRef, useState } from 'react';
import { CornerDownLeft } from 'lucide-react';
import Picker from './design/Picker.jsx';

export default function LiveKeyboard({ initialField, desktop, request, notify, online }) {
  const [text, setText] = useState('');
  const [field, setField] = useState(initialField);
  const [override, setOverride] = useState('');
  const live = useRef('');
  const queue = useRef(Promise.resolve());
  const composing = useRef(false);
  const version = useRef(0);
  const input = useRef();
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const resize = () =>
      document.documentElement.style.setProperty(
        '--keyboard-inset',
        Math.max(0, innerHeight - viewport.height - viewport.offsetTop) + 'px',
      );
    resize();
    viewport.addEventListener('resize', resize);
    return () => {
      viewport.removeEventListener('resize', resize);
      document.documentElement.style.removeProperty('--keyboard-inset');
    };
  }, []);
  const mode = override || field?.mode || 'text';
  const secret = field?.secret || override === 'password';
  function clear() {
    live.current = '';
    composing.current = false;
    setText('');
  }
  useEffect(() => {
    let stopped = false,
      timer,
      previous;
    async function update() {
      try {
        const hint = await request('input/field' + (desktop ? '?desktop' : ''));
        if (stopped) return;
        if (previous !== undefined && previous !== (hint?.id ?? null)) {
          version.current++;
          clear();
          setOverride('');
        }
        previous = hint?.id ?? null;
        setField(hint);
      } catch {
        /* A transient timeout should not change the layout mid-word. */
      }
      if (!stopped) timer = setTimeout(update, desktop ? 1000 : 450);
    }
    if (online) update();
    else {
      version.current++;
      clear();
    }
    return () => {
      stopped = true;
      clearTimeout(timer);
      version.current++;
    };
  }, [desktop, request, online]);

  function enqueue(path, body) {
    const generation = version.current;
    queue.current = queue.current.then(async () => {
      if (generation !== version.current || !online) return;
      try {
        await request('input/' + path, desktop ? { ...body, target: 'desktop' } : body);
      } catch (error) {
        if (generation !== version.current) return;
        version.current++;
        clear();
        notify(error.message || 'Typing interrupted');
      }
    });
  }
  function change(value) {
    setText(value);
    if (composing.current) return;
    const before = Array.from(live.current);
    const after = Array.from(value);
    let prefix = 0;
    while (prefix < before.length && before[prefix] === after[prefix]) prefix++;
    for (let n = prefix; n < before.length; n++) enqueue('key', { key: 'backspace' });
    if (prefix < after.length) enqueue('type', { text: after.slice(prefix).join('') });
    live.current = value;
  }
  function key(name) {
    if (name === 'backspace' && live.current) change(Array.from(live.current).slice(0, -1).join(''));
    else {
      enqueue('key', { key: name });
      clear();
    }
    input.current.focus();
  }
  const label = desktop ? 'Type on desktop' : 'Type on TV';
  return (
    <>
      <div className="keyboard-hint">
        <span role="status">
          {online
            ? field?.secret
              ? 'Private field'
              : desktop
                ? 'Live · PC keys'
                : 'Live · TV keys'
            : 'Reconnecting…'}
        </span>
        <Picker
          aria-label="Keyboard layout"
          value={override}
          onChange={(event) => {
            setOverride(event.target.value);
          }}
        >
          <option value="">Auto · {field?.mode || 'text'}</option>
          <option value="text">Text</option>
          <option value="numeric">Numbers</option>
          <option value="decimal">Decimal</option>
          <option value="tel">Phone</option>
          <option value="email">Email</option>
          <option value="url">URL</option>
          <option value="password">Private</option>
        </Picker>
      </div>
      <form
        className="remote-link"
        onSubmit={(event) => {
          event.preventDefault();
          if (!composing.current) key('enter');
        }}
      >
        <input
          ref={input}
          data-initial-focus=""
          aria-label={label}
          disabled={!online}
          placeholder={label + '…'}
          type={secret || (!field && !override) ? 'password' : 'text'}
          inputMode={mode === 'password' ? 'text' : mode}
          enterKeyHint={mode === 'search' ? 'search' : 'go'}
          value={text}
          maxLength={500}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          onChange={(event) => change(event.target.value)}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={(event) => {
            composing.current = false;
            change(event.currentTarget.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Backspace' && !text && !composing.current) {
              event.preventDefault();
              key('backspace');
            }
          }}
        />
        <button className="remote-primary" disabled={!online} aria-label="Send Enter">
          <CornerDownLeft size="var(--icon-medium)" />
        </button>
      </form>
      <div className="remote-key-tools">
        {[
          ['tab', 'Tab'],
          ['esc', 'Escape'],
          ['backspace', 'Delete'],
        ].map(([name, title]) => (
          <button key={name} disabled={!online} onClick={() => key(name)}>
            {title}
          </button>
        ))}
      </div>
    </>
  );
}
