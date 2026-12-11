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

/** `1 asiento`, `3 asientos`. */
export function seatCountLabel(count: number): string {
  return count === 1 ? "1 asiento" : `${count} asientos`;
}
