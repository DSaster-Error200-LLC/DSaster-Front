import { useEffect, useRef, useState } from "react";
import { Button, Notice } from "@dsaster/ui";
import type { Event } from "@/api/search";
import { TopAlert } from "@/app/components/TopAlert";
import {
  SeatMap,
  SeatSelectionSummary,
  VenueMap,
} from "@/app/events/[eventId]/purchase/components";
import {
  useSeats,
  type SeatsBusy,
  type SeatsState,
} from "@/app/events/[eventId]/purchase/hooks/useSeats";
import { useVenueMap } from "@/app/events/[eventId]/purchase/hooks/useVenueMap";
import type { Seat } from "@/app/lib/get-seat-availability";
import {
  formatSeatList,
  seatCountLabel,
  seatDisplayLabel,
} from "@/app/lib/seat-labels";

interface PurchaseFormProps {
  readonly event: Event;
  readonly onContinue: (total: number, heldSeats: readonly Seat[]) => void;
  readonly onSessionExpired: () => void;
}

function reserveButtonLabel(count: number): string {
  return count === 0
    ? "Reservar asientos"
    : `Reservar ${seatCountLabel(count)}`;
}

function switchButtonLabel(seatNumbers: readonly string[]): string {
  return seatNumbers.length === 0
    ? "Soltar asientos"
    : `Cambiar a ${formatSeatList(seatNumbers)}`;
}

function busyLabel(busy: SeatsBusy): string | null {
  if (busy === "reserving") return "Reservando asientos…";
  if (busy === "switching") return "Cambiando asientos…";
  return null;
}

function actionHelp(hasHeldSeats: boolean, selectionMatchesHeld: boolean) {
  if (!hasHeldSeats) {
    return "Recibirás todos los asientos que elijas o ninguno.";
  }
  if (selectionMatchesHeld) return "Toca otros asientos para cambiar.";
  return "Tus asientos actuales solo se liberan si el cambio funciona.";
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
  const actionRef = useRef<HTMLDivElement>(null);
  const [showScrollToAction, setShowScrollToAction] = useState(false);
  const loadError = seatLoadError(seats.state.status);
  const errorMessage = loadError ?? seats.reservationError;
  const errorAction =
    seats.state.status === "error" ? (
      <Button type="button" variant="secondary" size="sm" onClick={seats.retry}>
        Reintentar
      </Button>
    ) : undefined;

  const showReserve = !seats.hasHeldSeats;
  const showContinue = seats.hasHeldSeats && seats.selectionMatchesHeld;
  const showSwitch = seats.hasHeldSeats && !seats.selectionMatchesHeld;
  const pendingLabel = busyLabel(seats.busy);

  // Show the shortcut only while the action button is below the viewport.
  useEffect(() => {
    function update() {
      const target = actionRef.current;
      if (!target) return;
      setShowScrollToAction(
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
  }, [seats.state, seats.selectedSeats.length, seats.hasHeldSeats]);

  function scrollToAction() {
    actionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }

  return (
    <div lang="es" className="w-full">
      {errorMessage && <TopAlert action={errorAction}>{errorMessage}</TopAlert>}

      {seats.notice && (
        <Notice
          tone="success"
          title={seats.notice.title}
          className="mb-(--space-5)"
        >
          {seats.notice.message}
        </Notice>
      )}

      <div className="grid grid-cols-1 gap-(--space-6) lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <SeatMap
            state={seats.state}
            selectedSeats={seats.selectedSeats}
            heldSeats={seats.heldSeats}
            maxSeats={seats.maxSeats}
            onToggle={seats.toggleSeat}
            disabled={seats.busy !== null}
          />
        </div>

        <aside className="lg:sticky lg:top-(--space-6) lg:self-start">
          <SeatSelectionSummary
            heldSeats={seats.heldSeats}
            selectedSeats={seats.selectedSeats}
            switching={showSwitch}
            total={total}
          />

          <div ref={actionRef} aria-busy={seats.busy !== null}>
            {showReserve && (
              <Button
                type="button"
                size="lg"
                block
                onClick={() => void seats.reserveSelection()}
                disabled={
                  seats.selectedSeats.length === 0 || seats.busy !== null
                }
              >
                {pendingLabel ?? reserveButtonLabel(seats.selectedSeats.length)}
              </Button>
            )}

            {showContinue && (
              <Button
                type="button"
                size="lg"
                block
                iconRight="chevron-right"
                onClick={() => onContinue(total, seats.heldSeats)}
                disabled={seats.busy !== null}
              >
                Continuar al pago
              </Button>
            )}

            {showSwitch && (
              <Button
                type="button"
                size="lg"
                block
                iconRight="chevron-right"
                onClick={() => void seats.switchSelection()}
                disabled={seats.busy !== null}
              >
                {pendingLabel ??
                  switchButtonLabel(
                    seats.selectedSeats.map((seat) => seatDisplayLabel(seat)),
                  )}
              </Button>
            )}

            <p className="mt-(--space-2) text-center text-body-s text-ink-muted">
              {actionHelp(seats.hasHeldSeats, seats.selectionMatchesHeld)}
            </p>
          </div>

          <div className="mt-(--space-5)">
            <VenueMap venueMap={venueMap} />
          </div>
        </aside>
      </div>

      {showScrollToAction && (
        <div className="pointer-events-none fixed inset-x-0 bottom-(--space-4) z-40 flex justify-center px-(--space-4)">
          <Button
            type="button"
            variant="secondary"
            className="pointer-events-auto [&_svg]:rotate-90"
            iconRight="chevron-right"
            onClick={scrollToAction}
          >
            Ir al final
          </Button>
        </div>
      )}
    </div>
  );
}
