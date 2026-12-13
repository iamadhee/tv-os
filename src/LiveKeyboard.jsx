import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CornerDownLeft,
  Delete,
  Eye,
  EyeOff,
  LockKeyhole,
  X,
} from 'lucide-react';
import Picker from './design/Picker.jsx';
import KeyTarget from './KeyTarget.jsx';

const tools = [
  ['tab', 'Tab'],
  ['esc', 'Esc'],
  ['left', 'Left', ArrowLeft],
  ['right', 'Right', ArrowRight],
  ['backspace', 'Backspace', Delete],
];

const LiveKeyboard = forwardRef(function LiveKeyboard(
  { initialField, desktop, request, online, connected, canDesktop, home, onTarget, close },
  ref,
) {
  const [text, setText] = useState('');
  // A cached status may still describe the previously focused field. Use only
  // its layout until the live check confirms that typing can be visible.
  const [field, setField] = useState(null);
  const [layoutHint, setLayoutHint] = useState(initialField?.mode);
  const [override, setOverride] = useState('');
  const [reveal, setReveal] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const live = useRef('');
  const queue = useRef(Promise.resolve());
  const composing = useRef(false);
  const closing = useRef(false);
  const version = useRef(0);
  const input = useRef();
  const pending = useRef(null);
  const failed = useRef(false);
  // A Tab can move focus before its HTTP acknowledgement arrives. Ignore hints
  // from the old field and keep edits queued behind that deliberate focus move.
  const focusMove = useRef(null);
  const [focusRevision, setFocusRevision] = useState(0);
  React.useLayoutEffect(() => {
    input.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const resize = () => {
      const root = document.documentElement.style;
      root.setProperty(
        '--keyboard-inset',
        Math.max(0, innerHeight - viewport.height - viewport.offsetTop) + 'px',
      );
      root.setProperty('--keyboard-room', viewport.height + 'px');
    };
    resize();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    return () => {
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', resize);
      document.documentElement.style.removeProperty('--keyboard-inset');
      document.documentElement.style.removeProperty('--keyboard-room');
    };
  }, []);
  const mode = override || field?.mode || layoutHint || 'text';
  const secret = field?.secret || override === 'password';
  const hidden = secret || (!field && !override && !reveal);
  function clear() {
    live.current = '';
    composing.current = false;
    setText('');
    setReveal(false);
  }
  useEffect(() => {
    let stopped = false,
      timer,
      previous;
    async function update() {
      try {
        const hint = await request('input/field' + (desktop ? '?desktop' : ''));
        if (stopped || focusMove.current) return;
        const id = hint?.id ?? null;
        if (previous !== undefined && previous !== id) {
          // A TV Home search field may receive focus on the first keystroke.
          if (previous !== null || !home || desktop) {
            version.current++;
            pending.current = null;
            setSending(false);
            clear();
            setOverride('');
          }
        }
        previous = id;
        setLayoutHint(null);
        setField(hint);
      } catch {
        if (!stopped) {
          setField(null);
          setReveal(false);
        }
      }
      if (!stopped && !focusMove.current) timer = setTimeout(update, desktop ? 900 : 450);
    }
    if (online) update();
    else {
      clear();
      setField(null);
      setLayoutHint(null);
      setOverride('');
      setSending(false);
      pending.current = null;
    }
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [desktop, request, online, home, focusRevision]);
  useEffect(
    () => () => {
      version.current++;
      focusMove.current = null;
    },
    [desktop, request, online, home],
  );

  // Don't unmount or retarget the phone keyboard while the last edits are in flight.
  function finish(next) {
    if (closing.current) return;
    if (!sending && !pending.current) {
      next();
      return;
    }
    closing.current = true;
    setFinishing(true);
    queue.current.then(() => {
      closing.current = false;
      setFinishing(false);
      if (!failed.current) next();
    });
  }
  useImperativeHandle(ref, () => ({ finish }));
  function enqueue(path, body) {
    if (!online || closing.current) return;
    failed.current = false;
    setError('');
    const generation = version.current;
    // Combine still-unsent text from fast typing into one request.
    const tail = pending.current;
    if (path === 'type' && tail?.path === 'type' && tail.body.text.length + body.text.length <= 500) {
      tail.body.text += body.text;
      return;
    }
    const job = { path, body };
    if (path === 'key' && body.key === 'tab') {
      focusMove.current = job;
      setField(null);
      setOverride('');
    }
    pending.current = job;
    setSending(true);
    const sent = queue.current.then(async () => {
      if (generation !== version.current) return;
      if (pending.current === job) pending.current = null;
      try {
        await request('input/' + path, desktop ? { ...body, target: 'desktop' } : body);
      } catch (err) {
        if (generation !== version.current) return;
        version.current++;
        failed.current = true;
        pending.current = null;
        setError(
          err.name === 'AbortError'
            ? 'Delivery timed out. Check the field before retrying.'
            : err.message || 'Typing interrupted',
        );
        clear();
      } finally {
        if (focusMove.current && (focusMove.current === job || failed.current)) {
          focusMove.current = null;
          setFocusRevision((value) => value + 1);
        }
      }
    });
    queue.current = sent;
    sent.then(() => {
      if (queue.current === sent) setSending(false);
    });
  }
  function change(value) {
    if (closing.current) return;
    setText(value);
    if (composing.current) return;
    const before = Array.from(live.current),
      after = Array.from(value);
    let prefix = 0;
    while (prefix < before.length && before[prefix] === after[prefix]) prefix++;
    const suffix = after.slice(prefix).join('');
    if (desktop && /[^ -~]/.test(suffix)) {
      setText(live.current);
      setError('Laptop typing supports US English letters, numbers and symbols.');
      return;
    }
    for (let n = prefix; n < before.length; n++) enqueue('key', { key: 'backspace' });
    if (suffix) enqueue('type', { text: suffix });
    live.current = value;
  }
  function key(name) {
    if (composing.current || closing.current) return;
    if (name === 'backspace' && live.current) change(Array.from(live.current).slice(0, -1).join(''));
    else {
      enqueue('key', { key: name });
      clear();
    }
    input.current.focus({ preventScroll: true });
  }
  useEffect(() => {
    const el = input.current;
    const remove = (event) => {
      if (event.inputType === 'deleteContentBackward' && !live.current && !composing.current) {
        event.preventDefault();
        key('backspace');
      }
    };
    el.addEventListener('beforeinput', remove);
    return () => el.removeEventListener('beforeinput', remove);
  });
  const label = desktop ? 'Type on laptop' : 'Type on TV';
  const hint = !connected
    ? 'Reconnecting…'
    : !online
      ? 'TV window closed'
      : finishing
        ? 'Finishing…'
        : sending
          ? 'Sending…'
          : secret
            ? 'Private field'
            : field
              ? 'Live typing'
              : desktop
                ? 'Focus a laptop field'
                : home
                  ? 'Search TV Home'
                  : 'Focus a TV field';
  return (
    <>
      <header>
        <h2 id="remote-panel-heading" className={canDesktop ? 'visually-hidden' : ''}>
          Keyboard
        </h2>
        {canDesktop && (
          <KeyTarget
            desktop={desktop}
            disabled={finishing}
            onSelect={(target) => finish(() => onTarget(target))}
          />
        )}
        <button className="remote-icon" aria-label="Close" onClick={close}>
          <X size="var(--icon-medium)" />
        </button>
      </header>
      <div className="keyboard-hint">
        <span role="status" data-ready={online && !!field}>
          {secret ? <LockKeyhole size="var(--icon-small)" /> : <i />}
          {hint}
        </span>
        <Picker
          aria-label="Keyboard layout"
          value={override}
          restoreFocus={input}
          onChange={(event) => {
            setOverride(event.target.value);
            setReveal(false);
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
          key('enter');
        }}
      >
        <input
          ref={input}
          data-initial-focus=""
          aria-label={label}
          disabled={!online}
          readOnly={finishing}
          placeholder={desktop ? 'Type on laptop…' : 'Type on TV…'}
          type={hidden ? 'password' : 'text'}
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
        {!field && !override && online && (
          <button
            type="button"
            aria-label={reveal ? 'Hide typing' : 'Show typing'}
            className="remote-icon reveal-typing"
            onClick={() => {
              setReveal(!reveal);
              input.current.focus();
            }}
          >
            {reveal ? <EyeOff size="var(--icon-medium)" /> : <Eye size="var(--icon-medium)" />}
          </button>
        )}
        <button className="remote-primary" disabled={!online || finishing} aria-label="Send Enter">
          <CornerDownLeft size="var(--icon-medium)" />
        </button>
      </form>
      {error && (
        <p role="alert" className="keyboard-error">
          {error}
        </p>
      )}
      <div className="remote-key-tools">
        {tools.map(([name, title, Icon]) => (
          <button
            key={name}
            aria-label={title}
            disabled={!online || finishing}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => key(name)}
          >
            {Icon ? <Icon size="var(--icon-medium)" /> : title}
          </button>
        ))}
      </div>
    </>
  );
});
export default LiveKeyboard;
