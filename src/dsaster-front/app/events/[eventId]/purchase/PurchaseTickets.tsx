import { Icon } from "@dsaster/ui";
import type { TicketResponse } from "@/api/booking";
import type { Event } from "@/api/search";
import ButtonLink from "@/app/components/ButtonLink";
import { formatEventDate } from "@/app/lib/date";

interface PurchaseTicketsProps {
  readonly event: Event;
  readonly tickets: readonly TicketResponse[];
}

function seatLabel({ row, seatNumber }: TicketResponse): string {
  return row ? `Fila ${row} · Asiento ${seatNumber}` : `Asiento ${seatNumber}`;
}

export default function PurchaseTickets({
  event,
  tickets,
}: Readonly<PurchaseTicketsProps>) {
  const { day, month, time } = formatEventDate(event.date);

  return (
    <article className="mx-auto max-w-xl px-6 py-12">
      <h1 className="text-display-l uppercase text-ink">¡Listo!</h1>
      <p className="mt-3 text-body text-ink-muted">
        {tickets.length === 1
          ? "Tu compra se completó. Esta es tu entrada."
          : `Tu compra se completó. Estas son tus ${tickets.length} entradas.`}
      </p>

      <ul className="mt-8 grid gap-(--space-4)" aria-label="Tus entradas">
        {tickets.map((ticket) => (
          <li
            key={ticket.ticketCode}
            data-theme="paper"
            className="grid gap-(--space-2) rounded-(--radius-md) border border-line bg-surface-000 p-(--space-5) text-ink"
          >
            <h2 className="wrap-break-word text-heading-m">{event.name}</h2>
            <p className="text-body text-ink-muted">{event.artist}</p>
            <p className="flex items-center gap-(--space-2) text-body text-ink-muted">
              <Icon name="calendar" size={14} />
              <time dateTime={event.date}>
                {day} {month}, {time}
              </time>
            </p>
            <p className="flex items-center gap-(--space-2) text-body">
              <Icon name="map-pin" size={14} />
              {event.venue.name}, {event.venue.location}
            </p>
            <p className="text-body font-semibold">{seatLabel(ticket)}</p>
            <p className="border-t border-dashed border-line pt-(--space-2) font-mono text-mono-m break-all">
              {ticket.ticketCode}
            </p>
          </li>
        ))}
      </ul>

      <ButtonLink href="/" variant="secondary" block className="mt-8">
        Volver al inicio
      </ButtonLink>
    </article>
  );
}
