import type { ReactNode } from "react";
import type { IconType } from "react-icons";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon: IconType;
  /** Classes for the selected segment, e.g. a tone colour */
  activeClass: string;
}

interface SegmentedControlProps<T extends string> {
  /** Accessible name of the group */
  legend: ReactNode;
  /** Radio group name; unique per form */
  name: string;
  value: T;
  options: readonly SegmentOption<T>[];
  onChange: (value: T) => void;
}

/** Two or more mutually exclusive options shown as one segmented bar of radios. */
const SegmentedControl = <T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
}: SegmentedControlProps<T>) => (
  <fieldset>
    <legend className="sr-only">{legend}</legend>
    <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg border border-line bg-sunken p-1">
      {options.map(({ value: optionValue, label, icon: Icon, activeClass }) => (
        <label
          key={optionValue}
          className={`flex h-9 cursor-pointer items-center justify-center gap-2 rounded-md text-sm font-semibold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-accent has-focus-visible:outline-solid ${
            value === optionValue ? activeClass : "text-muted hover:text-ink"
          }`}
        >
          <input
            type="radio"
            name={name}
            value={optionValue}
            checked={value === optionValue}
            onChange={() => onChange(optionValue)}
            className="sr-only"
          />
          <Icon aria-hidden className="h-4 w-4" />
          {label}
        </label>
      ))}
    </div>
  </fieldset>
);

export default SegmentedControl;
