import { describe, expect, it } from "vitest";
import {
  cardCvvError,
  cardDigits,
  cardExpiryError,
  cardNumberError,
} from "@/app/lib/card-validation";

describe("card validation", () => {
  it("strips grouping from the card number", () => {
    expect(cardDigits("4242 4242-4242 4242")).toBe("4242424242424242");
  });

  it.each(["4242 4242 4242 4242", "4000000000000002", "4222222222222"])(
    "accepts the card number %s",
    (value) => expect(cardNumberError(value)).toBe(""),
  );

  it.each(["", "4242", "4242 4242 4242 424x", "1".repeat(20)])(
    "rejects the card number %j",
    (value) => expect(cardNumberError(value)).not.toBe(""),
  );

  it.each(["01/30", "12/27", " 06/29 "])("accepts the expiry %j", (value) =>
    expect(cardExpiryError(value)).toBe(""),
  );

  it.each(["", "13/30", "00/30", "1/30", "12/2030", "1230"])(
    "rejects the expiry %j",
    (value) => expect(cardExpiryError(value)).not.toBe(""),
  );

  it.each(["123", "1234"])("accepts the CVV %s", (value) =>
    expect(cardCvvError(value)).toBe(""),
  );

  it.each(["", "12", "12345", "12a"])("rejects the CVV %j", (value) =>
    expect(cardCvvError(value)).not.toBe(""),
  );
});
