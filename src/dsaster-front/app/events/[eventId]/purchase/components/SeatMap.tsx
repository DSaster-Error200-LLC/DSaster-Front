import { Notice, formatMoney } from "@dsaster/ui";
import type { SeatsState } from "@/app/events/[eventId]/purchase/hooks/useSeats";
import type { VenueMapState } from "@/app/events/[eventId]/purchase/hooks/useVenueMap";
import { assertNever } from "@/app/lib/assert-never";
import { SeatStatus, type Seat } from "@/app/lib/get-seat-availability";

interface SeatMapProps {
  readonly venueMap: VenueMapState;
  readonly state: SeatsState;
  readonly selectedSeats: readonly Seat[];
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

export function SeatMap({
  venueMap,
  state,
  selectedSeats,
  onToggle,
  disabled,
}: Readonly<SeatMapProps>) {
  const selectedTicketIds = new Set(
    selectedSeats.map((seat) => seat.eventSeatId),
  );

  return (
    <section
      aria-labelledby="seat-map-heading"
      className="mb-(--space-6) grid grid-cols-1 gap-(--space-6) border-b border-line pb-(--space-6) lg:grid-cols-2"
    >
      <div>
        <h2 id="seat-map-heading" className="text-heading-m text-ink">
          Elige tus asientos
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

              <p className="mt-(--space-2) text-body-s text-ink-muted">
                Puedes elegir más de un asiento.
              </p>

              <div
                role="group"
                aria-labelledby="seat-map-heading"
                className="mt-(--space-4) grid grid-cols-4 gap-(--space-3)"
              >
                {state.seats.map((seat) => {
                  const style = statusStyle(seat.status);
                  const isSelected = selectedTicketIds.has(seat.eventSeatId);
                  // A selected seat is this purchase's own hold, so it can always
                  // be released; otherwise only available seats can be picked.
                  const isToggleable =
                    !disabled &&
                    (seat.status === SeatStatus.Available || isSelected);

                  return (
                    <label
                      key={seat.eventSeatId}
                      className={`flex cursor-pointer flex-col items-center gap-(--space-1) rounded-md border px-(--space-2) py-(--space-2) text-center transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${style.tile} ${
                        isSelected
                          ? "ring-2 ring-brand ring-offset-2 ring-offset-surface-000"
                          : ""
                      } ${isToggleable ? "" : "cursor-not-allowed opacity-70"}`}
                    >
                      <input
                        type="checkbox"
                        name="seats"
                        value={seat.eventSeatId}
                        checked={isSelected}
                        disabled={!isToggleable}
                        aria-label={`${seat.seatNumber}, ${style.label}, ${formatMoney(seat.price, "USD")}`}
                        onChange={() => onToggle(seat)}
                        className="sr-only"
                      />
                      <span className="text-mono-m">{seat.seatNumber}</span>
                      <span className="text-body-s">{style.label}</span>
                      <span className="text-body-s">
                        {formatMoney(seat.price, "USD")}
                      </span>
                    </label>
                  );
                })}
              </div>

              {selectedSeats.length > 0 && (
                <p
                  role="status"
                  className="mt-(--space-4) text-body font-semibold text-ink"
                >
                  {selectedSeats.length === 1
                    ? `Asiento ${selectedSeats[0].seatNumber} seleccionado.`
                    : `${selectedSeats.length} asientos seleccionados.`}
                </p>
              )}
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
