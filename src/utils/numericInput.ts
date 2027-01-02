export interface SanitizeNumericOptions {
  allowNegative?: boolean;
  allowDecimal?: boolean;
}

export interface FinalizeNumericOptions {
  min?: number;
  max?: number;
  integer?: boolean;
  fallback?: number;
}

/**
 * Strips accidental leading zeros while typing (e.g. "0100" -> "100", "-010" -> "-10")
 * while keeping empty string "", bare "-", and valid decimals like "0." or "0.5".
 */
export function sanitizeNumericTyping(
  raw: string,
  opts: SanitizeNumericOptions = {}
): string {
  const { allowNegative = false, allowDecimal = true } = opts;
  let value = raw.trim().replace(",", ".");

  if (value === "") return "";

  const isNegative = allowNegative && value.startsWith("-");
  if (value.startsWith("-")) {
    value = allowNegative ? value.slice(1) : value.slice(1);
  }
  if (value === "" && isNegative) return "-";

  // Keep only digits and optional single decimal point
  if (allowDecimal) {
    value = value.replace(/[^0-9.]/g, "");
    const dotIndex = value.indexOf(".");
    if (dotIndex !== -1) {
      value =
        value.slice(0, dotIndex + 1) +
        value.slice(dotIndex + 1).replace(/\./g, "");
    }
  } else {
    value = value.replace(/[^0-9]/g, "");
  }

  if (value === "") return isNegative ? "-" : "";

  // Strip redundant leading zeros before another digit (e.g., "0100" -> "100", "00" -> "0")
  if (value.includes(".")) {
    const [intPart, decPart] = value.split(".");
    const cleanInt = intPart.replace(/^0+(?=\d)/, "");
    value = `${cleanInt || "0"}.${decPart}`;
  } else {
    value = value.replace(/^0+(?=\d)/, "");
  }

  return isNegative ? `-${value}` : value;
}

/**
 * Parses and clamps a numeric input string when committing on blur.
 */
export function finalizeNumericValue(
  raw: string,
  opts: FinalizeNumericOptions = {}
): number {
  const { min, max, integer = false, fallback } = opts;
  const trimmed = raw.trim().replace(",", ".");
  const defaultVal =
    fallback !== undefined ? fallback : min !== undefined ? min : 0;

  if (trimmed === "" || trimmed === "-" || trimmed === ".") {
    return defaultVal;
  }

  let parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return defaultVal;
  }

  if (integer) {
    parsed = Math.round(parsed);
  }
  if (min !== undefined && parsed < min) {
    parsed = min;
  }
  if (max !== undefined && parsed > max) {
    parsed = max;
  }
  return parsed;
}
