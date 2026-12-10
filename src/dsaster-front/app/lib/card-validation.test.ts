import { describe, expect, it } from "vitest";
import {
  cardCvvError,
  cardDigits,
  cardExpiryError,
  cardNumberError,
  formatCardNumber,
  formatExpiry,
} from "@/app/lib/card-validation";

const december2026 = new Date(2026, 11, 10);

describe("card validation", () => {
  it("strips grouping from the card number", () => {
    expect(cardDigits("4242 4242-4242 4242")).toBe("4242424242424242");
  });

  it.each([
    ["4242424242424242", "4242 4242 4242 4242"],
    ["4242-4242", "4242 4242"],
    ["424", "424"],
    ["378282246310005", "3782 822463 10005"],
    ["3782822463100059", "3782 822463 10005"],
    ["1".repeat(20), "1111 1111 1111 1111 111"],
  ])("formats the card number %s as %s", (value, formatted) =>
    expect(formatCardNumber(value)).toBe(formatted),
  );

  it.each([
    ["1", false, "1"],
    ["12", false, "12/"],
    ["12", true, "12"],
    ["1230", false, "12/30"],
    ["12/30", false, "12/30"],
    ["4", false, "04/"],
    ["13", false, "01/3"],
    ["0", false, "0"],
    ["12/301", false, "12/30"],
  ])(
    "formats the expiry %j (deleting %s) as %j",
    (value, deleting, formatted) =>
      expect(formatExpiry(value, deleting)).toBe(formatted),
  );

  it.each(["4242 4242 4242 4242", "4000000000000002", "4222222222222"])(
    "accepts the card number %s",
    (value) => expect(cardNumberError(value)).toBe(""),
  );

  it.each(["", "4242", "4242 4242 4242 424x", "1".repeat(20)])(
    "rejects the card number %j",
    (value) => expect(cardNumberError(value)).not.toBe(""),
  );

  it.each(["12/26", "01/30", " 06/29 "])("accepts the expiry %j", (value) =>
    expect(cardExpiryError(value, december2026)).toBe(""),
  );

  it.each(["", "13/30", "00/30", "1/30", "12/2030", "1230"])(
    "rejects the expiry %j",
    (value) => expect(cardExpiryError(value, december2026)).not.toBe(""),
  );

  it.each(["11/26", "12/25"])("rejects the past expiry %s", (value) =>
    expect(cardExpiryError(value, december2026)).toBe(
      "Esta tarjeta ya venció. Usa otra tarjeta.",
    ),
  );

  it("asks for 3 digits, or 4 on American Express", () => {
    expect(cardCvvError("123")).toBe("");
    expect(cardCvvError("1234")).not.toBe("");
    expect(cardCvvError("1234", true)).toBe("");
    expect(cardCvvError("123", true)).toBe(
      "El código de seguridad tiene 4 dígitos.",
    );
  });

  it.each(["", "12", "12345", "12a"])("rejects the CVV %j", (value) =>
    expect(cardCvvError(value)).not.toBe(""),
  );
});
