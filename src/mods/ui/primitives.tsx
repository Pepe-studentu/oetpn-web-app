import React from 'react';
import type { ReactNode } from 'react';
import './mod-ui.css';

/**
 * Mod UI primitives.
 *
 * These are the ONLY building blocks a type-mod .ui.tsx file should use to
 * build editors. All spacing, borders, and colors live in mod-ui.css — a mod
 * file composes these components and never writes a style or className.
 *
 * If you need a control that isn't here, add it to this file (and mod-ui.css)
 * rather than styling inline in a mod.
 */

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

/** A labelled form row: label on top, control below. */
export function ModField({ label, hint, children }: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="mod-field">
      <span className="mod-field-label">{label}</span>
      {children}
      {hint && <span className="mod-field-hint">{hint}</span>}
    </div>
  );
}

/** Lay children out horizontally (e.g. min/max side by side). */
export function ModRow({ children }: { children: ReactNode }) {
  return <div className="mod-row">{children}</div>;
}

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

export function ModTextInput({ value, onChange, placeholder, autoFocus }: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  return (
    <input
      className="mod-input"
      type="text"
      value={value ?? ''}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function ModTextArea({ value, onChange, placeholder, rows = 3 }: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <textarea
      className="mod-textarea"
      value={value ?? ''}
      placeholder={placeholder}
      rows={rows}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/**
 * Numeric input. Keeps a local text buffer so partial entries ("-", ".",
 * "-.") are tolerated while typing; commits a parsed number through onChange.
 */
export function ModNumberInput({ value, onChange, integer, placeholder, autoFocus }: {
  value: number;
  onChange: (value: number) => void;
  /** When true, only whole numbers are accepted. */
  integer?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const [text, setText] = React.useState(String(value ?? 0));

  // Resync the buffer if the value changes from outside (undo/redo, etc.)
  React.useEffect(() => {
    const parsed = integer ? parseInt(text, 10) : parseFloat(text);
    if (isNaN(parsed) || parsed !== value) setText(String(value ?? 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const pattern = integer ? /^-?\d*$/ : /^-?\d*\.?\d*$/;

  return (
    <input
      className="mod-input"
      type="text"
      value={text}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onChange={(e) => {
        const v = e.target.value;
        if (v === '' || pattern.test(v)) {
          setText(v);
          if (v === '' || v === '-' || v === '.' || v === '-.') {
            onChange(0);
          } else {
            const parsed = integer ? parseInt(v, 10) : parseFloat(v);
            if (!isNaN(parsed)) onChange(parsed);
          }
        }
      }}
    />
  );
}

export function ModCheckbox({ checked, onChange, label }: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <label className="mod-checkbox-label">
      <input
        type="checkbox"
        checked={!!checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

export function ModSelect<T extends string>({ value, onChange, options }: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <select
      className="mod-select"
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

/** Color picker: a native swatch plus a hex/text field, kept in sync. */
export function ModColorInput({ value, onChange }: {
  value: string;
  onChange: (value: string) => void;
}) {
  const swatch = value && value.startsWith('#') ? value : '#000000';
  return (
    <div className="mod-color">
      <input
        type="color"
        value={swatch}
        onChange={(e) => onChange(e.target.value)}
      />
      <input
        className="mod-input"
        type="text"
        value={value ?? ''}
        placeholder="#000000 or hsl(...)"
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

/** A 0..1 (or custom range) slider with a live value readout. */
export function ModSlider({ value, onChange, min = 0, max = 1, step = 0.01, formatValue }: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Format the readout (default: percent for a 0..1 range, else the number). */
  formatValue?: (value: number) => string;
}) {
  const fmt = formatValue ?? ((v: number) =>
    min === 0 && max === 1 ? `${Math.round(v * 100)}%` : String(v));
  return (
    <div className="mod-slider">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
      <span className="mod-slider-value">{fmt(value)}</span>
    </div>
  );
}

/**
 * Editable list of short string "chips" — used for pools (string randomizer
 * pool, car target pool, etc.).
 */
export function ModChipList({ items, onChange, placeholder, addLabel = 'Add' }: {
  items: string[];
  onChange: (items: string[]) => void;
  placeholder?: string;
  addLabel?: string;
}) {
  const [draft, setDraft] = React.useState('');
  const add = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onChange([...items, trimmed]);
    setDraft('');
  };
  return (
    <div className="mod-chiplist">
      <div className="mod-chips">
        {items.length === 0 && <span className="mod-chip-empty">empty</span>}
        {items.map((item, idx) => (
          <span key={`${item}-${idx}`} className="mod-chip">
            {item}
            <button
              type="button"
              className="mod-chip-remove"
              onClick={() => onChange(items.filter((_, i) => i !== idx))}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="mod-chip-add">
        <input
          className="mod-input"
          type="text"
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="mod-btn" onClick={add} disabled={!draft.trim()}>
          {addLabel}
        </button>
      </div>
    </div>
  );
}
