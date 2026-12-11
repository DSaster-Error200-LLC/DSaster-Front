import { Icon, Notice, formatMoney } from "@dsaster/ui";
import type { SeatsState } from "@/app/events/[eventId]/purchase/hooks/useSeats";
import { assertNever } from "@/app/lib/assert-never";
import { SeatStatus, type Seat } from "@/app/lib/get-seat-availability";
import {
  compareSeats,
  seatCountLabel,
  seatDisplayLabel,
} from "@/app/lib/seat-labels";

interface SeatMapProps {
  readonly state: SeatsState;
  readonly selectedSeats: readonly Seat[];
  readonly heldSeats: readonly Seat[];
  readonly maxSeats: number;
  readonly onToggle: (seat: Seat) => void;
  readonly disabled: boolean;
}

interface SeatStatusStyle {
  readonly label: string;
  readonly dot: string;
  readonly tile: string;
}

const legendStatuses = [
  SeatStatus.Available,
  SeatStatus.Reserved,
  SeatStatus.Sold,
] as const;

// Status is never colour alone: every tile also carries the status word.
function statusStyle(status: SeatStatus): SeatStatusStyle {
  switch (status) {
    case SeatStatus.Available:
      return {
        label: "Disponible",
        dot: "bg-success",
        tile: "border-success bg-success-soft text-success",
      };
    case SeatStatus.Reserved:
      return {
        label: "Reservado",
        dot: "bg-warning",
        tile: "border-warning bg-warning-soft text-warning",
      };
    case SeatStatus.Sold:
      return {
        label: "Vendido",
        dot: "bg-danger",
        tile: "border-danger bg-danger-soft text-danger",
      };
    default:
      assertNever(status);
  }
}

function tileLabel(
  isSelected: boolean,
  isHeld: boolean,
  fallback: string,
): string {
  if (!isSelected) return fallback;
  return isHeld ? "Reservado" : "Elegido";
}

function tileClass(
  isSelected: boolean,
  isHeld: boolean,
  fallback: string,
): string {
  if (!isSelected) return fallback;
  return isHeld
    ? "border-brand bg-brand text-on-brand"
    : "border-ink bg-ink text-surface-000";
}

interface SeatZoneGroup {
  readonly key: string;
  readonly zoneName: string;
  readonly seats: readonly Seat[];
}

function groupSeatsByZone(seats: readonly Seat[]): SeatZoneGroup[] {
  const groups = new Map<string, Seat[]>();
  for (const seat of seats) {
    const zoneName = seat.zoneName?.trim();
    const groupName = zoneName && zoneName.length > 0 ? zoneName : "Sin zona";
    const group = groups.get(groupName);
    if (group) group.push(seat);
    else groups.set(groupName, [seat]);
  }

  return [...groups.entries()]
    .map(([zoneName, zoneSeats]) => ({
      key: zoneName,
      zoneName,
      seats: [...zoneSeats].sort(compareSeats),
    }))
    .sort((a, b) => {
      if (a.zoneName === b.zoneName) return 0;
      if (a.zoneName === "Sin zona") return 1;
      if (b.zoneName === "Sin zona") return -1;
      return a.zoneName.localeCompare(b.zoneName);
    });
}

