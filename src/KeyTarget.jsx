import React from 'react';
import { Laptop, Tv } from 'lucide-react';

export default function KeyTarget({ desktop, onSelect, disabled = false }) {
  return (
    <div className="target-switch" role="group" aria-label="Send keys to">
      {[
        [false, Tv, 'TV'],
        [true, Laptop, 'Laptop'],
      ].map(([target, Icon, label]) => (
        <button
          type="button"
          key={label}
          disabled={disabled}
          aria-pressed={desktop === target}
          onClick={() => {
            if (target !== desktop) onSelect(target);
          }}
        >
          <Icon size="var(--icon-small)" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
