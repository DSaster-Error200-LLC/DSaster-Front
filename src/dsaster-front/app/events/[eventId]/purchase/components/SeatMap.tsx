import { Icon, Notice, formatMoney } from "@dsaster/ui";
import type { SeatsState } from "@/app/events/[eventId]/purchase/hooks/useSeats";
import type { VenueMapState } from "@/app/events/[eventId]/purchase/hooks/useVenueMap";
import { assertNever } from "@/app/lib/assert-never";
import { SeatStatus, type Seat } from "@/app/lib/get-seat-availability";
import { seatCountLabel } from "@/app/lib/seat-labels";

interface SeatMapProps {
  readonly venueMap: VenueMapState;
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

export function SeatMap({
  venueMap,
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

  return (
    <section
      aria-labelledby="seat-map-heading"
      className="mb-(--space-6) grid grid-cols-1 gap-(--space-6) border-b border-line pb-(--space-6) lg:grid-cols-2"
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
                className="mt-(--space-4) grid grid-cols-4 gap-(--space-3)"
              >
                {state.seats.map((seat) => {
                  const style = statusStyle(seat.status);
                  const isSelected = selectedTicketIds.has(seat.eventSeatId);
                  const isHeld = heldTicketIds.has(seat.eventSeatId);
                  const isBlockedByLimit = !isSelected && !isHeld && atLimit;
                  const canToggle =
                    (seat.status === SeatStatus.Available ||
                      isSelected ||
                      isHeld) &&
                    !isBlockedByLimit;
                  const isToggleable = !disabled && canToggle;
                  const label = tileLabel(isSelected, isHeld, style.label);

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
                        aria-label={`${seat.seatNumber}, ${label}, ${formatMoney(seat.price, "USD")}`}
                        onChange={() => onToggle(seat)}
                        className="sr-only"
                      />
                      {isSelected && isHeld && <Icon name="check" size={14} />}
                      <span className="text-mono-m">{seat.seatNumber}</span>
                      <span className="text-body-s">{label}</span>
                      <span className="text-body-s">
                        {formatMoney(seat.price, "USD")}
                      </span>
                    </label>
                  );
                })}
              </div>
            </>
          ))}
      </div>

      {venueMap.status === "loading" && (
        <Notice tone="info" className="self-start">
          Cargando mapa del recinto…
        </Notice>
      )}
      {venueMap.status === "error" && (
        <Notice tone="danger" className="self-start">
          No se pudo cargar el mapa del recinto.
        </Notice>
      )}
      {venueMap.status === "idle" && (
        <Notice tone="info" className="self-start">
          Este recinto no tiene un mapa disponible.
        </Notice>
      )}
      {venueMap.status === "success" && (
        <figure className="self-start overflow-hidden rounded-lg border border-line bg-surface-100 p-(--space-4)">
          <figcaption className="mb-(--space-3) text-label text-ink">
            Mapa del recinto
          </figcaption>
          <svg
            role="img"
            aria-label="Mapa del recinto con escenario, zonas y asientos"
            viewBox="0 0 1000 1000"
            className="h-auto w-full"
          >
            <rect
              width="1000"
              height="1000"
              rx="24"
              fill="var(--surface-000)"
            />
            <polygon
              points={venueMap.map.stage.outline
                .map(({ x, y }) => `${x * 1000},${y * 1000}`)
                .join(" ")}
              fill="var(--surface-200)"
              stroke="var(--brand)"
              strokeWidth="8"
              strokeLinejoin="round"
            />
            {venueMap.map.zones.map((zone) => (
              <polygon
                key={zone.id}
                points={zone.outline
                  .map(({ x, y }) => `${x * 1000},${y * 1000}`)
                  .join(" ")}
                fill="var(--accent)"
                fillOpacity="0.18"
                stroke="var(--accent)"
                strokeWidth="4"
                strokeLinejoin="round"
              >
                <title>{zone.name}</title>
              </polygon>
            ))}
            {venueMap.map.seats.map((seat) => (
              <circle
                key={seat.id}
                cx={seat.position.x * 1000}
                cy={seat.position.y * 1000}
                r="7"
                fill="var(--ink-muted)"
              >
                <title>
                  {seat.row ? `${seat.row} - ${seat.label}` : seat.label}
                </title>
              </circle>
            ))}
          </svg>
        </figure>
      )}
    </section>
  );
}
