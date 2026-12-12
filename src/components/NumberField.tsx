import React, { useEffect, useState } from 'react';

/**
 * A small number box you can type into (as well as using the +/- buttons
 * around it). Commits while typing when the value is valid; on blur, an
 * empty or out-of-range entry snaps back into range.
 */
export const NumberField: React.FC<{
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  label: string;
  className?: string;
}> = ({ value, onChange, min = 0, max = 999, label, className = '' }) => {
  const [text, setText] = useState(String(value));

  useEffect(() => setText(String(value)), [value]);

  const commit = (raw: string, final: boolean) => {
    const n = parseInt(raw, 10);
    if (Number.isNaN(n)) {
      if (final) setText(String(value));
      return;
    }
    const clamped = Math.max(min, Math.min(max, n));
    if (final || clamped === n) {
      if (clamped !== value) onChange(clamped);
      if (final) setText(String(clamped));
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={text}
      onChange={(e) => {
        const v = e.target.value.replace(/[^0-9]/g, '').slice(0, 3);
        setText(v);
        commit(v, false);
      }}
      onBlur={(e) => commit(e.target.value, true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'ArrowUp') (e.preventDefault(), onChange(Math.min(max, value + 1)));
        if (e.key === 'ArrowDown') (e.preventDefault(), onChange(Math.max(min, value - 1)));
      }}
      onFocus={(e) => e.target.select()}
      aria-label={label}
      className={`w-9 text-center text-[13px] font-extrabold font-tabular text-slate-900 bg-transparent rounded-md border border-transparent hover:border-slate-200 focus:border-swa-blue focus:bg-white focus:outline-none ${className}`}
    />
  );
};
