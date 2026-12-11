import { PriceRow } from "@dsaster/ui";
import type { Seat } from "@/app/lib/get-seat-availability";
import { seatDisplayLabel } from "@/app/lib/seat-labels";

interface SeatSelectionSummaryProps {
  readonly heldSeats: readonly Seat[];
  readonly selectedSeats: readonly Seat[];
  readonly switching: boolean;
  readonly total: number;
}

function SeatChips({ seats }: Readonly<{ seats: readonly Seat[] }>) {
  return (
    <ul className="mt-(--space-2) flex flex-wrap gap-(--space-2)">
      {seats.map((seat) => (
        <li
          key={seat.eventSeatId}
          className="rounded-(--radius-pill) border border-line-strong bg-surface-000 px-(--space-3) py-(--space-1) font-mono text-mono-m text-ink"
        >
          {seatDisplayLabel(seat)}
          {seat.zoneName ? ` · ${seat.zoneName}` : ""}
        </li>
      ))}
    </ul>
  );
}

/**
 * Shows what the purchase currently holds and, while the buyer picks different
 * seats, what the next switch would reserve. Prices only ever reflect the
 * current selection so the total matches the action below it.
 */
export function SeatSelectionSummary({
  heldSeats,
  selectedSeats,
  switching,
  total,
}: Readonly<SeatSelectionSummaryProps>) {
  return (
    <section
      aria-labelledby="your-seats-heading"
      className="mb-(--space-5) rounded-(--radius-lg) border border-line bg-surface-100 p-(--space-4)"
    >
      <h2 id="your-seats-heading" className="text-label text-ink">
        Tus asientos
      </h2>

      {heldSeats.length === 0 ? (
        <div className="mt-(--space-3)">
          <p className="text-body text-ink-muted">Nada reservado todavía.</p>
          {selectedSeats.length > 0 && (
            <div className="mt-(--space-3)">
              <p className="text-body-s text-ink-muted">
                Elegidos, sin reservar:
              </p>
              <SeatChips seats={selectedSeats} />
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="mt-(--space-2)">
            {heldSeats.map((seat) => (
              <PriceRow
                key={seat.eventSeatId}
                label={seatDisplayLabel(seat)}
                sublabel={
                  seat.zoneName
                    ? `Reservado para ti · ${seat.zoneName}`
                    : "Reservado para ti"
                }
                amount={seat.price}
                currency="USD"
              />
            ))}
          </div>

          {switching && (
            <div className="mt-(--space-2) border-t border-line pt-(--space-3)">
              <p className="text-body-s text-ink-muted">
                {selectedSeats.length === 0
                  ? "No has elegido asientos para el cambio."
                  : "Cambiando a estos asientos, sin reservar todavía:"}
              </p>
              {selectedSeats.length > 0 && <SeatChips seats={selectedSeats} />}
            </div>
          )}
        </>
      )}

      <div className="mt-(--space-2)">
        <PriceRow
          kind="total"
          label={switching ? "Total nuevo" : "Total"}
          amount={total}
          currency="USD"
        />
      </div>
    </section>
  );
}
