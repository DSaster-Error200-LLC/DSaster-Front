import { isAxiosError } from "axios";
import {
  EventSeatAvailabilityStatus,
  getEventSeats,
  type EventSeatAvailability,
} from "@/api/booking";
import { compareSeats } from "@/app/lib/seat-labels";

export type SeatStatus = EventSeatAvailabilityStatus;
export const SeatStatus = EventSeatAvailabilityStatus;

export interface Seat {
  readonly eventSeatId: string;
  readonly seatNumber: string;
  /** Row label when the API provides one (e.g. `J` for seat `J7`). */
  readonly row?: string | null;
  /** The event zone the seat belongs to. */
  readonly zoneId?: string;
  readonly zoneName?: string | null;
  readonly status: SeatStatus;
  /** Price in US dollars; `0` when the API cannot resolve the seat's zone. */
  readonly price: number;
}

export type GetSeatAvailabilityResult =
  | { readonly status: "missing" | "error" }
  | { readonly status: "success"; readonly seats: Seat[] };

/**
 * Fetches the seat status (GET /events/{eventId}/tickets) for an event, mapping
 * the documented responses: 200 with the seat list, 404 when the event is
 * unknown to the BookingService, anything else as a generic failure.
 */
export async function getSeatAvailability(
  eventId: string,
  signal: AbortSignal,
): Promise<GetSeatAvailabilityResult> {
  try {
    const seats = await getEventSeats(eventId, { signal });
    const uniqueSeats = new Map<string, Seat>();
    for (const seat of seats.map(toSeat)) {
      // The API can repeat a seat label across zones; those are distinct seats.
      // Collapse only exact repeats of the same seat within the same zone.
      const key = [
        seat.zoneId ?? seat.zoneName ?? "",
        seat.row ?? "",
        seat.seatNumber,
      ].join("|");
      if (!uniqueSeats.has(key)) uniqueSeats.set(key, seat);
    }
    return {
      status: "success",
      seats: [...uniqueSeats.values()].sort(compareSeats),
    };
  } catch (error) {
    const status = isAxiosError(error) ? error.response?.status : undefined;
    return { status: status === 404 ? "missing" : "error" };
  }
}

function toSeat(seat: EventSeatAvailability): Seat {
  return {
    eventSeatId: seat.eventSeatId,
    seatNumber: seat.seatNumber,
    ...(seat.row == null ? {} : { row: seat.row }),
    ...(seat.zoneId == null ? {} : { zoneId: seat.zoneId }),
    ...(seat.zoneName == null ? {} : { zoneName: seat.zoneName }),
    status: seat.status,
    // BookingService prices are integer thousandths of a US dollar
    // (65500 is $65.50); a null price means the zone could not be resolved.
    price: (seat.price ?? 0) / 1000,
  };
}
