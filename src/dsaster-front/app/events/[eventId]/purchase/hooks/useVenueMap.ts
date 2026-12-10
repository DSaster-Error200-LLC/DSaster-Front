import { useEffect, useState } from "react";
import { getVenueMap, type MapVersion } from "@/api/venue";

export type VenueMapState =
  | { readonly status: "idle" | "loading" }
  | { readonly status: "error"; readonly error: unknown }
  | { readonly status: "success"; readonly map: MapVersion };

interface VenueMapRequestState {
  readonly venueId: string | null;
  readonly state: VenueMapState;
}

export function useVenueMap(venueId: string | null): VenueMapState {
  const [requestState, setRequestState] = useState<VenueMapRequestState>(
    () => ({
      venueId,
      state: venueId ? { status: "loading" } : { status: "idle" },
    }),
  );

  useEffect(() => {
    if (!venueId) return;

    const controller = new AbortController();

    void getVenueMap(venueId, undefined, { signal: controller.signal })
      .then((map) => {
        if (!controller.signal.aborted) {
          setRequestState({
            venueId,
            state: { status: "success", map },
          });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setRequestState({
            venueId,
            state: { status: "error", error },
          });
        }
      });

    return () => controller.abort();
  }, [venueId]);

  if (requestState.venueId !== venueId) {
    return venueId ? { status: "loading" } : { status: "idle" };
  }

  return requestState.state;
}
