import { Notice } from "@dsaster/ui";
import type { VenueMapState } from "@/app/events/[eventId]/purchase/hooks/useVenueMap";

interface VenueMapProps {
  readonly venueMap: VenueMapState;
}

function VenueMapNotice({ state }: Readonly<{ state: VenueMapState }>) {
  if (state.status === "loading") {
    return <Notice tone="info">Cargando mapa del recinto…</Notice>;
  }
  if (state.status === "error") {
    return (
      <Notice tone="danger">No se pudo cargar el mapa del recinto.</Notice>
    );
  }
  if (state.status === "idle") {
    return (
      <Notice tone="info">Este recinto no tiene un mapa disponible.</Notice>
    );
  }
  return null;
}

/**
 * The venue's seat map, shown under the purchase summary so it does not take
 * horizontal room away from the seat picker.
 */
export function VenueMap({ venueMap }: Readonly<VenueMapProps>) {
  if (venueMap.status !== "success") {
    return <VenueMapNotice state={venueMap} />;
  }

  return (
    <figure className="overflow-hidden rounded-(--radius-lg) border border-line bg-surface-100 p-(--space-3)">
      <figcaption className="mb-(--space-2) text-label text-ink">
        Mapa del recinto
      </figcaption>
      <svg
        role="img"
        aria-label="Mapa del recinto con escenario, zonas y asientos"
        viewBox="0 0 1000 1000"
        className="h-auto w-full"
      >
        <rect width="1000" height="1000" rx="24" fill="var(--surface-000)" />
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
  );
}
