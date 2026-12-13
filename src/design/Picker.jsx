import { createPortal } from 'react-dom';
import React, { useState, useId, useRef } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import Dialog from '../Dialog.jsx';

export default function Picker({ 'aria-label': label, children, value, onChange, restoreFocus }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [local, setLocal] = useState();
  const trigger = useRef();
  const options = React.Children.toArray(children).map(({ props }) => {
    const text = React.Children.toArray(props.children).join('');
    return { text, value: String(props.value ?? text) };
  });
  const selected = options.find((o) => o.value === String(value ?? local)) || options[0];
  const visible = options.filter((o) => o.text.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  function close() {
    setOpen(false);
    setQuery('');
    requestAnimationFrame(() =>
      (restoreFocus?.current ?? trigger.current)?.focus({ preventScroll: true }),
    );
  }
  function keys(event) {
    event.stopPropagation();
    const list = [...event.currentTarget.querySelectorAll('input,[role=option]')];
    const index = list.indexOf(event.target);
    let next;
    if (event.key === 'ArrowDown') next = index + 1;
    else if (event.key === 'ArrowUp') next = index - 1;
    else if (event.target.tagName !== 'INPUT' && event.key === 'Home') next = 0;
    else if (event.target.tagName !== 'INPUT' && event.key === 'End') next = list.length - 1;
    else if (event.target.tagName === 'INPUT' && event.key === 'Enter') {
      event.preventDefault();
      list[1]?.click();
      return;
    } else return;
    event.preventDefault();
    list[Math.max(0, Math.min(next, list.length - 1))]?.focus();
  }
  return (
    <>
      <button
        type="button"
        ref={trigger}
        className="picker"
        aria-label={selected?.text && selected.text !== label ? label + ', ' + selected.text : label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <span>{selected?.text || label}</span>
        <ChevronDown size="var(--icon-small)" />
      </button>
      {open &&
        createPortal(
          <Dialog className="picker-sheet" label={id} onClose={close}>
            <div onKeyDown={keys}>
              <header>
                <h2 id={id}>{label}</h2>
                <button type="button" aria-label="Close choices" onClick={close}>
                  <X size="var(--icon-medium)" />
                </button>
              </header>
              {options.length > 8 && (
                <input
                  type="search"
                  placeholder={'Find ' + label.toLowerCase()}
                  aria-label={'Find ' + label}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              )}
              <div role="listbox" aria-labelledby={id}>
                {visible.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    role="option"
                    aria-selected={o === selected}
                    ref={(el) => {
                      if (el && o === selected && !query && !el.closest('dialog').open)
                        el.setAttribute('autofocus', '');
                    }}
                    onClick={() => {
                      setLocal(o.value);
                      onChange({ target: { value: o.value } });
                      close();
                    }}
                  >
                    {o.text}
                    {o === selected && <Check size="var(--icon-medium)" />}
                  </button>
                ))}
                {!visible.length && <p role="status">No matches</p>}
              </div>
            </div>
          </Dialog>,
          document.body,
        )}
    </>
  );
}
