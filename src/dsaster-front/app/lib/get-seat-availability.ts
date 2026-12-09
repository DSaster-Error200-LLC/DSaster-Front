import { isAxiosError } from "axios";
import { getAvailableTickets, type SeatAvailabilityDto } from "@/api/booking";

/**
 * BookingService documents `status` as a plain string whose values are
 * 'Available', 'Reserved' or 'Sold', so Orval cannot generate a union for it.
 * TODO(BookingService): drop the cast below once the spec declares `status`
 * as an enum and Orval generates the type for us.
 */
export enum SeatStatus {
  Available = "Available",
  Reserved = "Reserved",
  Sold = "Sold",
}

export interface Seat {
  readonly ticketId: string;
  readonly seatNumber: string;
  readonly status: SeatStatus;
  /** Price of this seat in EUR, as returned by the (mocked) endpoint. */
  readonly price: number;
}

/**
 * The deployed BookingService has moved past the generated client: it names the
 * seat id `eventSeatId` (the client still calls it `ticketId`) and it no longer
 * sends `price`, which now lives in the event's zones. Accept both shapes so the
 * seat map keeps stable ids (one key per seat) until the client is regenerated.
 * TODO(BookingService): regenerate the Orval client and drop this bridge.
 */
type SeatAvailabilityContract = Omit<SeatAvailabilityDto, "ticketId"> & {
  readonly ticketId?: string;
  readonly eventSeatId?: string;
  readonly price?: number;
};

export type GetSeatAvailabilityResult =
  | { readonly status: "missing" | "error" }
  | { readonly status: "success"; readonly seats: Seat[] };

/**
 * Fetches the seat availability (GET /events/{eventId}/tickets) for an event,
 * mapping the documented responses: 200 with the seat list, 404 when the event
 * is unknown to the BookingService, anything else as a generic failure.
 */
export async function getSeatAvailability(
  eventId: string,
  signal: AbortSignal,
): Promise<GetSeatAvailabilityResult> {
  try {
    const seats = await getAvailableTickets(eventId, {
      signal,
    });
    return { status: "success", seats: seats.map(toSeat) };
  } catch (error) {
    const status = isAxiosError(error) ? error.response?.status : undefined;
    return { status: status === 404 ? "missing" : "error" };
  }
}

function toSeat(seat: SeatAvailabilityDto): Seat {
  const contract = seat as SeatAvailabilityContract;
  return {
    // The seat number is unique within an event, so it keeps the React key and
    // the selection stable even if neither id is present.
    ticketId: contract.ticketId ?? contract.eventSeatId ?? seat.seatNumber,
    seatNumber: seat.seatNumber,
    // The spec types `status` as a plain string; cast it to the documented
    // enum values.
    status: seat.status as SeatStatus,
    price: contract.price ?? 0,
  };
}
