import { useEffect, useRef, useState } from "react";
import { Button, formatMoney } from "@dsaster/ui";
import type { Event } from "@/api/search";
import { TopAlert } from "@/app/components/TopAlert";
import { SeatMap } from "@/app/events/[eventId]/purchase/components";
import {
  useSeats,
  type SeatsState,
} from "@/app/events/[eventId]/purchase/hooks/useSeats";
import { useVenueMap } from "@/app/events/[eventId]/purchase/hooks/useVenueMap";

interface PurchaseFormProps {
  readonly event: Event;
  readonly onContinue: () => void;
  readonly onSessionExpired: () => void;
}

function selectionLabel(count: number): string {
  if (count === 0) return "Ningún asiento seleccionado";
  return count === 1
    ? "1 asiento seleccionado"
    : `${count} asientos seleccionados`;
}

function seatLoadError(status: SeatsState["status"]): string | null {
  if (status === "missing") {
    return "No encontramos los asientos de este evento.";
  }
  if (status === "error") {
    return "No se pudieron cargar los asientos. Inténtalo de nuevo.";
  }
  return null;
}

export default function PurchaseForm({
  event,
  onContinue,
  onSessionExpired,
}: Readonly<PurchaseFormProps>) {
  const seats = useSeats(event.id, onSessionExpired);
  const venueMap = useVenueMap(event.venue.id);
  const total = seats.selectedSeats.reduce((sum, seat) => sum + seat.price, 0);
  const continueRef = useRef<HTMLDivElement>(null);
  const [showScrollToContinue, setShowScrollToContinue] = useState(false);
  const loadError = seatLoadError(seats.state.status);
  const errorMessage = loadError ?? seats.reservationError;
  const errorAction =
    seats.state.status === "error" ? (
      <Button type="button" variant="secondary" size="sm" onClick={seats.retry}>
        Reintentar
      </Button>
    ) : undefined;

  // Show the shortcut only while the continue button is below the viewport.
  useEffect(() => {
    function update() {
      const target = continueRef.current;
      if (!target) return;
      setShowScrollToContinue(
        target.getBoundingClientRect().top >= window.innerHeight,
      );
    }

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [seats.state]);

  function scrollToContinue() {
    continueRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }

  return (
    <div lang="es" className="w-full">
      {errorMessage && <TopAlert action={errorAction}>{errorMessage}</TopAlert>}

      <SeatMap
        venueMap={venueMap}
        state={seats.state}
        selectedSeats={seats.selectedSeats}
        onToggle={seats.toggleSeat}
        disabled={false}
      />

      <div className="flex items-center justify-between gap-(--space-3) border-t border-line pt-(--space-4)">
        <p className="text-body text-ink-muted">
          {seats.syncing
            ? "Actualizando asientos…"
            : selectionLabel(seats.selectedSeats.length)}
        </p>
        <p className="text-mono-m text-ink">{formatMoney(total, "USD")}</p>
      </div>

      <div ref={continueRef}>
        <Button
          type="button"
          size="lg"
          block
          className="mt-(--space-4)"
          iconRight="chevron-right"
          onClick={onContinue}
          disabled={seats.selectedSeats.length === 0 || seats.syncing}
        >
          Continuar al pago
        </Button>
      </div>

      {showScrollToContinue && (
        <div className="pointer-events-none fixed inset-x-0 bottom-(--space-4) z-40 flex justify-center px-(--space-4)">
          <Button
            type="button"
            variant="secondary"
            className="pointer-events-auto [&_svg]:rotate-90"
            iconRight="chevron-right"
            onClick={scrollToContinue}
          >
            Ir al final
          </Button>
        </div>
      )}
    </div>
  );
}
