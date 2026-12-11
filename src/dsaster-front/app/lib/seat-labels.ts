/** Formats seat labels as a Spanish list: `B6, B7 y B8`. */
export function formatSeatList(labels: readonly string[]): string {
  if (labels.length <= 1) return labels[0] ?? "";
  return `${labels.slice(0, -1).join(", ")} y ${labels[labels.length - 1]}`;
}

/**
 * The seat label shown to buyers: the row plus the seat number (`J7`) when the
 * API sends them separately, or the label as-is when it already includes the row.
 */
export function seatDisplayLabel(seat: {
  readonly seatNumber: string;
  readonly row?: string | null;
}): string {
  if (seat.row && !seat.seatNumber.startsWith(seat.row)) {
    return `${seat.row}${seat.seatNumber}`;
  }
  return seat.seatNumber;
}

interface SeatLabelParts {
  readonly hasRow: 0 | 1;
  readonly row: string;
  readonly number: number;
  readonly label: string;
}

function seatLabelParts(label: string): SeatLabelParts {
  const row = /^[A-Za-z]+/.exec(label)?.[0] ?? "";
  const number = Number(/\d+/.exec(label)?.[0] ?? Number.MAX_SAFE_INTEGER);
  return {
    hasRow: row ? 1 : 0,
    row: row.toUpperCase(),
    number,
    label,
  };
}

/**
 * Seats without a row come first. Then rows are ordered alphabetically and
 * seats numerically within each row, so `2, 10, A-2, A-10, B-1` reads naturally.
 */
export function compareSeatLabels(first: string, second: string): number {
  const a = seatLabelParts(first);
  const b = seatLabelParts(second);
  if (a.hasRow !== b.hasRow) return a.hasRow - b.hasRow;
  if (a.row !== b.row) return a.row.localeCompare(b.row);
  if (a.number !== b.number) return a.number - b.number;
  return a.label.localeCompare(b.label);
}

export function compareSeats(
  first: { readonly seatNumber: string; readonly row?: string | null },
  second: { readonly seatNumber: string; readonly row?: string | null },
): number {
  return compareSeatLabels(seatDisplayLabel(first), seatDisplayLabel(second));
}

/** `1 asiento`, `3 asientos`. */
export function seatCountLabel(count: number): string {
  return count === 1 ? "1 asiento" : `${count} asientos`;
}
