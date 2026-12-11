import { formatMoney } from "@dsaster/ui";
import type { TicketResponse } from "@/api/booking";
import type { Event } from "@/api/search";
import ButtonLink from "@/app/components/ButtonLink";
import { formatEventDate } from "@/app/lib/date";
import type { Seat } from "@/app/lib/get-seat-availability";
import { compareSeatLabels, formatSeatList } from "@/app/lib/seat-labels";

interface PurchaseTicketsProps {
  readonly event: Event;
  readonly tickets: readonly TicketResponse[];
  readonly heldSeats: readonly Seat[];
  readonly total: number;
  readonly cardLast4: string;
  readonly orderId: string;
}

function ticketSeatLabel(
  ticket: TicketResponse,
  heldSeats: readonly Seat[],
): string {
  const held = heldSeatFor(ticket, heldSeats);
  const row = ticket.row ?? held?.row ?? null;
  let label = ticket.seatNumber;
  // The API may send the label with the row ("J7"), only the number ("7"), or
  // a ticket row that is null. Add the row when it is known and missing.
  if (row && !ticket.seatNumber.startsWith(row)) {
    label = `${row}${ticket.seatNumber}`;
  } else if (
    // The selection screen may carry the row inside the seat label ("J7")
    // while the ticket only repeats the number ("7"). Prefer the fuller label.
    held &&
    !/[A-Za-z]/.test(ticket.seatNumber) &&
    /[A-Za-z]/.test(held.seatNumber)
  ) {
    label = held.seatNumber;
  }
  return held?.zoneName ? `${label} · ${held.zoneName}` : label;
}

function heldSeatFor(
  ticket: TicketResponse,
  heldSeats: readonly Seat[],
): Seat | undefined {
  const digits = ticket.seatNumber.replaceAll(/\D/g, "");
  return (
    heldSeats.find((seat) => seat.seatNumber === ticket.seatNumber) ??
    heldSeats.find((seat) => seat.seatNumber.replaceAll(/\D/g, "") === digits)
  );
}

function orderReference(orderId: string): string | null {
  const compact = orderId.replaceAll("-", "").toUpperCase();
  if (compact.length < 8) return null;
  return `ORD-${compact.slice(0, 4)}-${compact.slice(4, 8)}`;
}

export default function PurchaseTickets({
  event,
  tickets,
  heldSeats,
  total,
  cardLast4,
  orderId,
}: Readonly<PurchaseTicketsProps>) {
  const { day, month, time } = formatEventDate(event.date);
  const seats = formatSeatList(
    tickets
      .map((ticket) => ticketSeatLabel(ticket, heldSeats))
      .sort(compareSeatLabels),
  );
  const order = orderReference(orderId);

  return (
    <article className="mx-auto w-full max-w-4xl px-6 py-12 text-center">
      <h1 className="text-balance text-display-l uppercase text-ink sm:text-display-xl">
        ¡Ya estás dentro!
      </h1>
      <p className="mx-auto mt-(--space-3) max-w-2xl text-body text-ink-muted">
        Has pagado{" "}
        <strong className="font-semibold text-ink">
          {formatMoney(total, "USD")}
        </strong>{" "}
        con la tarjeta terminada en{" "}
        <strong className="font-semibold text-ink">{cardLast4}</strong>.
      </p>

      <article
        aria-label="Tus entradas"
        className="relative mx-auto mt-(--space-6) grid w-full max-w-3xl overflow-visible rounded-(--radius-lg) bg-brand text-left text-on-brand md:grid-cols-[minmax(0,1fr)_9.5rem]"
      >
        <div className="p-(--space-5) sm:p-(--space-6)">
          <h2 className="text-balance text-display-l uppercase leading-none">
            {event.name}
          </h2>
          <p className="mt-(--space-2) text-body-s font-semibold opacity-80">
            {event.artist}
          </p>
          <p className="mt-(--space-3) text-body font-semibold">
            {day} {month} · {time} · {event.venue.name}, {event.venue.location}
          </p>

          <div className="mt-(--space-4) flex flex-wrap gap-x-(--space-6) gap-y-(--space-3) border-t border-dashed border-on-brand/40 pt-(--space-4)">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.08em]">
                Asientos
              </p>
              <p className="mt-(--space-1) font-mono text-body font-semibold">
                {seats}
              </p>
            </div>
          </div>
        </div>

        <div className="relative flex flex-col items-center justify-center gap-(--space-4) border-t border-dashed border-on-brand/40 p-(--space-4) text-center md:border-l md:border-t-0">
          <span
            aria-hidden="true"
            className="absolute -left-2.5 -top-2.5 hidden size-5 rounded-full bg-surface-000 md:block"
          />
          <span
            aria-hidden="true"
            className="absolute -bottom-2.5 -left-2.5 hidden size-5 rounded-full bg-surface-000 md:block"
          />
          <span
            aria-hidden="true"
            className="absolute -left-2.5 -top-2.5 size-5 rounded-full bg-surface-000 md:hidden"
          />
          <span
            aria-hidden="true"
            className="absolute -right-2.5 -top-2.5 size-5 rounded-full bg-surface-000 md:hidden"
          />
          {order && (
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.08em]">
                Pedido
              </p>
              <p className="mt-(--space-1) font-mono text-[12px] font-semibold">
                {order}
              </p>
            </div>
          )}
          <div>
            <p className="text-display-numeral leading-none">
              {tickets.length}
            </p>
            <p className="mt-(--space-1) font-mono text-[10px] uppercase tracking-[0.08em]">
              {tickets.length === 1 ? "Entrada" : "Entradas"}
            </p>
          </div>
        </div>
      </article>

      <div className="mt-(--space-5) flex justify-center">
        <ButtonLink href={`/events/${event.id}`} variant="secondary">
          Volver al evento
        </ButtonLink>
      </div>
    </article>
  );
}
