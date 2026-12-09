import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Notice, StepIndicator } from "@dsaster/ui";
import type { Event } from "@/api/search";
import BuyerDetails from "@/app/events/[eventId]/purchase/BuyerDetails";
import PurchaseDetails from "@/app/events/[eventId]/purchase/PurchaseDetails";
import { PurchaseTimer } from "@/app/events/[eventId]/purchase/components";

interface CheckoutProps {
  readonly event: Event;
}

const steps = ["Datos", "Asientos", "Pago", "Listo"] as const;

export default function Checkout({ event }: Readonly<CheckoutProps>) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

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
      <div className="mx-auto flex max-w-xl items-start justify-between gap-4 px-6 pt-12">
        <StepIndicator
          steps={steps}
          current={step}
          label="Pasos de compra"
          completedLabel="(completado)"
        />
        {expiresAt && (
          <PurchaseTimer expiresAt={expiresAt} onExpire={returnToDetails} />
        )}
      </div>

      {expired && (
        <div className="mx-auto max-w-xl px-6 pt-6">
          <Notice tone="danger">
            Tu tiempo para completar la compra terminó.
          </Notice>
        </div>
      )}

      <div ref={panelRef} tabIndex={-1} className="outline-none">
        {step === 0 && (
          <BuyerDetails
            event={event}
            onContinue={(nextExpiresAt) => {
              setExpiresAt(nextExpiresAt);
              setStep(1);
            }}
          />
        )}
        {step === 1 && (
          <PurchaseDetails
            event={event}
            onContinue={() => setStep(2)}
            onSessionExpired={returnToDetails}
          />
        )}
        {step > 1 && (
          // TODO: build the payment and confirmation steps.
          <section className="mx-auto max-w-xl px-6 py-12">
            <h1 className="text-display-l uppercase text-ink">{steps[step]}</h1>
            <p className="mt-3 text-body text-ink-muted">
              Disponible próximamente.
            </p>
          </section>
        )}
      </div>
    </>
  );
}
