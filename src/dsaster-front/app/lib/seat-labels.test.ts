import { describe, expect, it } from "vitest";
import { compareSeatLabels, seatDisplayLabel } from "@/app/lib/seat-labels";

describe("seatDisplayLabel", () => {
  it("combines the row and the number when they arrive separately", () => {
    expect(seatDisplayLabel({ seatNumber: "7", row: "J" })).toBe("J7");
  });

  it("keeps a label that already includes the row", () => {
    expect(seatDisplayLabel({ seatNumber: "A-1", row: "A" })).toBe("A-1");
    expect(seatDisplayLabel({ seatNumber: "J7", row: null })).toBe("J7");
  });

  it("falls back to the number when the row is unknown", () => {
    expect(seatDisplayLabel({ seatNumber: "7" })).toBe("7");
  });

  it("orders seats without a row first, then by row and number", () => {
    expect(["A-10", "2", "B-1", "A-2", "7"].sort(compareSeatLabels)).toEqual([
      "2",
      "7",
      "A-2",
      "A-10",
      "B-1",
    ]);
  });
});