export function SeatMap({
  state,
  selectedSeats,
  heldSeats,
  maxSeats,
  onToggle,
  disabled,
}: Readonly<SeatMapProps>) {
  const selectedTicketIds = new Set(
    selectedSeats.map((seat) => seat.eventSeatId),
  );
  const heldTicketIds = new Set(heldSeats.map((seat) => seat.eventSeatId));
  const atLimit = selectedSeats.length >= maxSeats;
  const zoneGroups =
    state.status === "success" ? groupSeatsByZone(state.seats) : [];

  function renderSeat(seat: Seat) {
    const style = statusStyle(seat.status);
    const isSelected = selectedTicketIds.has(seat.eventSeatId);
    const isHeld = heldTicketIds.has(seat.eventSeatId);
    const isBlockedByLimit = !isSelected && !isHeld && atLimit;
    const canToggle =
      (seat.status === SeatStatus.Available || isSelected || isHeld) &&
      !isBlockedByLimit;
    const isToggleable = !disabled && canToggle;
    const label = tileLabel(isSelected, isHeld, style.label);
    const seatLabel = seatDisplayLabel(seat);

    return (
      <label
        key={seat.eventSeatId}
        className={`flex cursor-pointer flex-col items-center gap-(--space-1) rounded-(--radius-md) border px-(--space-2) py-(--space-2) text-center transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${tileClass(isSelected, isHeld, style.tile)} ${isToggleable ? "" : "cursor-not-allowed opacity-70"}`}
      >
        <input
          type="checkbox"
          name="seats"
          value={seat.eventSeatId}
          checked={isSelected}
          disabled={!isToggleable}
          aria-label={`${seatLabel}, ${label}, ${formatMoney(seat.price, "USD")}, ${seat.zoneName ?? "sin zona"}`}
          onChange={() => onToggle(seat)}
          className="sr-only"
        />
        {isSelected && isHeld && <Icon name="check" size={14} />}
        <span className="text-mono-m">{seatLabel}</span>
        <span className="text-body-s">{label}</span>
        <span className="text-body-s">{formatMoney(seat.price, "USD")}</span>
      </label>
    );
  }

  return (
    <section
      aria-labelledby="seat-map-heading"
      className="border-b border-line pb-(--space-6)"
    >
      <div>
        <h2 id="seat-map-heading" className="text-heading-m text-ink">
          Asientos disponibles
        </h2>

        {state.status === "loading" && (
          <Notice tone="info" className="mt-(--space-4)">
            Cargando asientos…
          </Notice>
        )}
        {state.status === "success" &&
          (state.seats.length === 0 ? (
            <p className="mt-(--space-4) text-body text-ink-muted">
              No hay asientos para este evento.
            </p>
          ) : (
            <>
              <ul className="mt-(--space-4) flex flex-wrap gap-(--space-4) text-body-s text-ink-muted">
                <li className="flex items-center gap-(--space-2)">
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-(--radius-pill) bg-ink"
                  />
                  Elegido
                </li>
                <li className="flex items-center gap-(--space-2)">
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-(--radius-pill) bg-brand"
                  />
                  Reservado para ti
                </li>
                {legendStatuses.map((status) => {
                  const { dot, label } = statusStyle(status);
                  return (
                    <li
                      key={status}
                      className="flex items-center gap-(--space-2)"
                    >
                      <span
                        aria-hidden="true"
                        className={`size-2.5 rounded-(--radius-pill) ${dot}`}
                      />
                      {label}
                    </li>
                  );
                })}
              </ul>

              <p
                role={atLimit ? "status" : undefined}
                className="mt-(--space-2) text-body-s text-ink-muted"
              >
                {atLimit
                  ? `Has elegido el máximo de ${seatCountLabel(maxSeats)}. Suelta uno para elegir otro.`
                  : `Puedes elegir hasta ${seatCountLabel(maxSeats)}.`}
              </p>

              <div
                role="group"
                aria-labelledby="seat-map-heading"
                className="mt-(--space-4) grid gap-(--space-6)"
              >
                {zoneGroups.map((group, index) => (
                  <section
                    key={group.key}
                    aria-labelledby={`seat-zone-${index}`}
                    className="grid gap-(--space-2)"
                  >
                    <h3
                      id={`seat-zone-${index}`}
                      className="text-label uppercase tracking-[0.08em] text-ink-muted"
                    >
                      {group.zoneName}
                    </h3>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-(--space-3)">
                      {group.seats.map(renderSeat)}
                    </div>
                  </section>
                ))}
              </div>
            </>
          ))}
      </div>
    </section>
  );
}
