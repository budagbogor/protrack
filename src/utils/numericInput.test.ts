import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { finalizeNumericValue, sanitizeNumericTyping } from "./numericInput";

describe("numericInput helpers", () => {
  it("strips accidental leading zeros while preserving empty strings", () => {
    assert.equal(sanitizeNumericTyping("0100"), "100");
    assert.equal(sanitizeNumericTyping("00050"), "50");
    assert.equal(sanitizeNumericTyping("00"), "0");
    assert.equal(sanitizeNumericTyping("0"), "0");
    assert.equal(sanitizeNumericTyping(""), "");
  });

  it("preserves valid decimal prefixes and negative numbers when allowed", () => {
    assert.equal(sanitizeNumericTyping("0.", { allowDecimal: true }), "0.");
    assert.equal(sanitizeNumericTyping("0.5", { allowDecimal: true }), "0.5");
    assert.equal(sanitizeNumericTyping("00.25", { allowDecimal: true }), "0.25");
    assert.equal(sanitizeNumericTyping("-", { allowNegative: true }), "-");
    assert.equal(sanitizeNumericTyping("-05", { allowNegative: true, allowDecimal: false }), "-5");
    assert.equal(sanitizeNumericTyping("-0.25", { allowNegative: true, allowDecimal: true }), "-0.25");
    assert.equal(sanitizeNumericTyping("-5", { allowNegative: false, allowDecimal: false }), "5");
  });

  it("finalizes empty or invalid input to fallback and clamps within min/max", () => {
    assert.equal(finalizeNumericValue("", { fallback: 0, min: 0 }), 0);
    assert.equal(finalizeNumericValue("", { fallback: 100, min: 1 }), 100);
    assert.equal(finalizeNumericValue("-", { fallback: 0, min: -60, max: 120 }), 0);
    assert.equal(finalizeNumericValue("0100", { min: 0, max: 100 }), 100);
    assert.equal(finalizeNumericValue("150", { min: 10, max: 100 }), 100);
    assert.equal(finalizeNumericValue("3.7", { integer: true, min: 1, max: 10 }), 4);
    assert.equal(finalizeNumericValue("0", { min: 1, max: 365 }), 1);
  });
});
