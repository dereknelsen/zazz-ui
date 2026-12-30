"use strict";

/**
 * @fileoverview Reading and writing formatted numbers (`primitives/number-input/number-input.ts`).
 */

import { describe, expect, it } from "vite-plus/test";
import { formatValue, fractionDigits, parseNumber, readFormat } from "./number-input.ts";

const USD = { style: "currency", currency: "USD" } as const;

describe("parseNumber", () => {
  it.each([
    ["$1,234.50", "en", "1234.50"],
    ["1.234,50 €", "de", "1234.50"],
    // both separators say which is which, whatever the locale
    ["1.234,50 €", "en", "1234.50"],
    ["-$3.50", "en", "-3.50"],
    ["$-3.50", "en", "-3.50"],
    ["\u22123.50", "en", "-3.50"],
    ["($3.50)", "en", "-3.50"],
    ["12,5", "de", "12.5"],
    ["12,5", "en", "12.5"],
    ["1,234", "en", "1234"],
    ["1,234", "de", "1.234"],
    ["1.234", "de", "1234"],
    ["1.234", "en", "1.234"],
    ["0,125", "en", "0.125"],
    ["1234,567", "en", "1234.567"],
    ["1,234,567", "en", "1234567"],
    ["12,34,567.8", "en-IN", "1234567.8"],
    ["1\u202f234\u00a0567,89", "fr", "1234567.89"],
    ["1\u2019234.50 CHF", "de-CH", "1234.50"],
    ["١٬٢٣٤٫٥٠", "ar-EG", "1234.50"],
    ["१२.५", "hi", "12.5"],
    [".5", "en", "0.5"],
    ["Rs.500", "en", "500"],
    ["SKU-500", "en", "500"],
    ["500,-", "de", "500"],
    ["25%", "en", "25"],
    ["  7 kg ", "en", "7"],
    ["007", "en", "7"],
  ])("reads %s in %s as %s", (text, locale, value) => {
    expect(parseNumber(text, locale)).toBe(value);
  });

  it.each(["abc", "", "-", "10-20", "10 20", "2024-01-05", "1.2.3.4", "1,23,4", "1e5"])(
    "leaves %j to the browser",
    (text) => {
      expect(parseNumber(text, "en")).toBeNull();
    },
  );

  it("reads with the browser's own marks when the locale is no locale", () => {
    expect(parseNumber("12.5", "en_US")).toBe("12.5");
  });
});

describe("formatValue", () => {
  it("keeps every digit the value has", () => {
    expect(formatValue("1234.5", "en", USD)).toBe("$1,234.50");
    expect(formatValue("19.999", "en", USD)).toBe("$19.999");
    expect(formatValue("0.255", "en", { style: "percent" })).toBe("25.5%");
    expect(formatValue("0.0000001", "en", { style: "decimal" })).toBe("0.0000001");
  });

  it("rounds when a maximum or the compact notation asks", () => {
    expect(formatValue("19.999", "en", { ...USD, maximumFractionDigits: 2 })).toBe("$20.00");
    expect(formatValue("19.5", "en", { ...USD, maximumFractionDigits: 0 })).toBe("$20");
    expect(formatValue("1234567", "en", { style: "decimal", notation: "compact" })).toBe("1.2M");
  });

  it("doesn't put a long number through a float", () => {
    expect(formatValue("12345678901234567890", "en", { style: "decimal" })).toBe(
      "12,345,678,901,234,567,890",
    );
  });
});

describe("fractionDigits", () => {
  it.each([
    ["1", 0],
    ["1.50", 2],
    ["1.5e-3", 4],
    ["1.55e1", 1],
    ["2e3", 0],
  ])("counts %s as %i", (value, digits) => {
    expect(fractionDigits(value)).toBe(digits);
  });
});

describe("readFormat", () => {
  const root = (attributes: Record<string, string>): Element => {
    const el = document.createElement("ui-number-input");
    for (const [key, value] of Object.entries(attributes)) {
      el.setAttribute(`data-number-input-${key}`, value);
    }
    return el;
  };

  it("maps every attribute to Intl's option", () => {
    expect(
      readFormat(
        root({
          format: "currency",
          currency: "EUR",
          "currency-display": "code",
          unit: "kilogram",
          "unit-display": "long",
          "minimum-fraction-digits": "1",
          "maximum-fraction-digits": "3",
          notation: "compact",
          "use-grouping": "min2",
          "sign-display": "always",
        }),
      ),
    ).toEqual({
      style: "currency",
      currency: "EUR",
      currencyDisplay: "code",
      unit: "kilogram",
      unitDisplay: "long",
      minimumFractionDigits: 1,
      maximumFractionDigits: 3,
      notation: "compact",
      useGrouping: "min2",
      signDisplay: "always",
    });
    expect(readFormat(root({ format: "decimal", "use-grouping": "false" }))).toEqual({
      style: "decimal",
      useGrouping: false,
    });
  });

  it("is null without a format", () => {
    expect(readFormat(root({ currency: "EUR" }))).toBeNull();
  });
});
