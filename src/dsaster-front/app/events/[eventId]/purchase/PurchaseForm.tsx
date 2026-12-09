import { Button, Notice, formatMoney } from "@dsaster/ui";
import type { Event } from "@/api/search";
import { SeatMap } from "@/app/events/[eventId]/purchase/components";
import { useSeats } from "@/app/events/[eventId]/purchase/hooks/useSeats";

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

export default function PurchaseForm({
  event,
  onContinue,
  onSessionExpired,
}: Readonly<PurchaseFormProps>) {
  const seats = useSeats(event.id, onSessionExpired);
  const total = seats.selectedSeats.reduce((sum, seat) => sum + seat.price, 0);

  return (
    <div lang="es" className="w-full">
      <SeatMap
        state={seats.state}
        selectedSeats={seats.selectedSeats}
        onToggle={seats.toggleSeat}
        onRetry={seats.retry}
        disabled={false}
      />

      {seats.reservationError && (
        <Notice tone="danger" className="mb-(--space-4)">
          {seats.reservationError}
        </Notice>
      )}

      <div className="flex items-center justify-between gap-(--space-3) border-t border-line pt-(--space-4)">
        <p className="text-body text-ink-muted">
          {seats.syncing
            ? "Actualizando asientos…"
            : selectionLabel(seats.selectedSeats.length)}
        </p>
        <p className="text-mono-m text-ink">{formatMoney(total, "USD")}</p>
      </div>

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
  );
}
