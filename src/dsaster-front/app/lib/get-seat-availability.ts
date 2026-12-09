import { isAxiosError } from "axios";
import {
  EventSeatAvailabilityStatus,
  getEventSeats,
  type EventSeatAvailability,
} from "@/api/booking";

/**
 * BookingService now declares `status` as an enum, so the generated union type
 * (`EventSeatAvailabilityStatus`) is the source of truth. It is re-exported
 * here as `SeatStatus` (both value and type) so the seat map and its tests keep
 * the same `SeatStatus.Available` style.
 */
export type SeatStatus = EventSeatAvailabilityStatus;
export const SeatStatus = EventSeatAvailabilityStatus;

export interface Seat {
  readonly eventSeatId: string;
  readonly seatNumber: string;
  readonly status: SeatStatus;
  /**
   * Price mocked at 0: pricing and payment are out of scope for this flow. The
   * API already exposes a nullable `price` (integer thousandths of a US dollar)
   * on the seat, but it is intentionally not surfaced until payment lands.
   */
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
    return { status: "success", seats: seats.map(toSeat) };
  } catch (error) {
    const status = isAxiosError(error) ? error.response?.status : undefined;
    return { status: status === 404 ? "missing" : "error" };
  }
}

function toSeat(seat: EventSeatAvailability): Seat {
  return {
    eventSeatId: seat.eventSeatId,
    seatNumber: seat.seatNumber,
    status: seat.status,
    price: 0,
  };
}
