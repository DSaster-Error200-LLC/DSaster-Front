import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { StepIndicator } from "@dsaster/ui";
import type { TicketResponse } from "@/api/booking";
import type { Event } from "@/api/search";
import { TopAlert } from "@/app/components/TopAlert";
import BuyerDetails from "@/app/events/[eventId]/purchase/BuyerDetails";
import PaymentDetails from "@/app/events/[eventId]/purchase/PaymentDetails";
import PurchaseDetails from "@/app/events/[eventId]/purchase/PurchaseDetails";
import PurchaseTickets from "@/app/events/[eventId]/purchase/PurchaseTickets";
import { PurchaseTimer } from "@/app/events/[eventId]/purchase/components";
import type { Seat } from "@/app/lib/get-seat-availability";

interface CheckoutProps {
  readonly event: Event;
}

const steps = ["Datos", "Asientos", "Pago", "Listo"] as const;

export default function Checkout({ event }: Readonly<CheckoutProps>) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const [tickets, setTickets] = useState<readonly TicketResponse[]>([]);
  const [purchaseId, setPurchaseId] = useState("");
  const [orderTotal, setOrderTotal] = useState(0);
  const [heldSeats, setHeldSeats] = useState<readonly Seat[]>([]);
  const [cardLast4, setCardLast4] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  // On the last tab the purchase is complete, so every step is marked done.
  const visibleStep = step === steps.length - 1 ? steps.length : step;

  // The previous step unmounts, so move focus to the new one instead of losing it.
  useEffect(() => {
    if (step > 0) panelRef.current?.focus();
  }, [step]);

  const returnToDetails = useCallback(() => {
    setExpired(true);
    router.replace(`/events/${event.id}`);
  }, [router, event.id]);

  return (
    <>
      <div className="mx-auto flex w-full max-w-3xl flex-col items-start gap-3 px-6 pt-12 sm:flex-row sm:items-start sm:justify-between">
        <StepIndicator
          steps={steps}
          current={visibleStep}
          label="Pasos de compra"
          completedLabel="(completado)"
          className="w-full min-w-0 sm:flex-1 [&_.ds-step-label]:shrink-0"
        />
        {expiresAt && (
          <PurchaseTimer expiresAt={expiresAt} onExpire={returnToDetails} />
        )}
      </div>

      {expired && (
        <TopAlert>Tu tiempo para completar la compra terminó.</TopAlert>
      )}

      <div ref={panelRef} tabIndex={-1} className="outline-none">
        {step === 0 && (
          <BuyerDetails
            event={event}
            onContinue={(nextExpiresAt, nextPurchaseId) => {
              setExpiresAt(nextExpiresAt);
              setPurchaseId(nextPurchaseId);
              setStep(1);
            }}
          />
        )}
        {step === 1 && (
          <PurchaseDetails
            event={event}
            onContinue={(total, nextHeldSeats) => {
              setOrderTotal(total);
              setHeldSeats(nextHeldSeats);
              setStep(2);
            }}
            onSessionExpired={returnToDetails}
          />
        )}
        {step === 2 && (
          <PaymentDetails
            event={event}
            onPaid={(paidTickets, last4) => {
              setTickets(paidTickets);
              setCardLast4(last4);
              // The purchase is done: stop the session countdown.
              setExpiresAt(null);
              setStep(3);
            }}
            onSessionExpired={returnToDetails}
          />
        )}
        {step === 3 && (
          <PurchaseTickets
            event={event}
            tickets={tickets}
            heldSeats={heldSeats}
            total={orderTotal}
            cardLast4={cardLast4}
            orderId={purchaseId}
          />
        )}
      </div>
    </>
  );
}
