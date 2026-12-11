import { useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { releaseSeat, reserveSeat } from "@/api/booking";
import {
  getSeatAvailability,
  SeatStatus,
  type GetSeatAvailabilityResult,
  type Seat,
} from "@/app/lib/get-seat-availability";
import {
  formatSeatList,
  seatCountLabel,
  seatDisplayLabel,
} from "@/app/lib/seat-labels";

export type SeatsState =
  { readonly status: "loading" } | GetSeatAvailabilityResult;

export interface SeatsNotice {
  readonly title: string;
  readonly message: string;
}

export type SeatsBusy = "reserving" | "switching" | null;

/**
 * BookingService caps a purchase at `Purchase:MaxSeats` (3 by default) and the
 * API does not expose the configured value. Mirroring the default keeps the
 * UI from selecting seats the next reserve call would reject.
 */
export const MAX_SEATS_PER_PURCHASE = 3;

interface BatchFailure {
  readonly id: string;
  readonly reason: unknown;
}

interface BatchResult {
  readonly succeeded: readonly string[];
  readonly failed: readonly BatchFailure[];
}

export function useSeats(eventId: string, onSessionExpired?: () => void) {
  const [state, setState] = useState<SeatsState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [heldIds, setHeldIds] = useState<ReadonlySet<string>>(() => new Set());
  const [maxSeats, setMaxSeats] = useState(MAX_SEATS_PER_PURCHASE);
  const [busy, setBusy] = useState<SeatsBusy>(null);
  const [reservationError, setReservationError] = useState<string | null>(null);
  const [notice, setNotice] = useState<SeatsNotice | null>(null);

  // The ids the buyer has picked and the ids the server currently holds for
  // this purchase. The diff between them decides what a switch must reserve
  // or release.
  const selectedIdsRef = useRef<ReadonlySet<string>>(selectedIds);
  const heldIdsRef = useRef<ReadonlySet<string>>(heldIds);
  const busyRef = useRef(false);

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
  const heldSeats = seats.filter((seat) => heldIds.has(seat.eventSeatId));
  const hasHeldSeats = heldIds.size > 0;
  const selectionMatchesHeld = sameIds(selectedIds, heldIds);

  function toggleSeat(seat: Seat) {
    if (busyRef.current) return;

    const current = selectedIdsRef.current;
    const isSelected = current.has(seat.eventSeatId);
    const isHeld = heldIdsRef.current.has(seat.eventSeatId);
    // A seat can be selected while it is available or when this purchase
    // already holds it; a deselected held seat can be picked back even if the
    // server now reports it as reserved.
    if (!isSelected && !isHeld && seat.status !== SeatStatus.Available) return;
    // The UI disables the remaining seats at the limit; this guard keeps the
    // state correct for keyboard or programmatic activation too.
    if (!isSelected && current.size >= maxSeats) return;

    const next = new Set(current);
    if (isSelected) next.delete(seat.eventSeatId);
    else next.add(seat.eventSeatId);

    commitSelectedIds(next);
    setReservationError(null);
  }

  /**
   * Reserves every picked seat in one batch. The API has no atomic multi-seat
   * call, so when one reservation fails the seats that did succeed are
   * released again: the buyer gets all of them or none of them.
   */
  async function reserveSelection(): Promise<boolean> {
    if (busyRef.current || heldIdsRef.current.size > 0) return false;

    const wanted = [...selectedIdsRef.current];
    if (wanted.length === 0) return false;

    beginBatch("reserving");

    try {
      const reserved = await reserveBatch(wanted);

      if (reserved.failed.length === 0) {
        commitHeldIds(new Set(wanted));
        await refreshSeats();
        setNotice({
          title: holdNoticeTitle(labelsFor(seats, wanted)),
          message:
            "Siguen reservados hasta que termine el tiempo de la parte superior.",
        });
        return true;
      }

      if (hasFailure(reserved.failed, isSessionExpired)) {
        onSessionExpired?.();
        return false;
      }

      // Keep the purchase from holding a partial selection.
      const rollback = await releaseBatch(reserved.succeeded);
      commitHeldIds(new Set(rollback.failed.map(({ id }) => id)));
      await refreshSeats();

      if (hasFailure(reserved.failed, isSeatLimitReached)) {
        // The backend may be configured below our default; trust the number
        // of seats it did accept and trim the selection to it.
        const limit = Math.max(1, reserved.succeeded.length);
        setMaxSeats(limit);
        commitSelectedIds(new Set(wanted.slice(0, limit)));
        setReservationError(seatLimitMessage(limit));
        return false;
      }

      setReservationError(reservationErrorMessage());
      return false;
    } finally {
      endBatch();
    }
  }

  /**
   * Reconciles the current selection with the held seats. New seats are
   * reserved first when the purchase has room; otherwise the seats that are
   * no longer wanted are released first so the batch fits within the limit.
   * If a batch fails, the previous state is restored as far as the API allows.
   */
  async function switchSelection(): Promise<boolean> {
    if (busyRef.current || heldIdsRef.current.size === 0) return false;

    const previous = heldIdsRef.current;
    const next = selectedIdsRef.current;
    if (sameIds(previous, next)) return false;

    const toReserve = [...next].filter((id) => !previous.has(id));
    const toRelease = [...previous].filter((id) => !next.has(id));

    beginBatch("switching");

    try {
      if (toReserve.length === 0) {
        return await releaseSelection(previous, next, toRelease);
      }
      return await applySwitch(previous, next, toReserve, toRelease);
    } finally {
      endBatch();
    }
  }

  async function applySwitch(
    previous: ReadonlySet<string>,
    next: ReadonlySet<string>,
    toReserve: readonly string[],
    toRelease: readonly string[],
  ): Promise<boolean> {
    const canReserveFirst = previous.size + toReserve.length <= maxSeats;
    let baseHeld = new Set(previous);
    let releasedIds: readonly string[] = [];

    if (!canReserveFirst) {
      const released = await releaseBatch(toRelease);

      if (hasFailure(released.failed, isSessionExpired)) {
        onSessionExpired?.();
        return false;
      }

      if (released.failed.length > 0) {
        await restoreAfterFailedRelease(previous, released.succeeded);
        return false;
      }

      releasedIds = released.succeeded;
      baseHeld = new Set([...previous].filter((id) => next.has(id)));
      commitHeldIds(baseHeld);
    }

    const reserved = await reserveBatch(toReserve);

    if (reserved.failed.length === 0) {
      const heldWithNew = new Set([...baseHeld, ...reserved.succeeded]);

      if (canReserveFirst) {
        // The new seats are safe: only now release the ones left behind.
        const released = await releaseBatch(toRelease);
        if (hasFailure(released.failed, isSessionExpired)) {
          onSessionExpired?.();
          return false;
        }
        commitHeldIds(
          new Set(
            [...heldWithNew].filter((id) => !released.succeeded.includes(id)),
          ),
        );
        await refreshSeats();
        if (released.failed.length > 0) {
          setReservationError(switchErrorMessage());
          return false;
        }
        setSwitchNotice(next, released.succeeded);
        return true;
      }

      commitHeldIds(heldWithNew);
      await refreshSeats();
      setSwitchNotice(next, releasedIds);
      return true;
    }

    await restoreAfterFailedReserve(baseHeld, releasedIds, reserved, toReserve);
    return false;
  }

  async function restoreAfterFailedRelease(
    previous: ReadonlySet<string>,
    releasedIds: readonly string[],
  ): Promise<void> {
    const restored = await reserveBatch(releasedIds);
    const heldNow = new Set(previous);
    for (const id of releasedIds) {
      if (!restored.succeeded.includes(id)) heldNow.delete(id);
    }
    commitHeldIds(heldNow);
    await refreshSeats();
    setReservationError(switchErrorMessage());
  }

  async function restoreAfterFailedReserve(
    baseHeld: ReadonlySet<string>,
    releasedIds: readonly string[],
    reserved: BatchResult,
    toReserve: readonly string[],
  ): Promise<void> {
    // Undo the new holds and, when seats were released first, try to get the
    // old ones back so a failed switch does not lose the buyer's seats.
    await releaseBatch(reserved.succeeded);
    let heldNow = baseHeld;
    if (releasedIds.length > 0) {
      const restored = await reserveBatch(releasedIds);
      heldNow = new Set([...baseHeld, ...restored.succeeded]);
    }
    commitHeldIds(heldNow);
    await refreshSeats();

    if (hasFailure(reserved.failed, isSessionExpired)) {
      onSessionExpired?.();
      return;
    }

    if (hasFailure(reserved.failed, isSeatLimitReached)) {
      const limit = Math.max(1, baseHeld.size + reserved.succeeded.length);
      setMaxSeats(limit);
      commitSelectedIds(trimSelection(baseHeld, toReserve, limit));
    }
    setReservationError(switchErrorMessage());
  }

  function setSwitchNotice(
    next: ReadonlySet<string>,
    releasedIds: readonly string[],
  ): void {
    const releasedMessage =
      releasedIds.length > 0
        ? `Hemos liberado ${formatSeatList(labelsFor(seats, releasedIds))}. `
        : "";
    setNotice({
      title: `Cambiado a ${formatSeatList(labelsFor(seats, [...next]))}`,
      message: `${releasedMessage}Tus asientos siguen reservados hasta que termine el tiempo de la parte superior.`,
    });
  }

  async function releaseSelection(
    previous: ReadonlySet<string>,
    next: ReadonlySet<string>,
    toRelease: readonly string[],
  ): Promise<boolean> {
    const released = await releaseBatch(toRelease);

    if (hasFailure(released.failed, isSessionExpired)) {
      onSessionExpired?.();
      return false;
    }

    const stillHeld = new Set(
      [...previous].filter((id) => !released.succeeded.includes(id)),
    );
    commitHeldIds(stillHeld);
    await refreshSeats();

    if (released.failed.length > 0) {
      setReservationError(
        "No se pudieron soltar tus asientos. Inténtalo de nuevo.",
      );
      return false;
    }

    const releasedLabels = labelsFor(seats, released.succeeded);
    setNotice({
      title:
        next.size === 0
          ? "Has soltado tus asientos"
          : `Has soltado ${formatSeatList(releasedLabels)}`,
      message:
        next.size === 0
          ? "Puedes elegir otros asientos cuando quieras."
          : "Los asientos que mantienes siguen reservados hasta que termine el tiempo de la parte superior.",
    });
    return true;
  }

  async function reserveBatch(ids: readonly string[]): Promise<BatchResult> {
    return runSeatCalls(ids, (id) => reserveSeat(eventId, id));
  }

  async function releaseBatch(ids: readonly string[]): Promise<BatchResult> {
    return runSeatCalls(ids, (id) => releaseSeat(eventId, id));
  }

  async function refreshSeats() {
    const result = await getSeatAvailability(
      eventId,
      new AbortController().signal,
    );
    // A refresh failure must not hide the seats the buyer has already picked;
    // the mutation outcome is authoritative for this purchase.
    if (result.status === "success") setState(result);
  }

  function beginBatch(kind: Exclude<SeatsBusy, null>) {
    busyRef.current = true;
    setBusy(kind);
    setReservationError(null);
    setNotice(null);
  }

  function endBatch() {
    busyRef.current = false;
    setBusy(null);
  }

  function commitSelectedIds(next: ReadonlySet<string>) {
    selectedIdsRef.current = next;
    setSelectedIds(next);
  }

  function commitHeldIds(next: ReadonlySet<string>) {
    heldIdsRef.current = next;
    setHeldIds(next);
  }

  function retry() {
    setState({ status: "loading" });
    setReservationError(null);
    setNotice(null);
    setAttempt((previousAttempt) => previousAttempt + 1);
  }

  return {
    state,
    selectedSeats,
    heldSeats,
    hasHeldSeats,
    selectionMatchesHeld,
    maxSeats,
    busy,
    reservationError,
    notice,
    toggleSeat,
    reserveSelection,
    switchSelection,
    retry,
  };
}

function sameIds(
  first: ReadonlySet<string>,
  second: ReadonlySet<string>,
): boolean {
  return first.size === second.size && [...first].every((id) => second.has(id));
}

function summarizeBatch(
  ids: readonly string[],
  results: readonly PromiseSettledResult<unknown>[],
): BatchResult {
  const succeeded: string[] = [];
  const failed: BatchFailure[] = [];

  results.forEach((result, index) => {
    const id = ids[index];
    if (result.status === "fulfilled") succeeded.push(id);
    else failed.push({ id, reason: result.reason });
  });

  return { succeeded, failed };
}

/**
 * Runs one seat mutation at a time and waits for it to finish before starting
 * the next one. BookingService answers SESSION_CONFLICT when two requests change
 * the same purchase at the same time, so a batch must never send them in
 * parallel. A failure does not stop the batch: the caller needs every outcome
 * to decide whether to roll back or restore seats.
 */
async function runSeatCalls(
  ids: readonly string[],
  call: (id: string) => Promise<unknown>,
): Promise<BatchResult> {
  const results: PromiseSettledResult<unknown>[] = [];

  for (const id of ids) {
    try {
      results.push({ status: "fulfilled", value: await call(id) });
    } catch (reason) {
      results.push({ status: "rejected", reason });
    }
  }

  return summarizeBatch(ids, results);
}

function labelsFor(
  seats: readonly Seat[],
  ids: readonly string[],
): readonly string[] {
  return ids.map((id) => seatLabel(seats, id));
}

function seatLabel(seats: readonly Seat[], id: string): string {
  const seat = seats.find((candidate) => candidate.eventSeatId === id);
  return seat ? seatDisplayLabel(seat) : id;
}

function holdNoticeTitle(labels: readonly string[]): string {
  const list = formatSeatList(labels);
  return labels.length === 1
    ? `El asiento ${list} es tuyo`
    : `Los asientos ${list} son tuyos`;
}

function trimSelection(
  held: ReadonlySet<string>,
  added: readonly string[],
  limit: number,
): ReadonlySet<string> {
  const trimmed = new Set(held);
  for (const id of added) {
    if (trimmed.size >= limit) break;
    trimmed.add(id);
  }
  return trimmed;
}

function reservationErrorMessage(): string {
  return "No se pudieron reservar tus asientos. Puede que alguno ya no esté disponible. Inténtalo de nuevo.";
}

function switchErrorMessage(): string {
  return "No se pudo hacer el cambio. Tus asientos actuales siguen reservados siempre que haya sido posible.";
}

function hasFailure(
  failures: readonly BatchFailure[],
  predicate: (reason: unknown) => boolean,
): boolean {
  return failures.some(({ reason }) => predicate(reason));
}

function isSessionExpired(reason: unknown): boolean {
  return isAxiosError(reason) && reason.response?.status === 401;
}

function isSeatLimitReached(reason: unknown): boolean {
  return apiErrorCode(reason) === "SEAT_LIMIT_REACHED";
}

function apiErrorCode(reason: unknown): string | undefined {
  if (!isAxiosError(reason)) return undefined;
  const data: unknown = reason.response?.data;
  if (typeof data !== "object" || data === null) return undefined;
  const statusCode = (data as { statusCode?: unknown }).statusCode;
  return typeof statusCode === "string" ? statusCode : undefined;
}

function seatLimitMessage(limit: number): string {
  return `Has alcanzado el máximo de ${seatCountLabel(limit)} por compra. Suelta uno para elegir otro.`;
}
