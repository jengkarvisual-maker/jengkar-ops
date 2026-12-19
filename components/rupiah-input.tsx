"use client";

import { useState, type InputHTMLAttributes } from "react";

import { formatRupiahInput, normalizeRupiahDigits } from "@/lib/currency";

type RupiahInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "defaultValue" | "name" | "onChange" | "type" | "value"
> & {
  allowNegative?: boolean;
  defaultValue?: number | string;
  name?: string;
  onValueChange?: (digits: string) => void;
  value?: number | string;
};

export function RupiahInput({
  allowNegative = false,
  className,
  defaultValue = "",
  name,
  onValueChange,
  value,
  ...props
}: RupiahInputProps) {
  function normalizeValue(nextValue: number | string) {
    const nextDigits = normalizeRupiahDigits(nextValue);
    const isNegative = allowNegative && String(nextValue).trim().startsWith("-");
    return isNegative && nextDigits ? `-${nextDigits}` : nextDigits;
  }

  const [internalDigits, setInternalDigits] = useState(() => normalizeValue(defaultValue));
  const digits = value === undefined ? internalDigits : normalizeValue(value);

  function handleChange(nextValue: string) {
    const nextDigits = normalizeValue(nextValue);
    setInternalDigits(nextDigits);
    onValueChange?.(nextDigits);
  }

  return (
    <>
      {name ? <input disabled={props.disabled} name={name} type="hidden" value={digits} /> : null}
      <input
        {...props}
        className={className}
        inputMode="numeric"
        onChange={(event) => handleChange(event.currentTarget.value)}
        placeholder={props.placeholder ?? "Rp 0"}
        type="text"
        value={formatRupiahInput(digits)}
      />
    </>
  );
}
