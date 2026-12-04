import { useId, type ReactNode } from 'react';

const chip =
  'rounded-full border px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer select-none';
const chipOff = 'border-line bg-surface text-ink hover:border-ink-muted';
const chipOn = 'border-petrol bg-petrol text-white';

/** On/off chip for multi-select filters. */
export function ToggleChip({
  pressed,
  onToggle,
  children,
}: {
  pressed: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onToggle}
      className={`${chip} ${pressed ? chipOn : chipOff}`}
    >
      {children}
    </button>
  );
}

interface ChipRadioGroupProps<T extends string | number> {
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Show the legend as text next to the chips instead of only to screen readers. */
  inlineLegend?: boolean;
}

/** Single choice shown as chips; native radio inputs keep keyboard and screen reader support. */
export function ChipRadioGroup<T extends string | number>({
  legend,
  options,
  value,
  onChange,
  inlineLegend = false,
}: ChipRadioGroupProps<T>) {
  const name = useId();
  return (
    <fieldset className={inlineLegend ? 'flex items-center gap-3' : undefined}>
      <legend className={inlineLegend ? 'sr-only' : 'mb-2 text-sm font-medium'}>{legend}</legend>
      {inlineLegend && (
        <span aria-hidden className="text-sm text-ink-muted">
          {legend}
        </span>
      )}
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={`${chip} ${option.value === value ? chipOn : chipOff} has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-petrol`}
          >
            <input
              type="radio"
              name={name}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
