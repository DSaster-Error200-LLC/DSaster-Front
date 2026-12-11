import Link from "next/link";
import { Icon } from "@dsaster/ui";
import type { Event } from "@/api/search";
import PurchaseForm from "@/app/events/[eventId]/purchase/PurchaseForm";
import { formatEventDate } from "@/app/lib/date";
import type { Seat } from "@/app/lib/get-seat-availability";

interface PurchaseDetailsProps {
  readonly event: Event;
  readonly onContinue: (total: number, heldSeats: readonly Seat[]) => void;
  readonly onSessionExpired: () => void;
}

export default function PurchaseDetails({
  event,
  onContinue,
  onSessionExpired,
}: Readonly<PurchaseDetailsProps>) {
  const { day, month, time } = formatEventDate(event.date);

  return (
    <article className="mx-auto w-full max-w-6xl px-6 py-12">
      <Link
        href={`/events/${event.id}`}
        className="inline-flex items-center gap-2 rounded-(--radius-sm) text-body-s font-medium text-ink-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <Icon name="chevron-left" size={16} />
        Volver al evento
      </Link>

      <h1 className="mt-(--space-5) text-display-l uppercase text-ink">
        Elige tus asientos
      </h1>

      <section
        aria-labelledby="event-summary-heading"
        className="mt-(--space-5) mb-(--space-6) grid gap-(--space-2) border-b border-line pb-(--space-6)"
      >
        <h2
          id="event-summary-heading"
          className="wrap-break-word text-heading-m text-ink"
        >
          {event.name}
        </h2>
        <p className="text-body text-ink-muted">{event.artist}</p>
        <p className="flex items-center gap-(--space-2) text-body text-ink-muted">
          <Icon name="calendar" size={14} />
          <time dateTime={event.date}>
            {day} {month}, {time}
          </time>
        </p>
        <p className="flex items-center gap-(--space-2) text-body font-semibold text-ink">
          <Icon name="map-pin" size={14} />
          {event.venue.name}
        </p>
        <p className="text-body-s text-ink-muted">{event.venue.location}</p>
      </section>

      <PurchaseForm
        key={event.id}
        event={event}
        onContinue={onContinue}
        onSessionExpired={onSessionExpired}
      />
    </article>
  );
}
