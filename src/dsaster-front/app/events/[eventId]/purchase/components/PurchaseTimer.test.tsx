import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PurchaseTimer } from "@/app/events/[eventId]/purchase/components/PurchaseTimer";

describe("PurchaseTimer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-08T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the remaining time as minutes:seconds and counts down", () => {
    render(
      <PurchaseTimer expiresAt="2026-12-08T12:10:00Z" onExpire={vi.fn()} />,
    );

    expect(screen.getByRole("timer")).toHaveTextContent("10:00");

    act(() => {
      vi.advanceTimersByTime(3_000);
    });

    expect(screen.getByRole("timer")).toHaveTextContent("09:57");
  });

  it("fires onExpire exactly once when the time runs out", () => {
    const onExpire = vi.fn();
    render(
      <PurchaseTimer expiresAt="2026-12-08T12:00:03Z" onExpire={onExpire} />,
    );

    act(() => {
      vi.advanceTimersByTime(5_000);
    });

    expect(onExpire).toHaveBeenCalledTimes(1);
  });
});
