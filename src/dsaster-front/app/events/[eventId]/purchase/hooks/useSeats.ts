import { useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { releaseSeat, reserveSeat } from "@/api/booking";
import {
  getSeatAvailability,
  SeatStatus,
  type GetSeatAvailabilityResult,
  type Seat,
} from "@/app/lib/get-seat-availability";

export type SeatsState =
  { readonly status: "loading" } | GetSeatAvailabilityResult;

export function useSeats(eventId: string, onSessionExpired?: () => void) {
  const [state, setState] = useState<SeatsState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [syncing, setSyncing] = useState(false);
  const [reservationError, setReservationError] = useState<string | null>(null);

  // The ids the server currently holds for this purchase. The diff between this
  // set and the selection decides what to reserve or release next.
  const selectedIdsRef = useRef<ReadonlySet<string>>(selectedIds);
  const heldIdsRef = useRef<ReadonlySet<string>>(new Set());
  const syncingRef = useRef(false);
  const pendingRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    void getSeatAvailability(eventId, controller.signal).then((result) => {
      if (!controller.signal.aborted) setState(result);
    });

    return () => controller.abort();
  }, [eventId, attempt]);

  const seats = state.status === "success" ? state.seats : [];
  const selectedSeats = seats.filter((seat) =>
    selectedIds.has(seat.eventSeatId),
  );

  function toggleSeat(seat: Seat) {
    const current = selectedIdsRef.current;
    const isSelected = current.has(seat.eventSeatId);
    // A seat can be selected only while it is available; a selected seat can
    // always be released (it is this purchase's own hold).
    if (!isSelected && seat.status !== SeatStatus.Available) return;

    const next = new Set(current);
    if (isSelected) next.delete(seat.eventSeatId);
    else next.add(seat.eventSeatId);

    selectedIdsRef.current = next;
    setSelectedIds(next);
    void sync();
  }

  /**
   * Reconciles the selection with what the purchase holds: newly selected seats
   * are reserved, deselected seats are released. Changes made while a sync is in
   * flight are queued and applied afterwards, so rapid selection changes are
   * never lost. After each change the seat status is refreshed.
   */
  async function sync() {
    if (syncingRef.current) {
      pendingRef.current = true;
      return;
    }

    syncingRef.current = true;
    setSyncing(true);
    setReservationError(null);

    try {
      do {
        pendingRef.current = false;
        await syncOnce();
      } while (pendingRef.current);
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }

  async function syncOnce() {
    const next = selectedIdsRef.current;
    const previous = heldIdsRef.current;
    const toReserve = [...next].filter((id) => !previous.has(id));
    const toRelease = [...previous].filter((id) => !next.has(id));
    if (toReserve.length === 0 && toRelease.length === 0) return;

    const reserveResults = await Promise.allSettled(
      toReserve.map((id) => reserveSeat(eventId, id)),
    );
    const releaseResults = await Promise.allSettled(
      toRelease.map((id) => releaseSeat(eventId, id)),
    );

    const confirmed = new Set(previous);
    let sessionExpired = false;

    toReserve.forEach((id, index) => {
      const result = reserveResults[index];
      if (result.status === "fulfilled") confirmed.add(id);
      else if (isSessionExpired(result.reason)) sessionExpired = true;
    });
    toRelease.forEach((id, index) => {
      const result = releaseResults[index];
      if (result.status === "fulfilled") confirmed.delete(id);
      else if (isSessionExpired(result.reason)) sessionExpired = true;
    });
    heldIdsRef.current = confirmed;

    // Refresh the seat status after any change (reservations and releases).
    await refreshSeats();

    const failed =
      reserveResults.some((result) => result.status === "rejected") ||
      releaseResults.some((result) => result.status === "rejected");

    if (sessionExpired) {
      pendingRef.current = false;
      setReservationError("Tu sesión de compra ha expirado.");
      onSessionExpired?.();
    } else if (failed) {
      setReservationError(
        "No se pudieron actualizar tus asientos. Algunos pueden haber dejado de estar disponibles.",
      );
      // Fall back to what the server actually holds so the map stays truthful.
      selectedIdsRef.current = confirmed;
      setSelectedIds(confirmed);
    }
  }

  async function refreshSeats() {
    const result = await getSeatAvailability(
      eventId,
      new AbortController().signal,
    );
    setState(result);
  }

  function retry() {
    setState({ status: "loading" });
    selectedIdsRef.current = new Set();
    setSelectedIds(new Set());
    heldIdsRef.current = new Set();
    setReservationError(null);
    setAttempt((previous) => previous + 1);
  }

  return {
    state,
    selectedSeats,
    syncing,
    reservationError,
    toggleSeat,
    retry,
  };
}

function isSessionExpired(reason: unknown): boolean {
  return isAxiosError(reason) && reason.response?.status === 401;
}
