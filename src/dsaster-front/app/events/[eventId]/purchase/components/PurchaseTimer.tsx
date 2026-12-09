import { useEffect, useRef, useState } from "react";

interface PurchaseTimerProps {
  /** UTC instant (ISO 8601) when the purchase session ends. */
  readonly expiresAt: string;
  readonly onExpire: () => void;
}

function remainingSeconds(expiresAt: string): number {
  const millis = new Date(expiresAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(millis / 1000));
}

function format(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

/**
 * Counts down to `expiresAt` and renders the remaining time as `mm:ss`. Fires
 * `onExpire` exactly once when the time runs out.
 */
export function PurchaseTimer({
  expiresAt,
  onExpire,
}: Readonly<PurchaseTimerProps>) {
  const [seconds, setSeconds] = useState(() => remainingSeconds(expiresAt));
  const expiredRef = useRef(false);

  useEffect(() => {
    const id = setInterval(() => {
      setSeconds(remainingSeconds(expiresAt));
    }, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  useEffect(() => {
    if (seconds <= 0 && !expiredRef.current) {
      expiredRef.current = true;
      onExpire();
    }
  }, [seconds, onExpire]);

  return (
    <p
      role="timer"
      aria-label="Tiempo restante para completar la compra"
      className="rounded-(--radius-md) border border-line bg-surface-100 px-(--space-3) py-(--space-1) text-mono-m tabular-nums text-ink"
    >
      {format(seconds)}
    </p>
  );
}
