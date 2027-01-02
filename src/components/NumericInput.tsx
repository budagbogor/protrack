import React, { useEffect, useRef, useState } from "react";
import { finalizeNumericValue, sanitizeNumericTyping } from "../utils/numericInput";

export interface NumericInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "onChange" | "defaultValue"
  > {
  value: number;
  onValueChange: (next: number) => void;
  fallbackValue?: number;
  integer?: boolean;
  clearZeroOnFocus?: boolean;
}

/**
 * Controlled numeric input that eliminates stuck leading zeros (e.g. "0100"):
 * - Clears standalone "0" on focus so typing immediately starts clean.
 * - Selects existing non-zero values on focus so typing replaces them cleanly.
 * - Allows temporarily emptying the field while editing.
 * - Restores fallback / clamped value cleanly on blur.
 */
export function NumericInput({
  value,
  onValueChange,
  fallbackValue,
  integer = false,
  clearZeroOnFocus = true,
  min,
  max,
  step,
  placeholder,
  onFocus,
  onBlur,
  ...rest
}: NumericInputProps) {
  const numericMin = min !== undefined ? Number(min) : undefined;
  const numericMax = max !== undefined ? Number(max) : undefined;
  const allowNegative = numericMin === undefined || numericMin < 0;
  const allowDecimal = !integer && (step === "any" || (step !== undefined && String(step).includes(".")));
  const resolvedFallback =
    fallbackValue !== undefined
      ? fallbackValue
      : numericMin !== undefined && Number.isFinite(numericMin)
      ? numericMin
      : 0;

  const [text, setText] = useState<string>(() =>
    Number.isFinite(value) ? String(value) : String(resolvedFallback)
  );
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setText(Number.isFinite(value) ? String(value) : String(resolvedFallback));
    }
  }, [value, resolvedFallback]);

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    focusedRef.current = true;
    const inputEl = e.currentTarget;
    if (clearZeroOnFocus && text === "0") {
      setText("");
    } else {
      requestAnimationFrame(() => {
        try {
          inputEl.select();
        } catch {
          // Ignore browsers that disallow select() on number inputs
        }
      });
    }
    onFocus?.(e);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cleaned = sanitizeNumericTyping(e.target.value, {
      allowNegative,
      allowDecimal,
    });
    setText(cleaned);

    if (cleaned === "" || cleaned === "-" || cleaned === ".") {
      onValueChange(resolvedFallback);
      return;
    }

    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed)) return;

    let next = integer ? Math.round(parsed) : parsed;
    if (numericMin !== undefined && Number.isFinite(numericMin) && next < numericMin && next >= 0) {
      // Allow mid-typing intermediate values below min (e.g. typing "1" on the way to "15"),
      // clamping will finalize cleanly on blur.
      onValueChange(next);
      return;
    }
    if (numericMax !== undefined && Number.isFinite(numericMax) && next > numericMax) {
      next = numericMax;
    }
    onValueChange(next);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    focusedRef.current = false;
    const finalized = finalizeNumericValue(text, {
      min: numericMin !== undefined && Number.isFinite(numericMin) ? numericMin : undefined,
      max: numericMax !== undefined && Number.isFinite(numericMax) ? numericMax : undefined,
      integer,
      fallback: resolvedFallback,
    });
    setText(String(finalized));
    onValueChange(finalized);
    onBlur?.(e);
  };

  return (
    <input
      {...rest}
      type="number"
      min={min}
      max={max}
      step={step}
      value={text}
      placeholder={placeholder ?? (clearZeroOnFocus ? "0" : undefined)}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
    />
  );
}
