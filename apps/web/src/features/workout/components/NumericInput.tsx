import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/utils/cn';
import { parseDuration } from '../session';

interface Props {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  label: string;
  decimal?: boolean;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

/**
 * Text input with a numeric keyboard. Keeps the typed text while focused (so "62." or "0,5"
 * are not reformatted mid-typing) and accepts a comma as the decimal separator.
 */
export function NumericInput({
  value,
  onChange,
  label,
  decimal,
  placeholder,
  className,
  disabled,
}: Props) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value === undefined ? '' : String(value));
  const pattern = decimal ? /^\d*[.,]?\d*$/ : /^\d*$/;
  return (
    <Input
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      autoComplete="off"
      aria-label={label}
      placeholder={placeholder}
      disabled={disabled}
      className={cn('h-11 px-1 text-center text-base tabular-nums', className)}
      value={shown}
      onFocus={(e) => {
        setText(value === undefined ? '' : String(value));
        e.currentTarget.select();
      }}
      onBlur={() => setText(null)}
      onChange={(e) => {
        const t = e.target.value.trim();
        if (!pattern.test(t)) return;
        setText(t);
        const n = Number(t.replace(',', '.'));
        onChange(t === '' || t === '.' || t === ',' || Number.isNaN(n) ? undefined : n);
      }}
    />
  );
}

export function DurationText({
  value,
  onChange,
  label,
  placeholder,
  format,
}: {
  value: number | undefined;
  onChange: (sec: number | undefined) => void;
  label: string;
  placeholder?: string;
  format: (sec: number) => string;
}) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value === undefined ? '' : format(value));
  return (
    <Input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      aria-label={`${label} (minutes:seconds)`}
      placeholder={placeholder ?? 'm:ss'}
      className="h-11 px-1 text-center text-base tabular-nums"
      value={shown}
      onFocus={(e) => {
        setText(value === undefined ? '' : format(value));
        e.currentTarget.select();
      }}
      onBlur={() => setText(null)}
      onChange={(e) => {
        const t = e.target.value;
        if (!/^[\d:]*$/.test(t)) return;
        setText(t);
        onChange(parseDuration(t));
      }}
    />
  );
}
