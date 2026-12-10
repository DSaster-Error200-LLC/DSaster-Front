import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@dsaster/ui";
import type { TicketResponse } from "@/api/booking";
import type { Event } from "@/api/search";
import ButtonLink from "@/app/components/ButtonLink";
import { TopAlert } from "@/app/components/TopAlert";
import {
  PurchaseError,
  PurchaseFormField,
  PurchaseSubmitButton,
} from "@/app/events/[eventId]/purchase/components";
import {
  cardCvvError,
  cardDigits,
  cardExpiryError,
  cardNumberError,
} from "@/app/lib/card-validation";
import { authorizeCard, payPurchase, requestPaymentToken } from "@/app/lib/pay";

interface PaymentDetailsProps {
  readonly event: Event;
  readonly onPaid: (tickets: readonly TicketResponse[]) => void;
  readonly onSessionExpired: () => void;
}

type CardField = "cardNumber" | "cardExpiry" | "cardCvv";
type FieldErrors = Partial<Record<CardField, string>>;
type TokenState =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly token: string }
  | { readonly status: "error"; readonly message: string };

const validators: Record<CardField, (value: string) => string> = {
  cardNumber: cardNumberError,
  cardExpiry: cardExpiryError,
  cardCvv: cardCvvError,
};

const DECLINED_MESSAGE = "Tu tarjeta fue rechazada. Prueba con otra tarjeta.";
const VOID_MESSAGE =
  "Demasiados intentos de pago. La compra no se puede completar.";

export default function PaymentDetails({
  event,
  onPaid,
  onSessionExpired,
}: Readonly<PaymentDetailsProps>) {
  const id = useId();
  const cardNumberRef = useRef<HTMLInputElement>(null);
  const cardExpiryRef = useRef<HTMLInputElement>(null);
  const cardCvvRef = useRef<HTMLInputElement>(null);
  // One key per payment step: a retry after a timeout replays the same sale.
  const [payKey] = useState(() => crypto.randomUUID());
  const [tokenState, setTokenState] = useState<TokenState>({
    status: "loading",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<"idle" | "pending" | "error" | "void">(
    "idle",
  );
  const [errorMessage, setErrorMessage] = useState("");
  const isPending = status === "pending";
  const isVoid = status === "void";

  const [tokenAttempt, setTokenAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void requestPaymentToken().then((result) => {
      if (!active) return;
      if (result.status === "expired") onSessionExpired();
      else if (result.status === "error") setTokenState(result);
      else setTokenState({ status: "ready", token: result.token });
    });
    return () => {
      active = false;
    };
  }, [onSessionExpired, tokenAttempt]);

  function retryToken() {
    setTokenState({ status: "loading" });
    setTokenAttempt((attempt) => attempt + 1);
  }

  function fail(message: string) {
    setErrorMessage(message);
    setStatus("error");
  }

  async function submit(token: string) {
    const cardNumber = cardNumberRef.current;
    const cardExpiry = cardExpiryRef.current;
    const cardCvv = cardCvvRef.current;
    if (!cardNumber || !cardExpiry || !cardCvv || isPending || isVoid) return;
    const inputs = { cardNumber, cardExpiry, cardCvv };

    const nextErrors: FieldErrors = {};
    for (const field of Object.keys(validators) as CardField[]) {
      nextErrors[field] = validators[field](inputs[field].value) || undefined;
    }
    setErrors(nextErrors);
    const firstInvalid = (Object.keys(validators) as CardField[]).find(
      (field) => nextErrors[field],
    );
    if (firstInvalid) return inputs[firstInvalid].focus();

    setStatus("pending");
    const authorization = await authorizeCard(
      token,
      {
        number: cardDigits(inputs.cardNumber.value),
        expiry: inputs.cardExpiry.value.trim(),
        cvv: inputs.cardCvv.value.trim(),
      },
      crypto.randomUUID(),
    );
    if (authorization.status === "expired") return onSessionExpired();
    if (authorization.status === "void") {
      setErrorMessage(VOID_MESSAGE);
      return setStatus("void");
    }
    if (authorization.status === "declined") return fail(DECLINED_MESSAGE);
    if (authorization.status === "error") return fail(authorization.message);

    const payment = await payPurchase(payKey);
    if (payment.status === "success") onPaid(payment.tickets);
    else if (payment.status === "expired") onSessionExpired();
    else fail(payment.message);
  }

  function revalidate(input: HTMLInputElement) {
    const name = input.name as CardField;
    if (errors[name]) {
      setErrors({
        ...errors,
        [name]: validators[name](input.value) || undefined,
      });
    }
  }

  const disabled = isPending || isVoid || tokenState.status !== "ready";

  return (
    <article className="mx-auto max-w-xl px-6 py-12">
      <h1 id={`${id}-heading`} className="text-display-l uppercase text-ink">
        Pago
      </h1>
      <p className="mt-3 wrap-break-word text-body text-ink-muted">
        Paga tus entradas de {event.name} con tarjeta.
      </p>

      {tokenState.status === "loading" && (
        <p className="mt-8 text-body text-ink-muted" role="status">
          Preparando el pago…
        </p>
      )}

      {tokenState.status === "error" && (
        <TopAlert
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={retryToken}
            >
              Reintentar
            </Button>
          }
        >
          {tokenState.message}
        </TopAlert>
      )}

      <form
        noValidate
        aria-labelledby={`${id}-heading`}
        aria-busy={isPending}
        className="mt-8 space-y-5"
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          if (tokenState.status === "ready") void submit(tokenState.token);
        }}
      >
        <PurchaseFormField
          id={id}
          name="cardNumber"
          label="Número de tarjeta"
          type="text"
          autoComplete="cc-number"
          inputMode="numeric"
          maxLength={23}
          inputRef={cardNumberRef}
          disabled={disabled}
          error={errors.cardNumber}
          onChange={(changeEvent) => revalidate(changeEvent.currentTarget)}
        />
        <div className="grid grid-cols-2 gap-(--space-4)">
          <PurchaseFormField
            id={id}
            name="cardExpiry"
            label="Vencimiento"
            type="text"
            autoComplete="cc-exp"
            placeholder="MM/AA"
            maxLength={5}
            inputRef={cardExpiryRef}
            disabled={disabled}
            error={errors.cardExpiry}
            onChange={(changeEvent) => revalidate(changeEvent.currentTarget)}
          />
          <PurchaseFormField
            id={id}
            name="cardCvv"
            label="CVV"
            type="password"
            autoComplete="cc-csc"
            inputMode="numeric"
            maxLength={4}
            inputRef={cardCvvRef}
            disabled={disabled}
            error={errors.cardCvv}
            onChange={(changeEvent) => revalidate(changeEvent.currentTarget)}
          />
        </div>

        <PurchaseSubmitButton
          isPending={isPending}
          disabled={disabled}
          label="Pagar"
          pendingLabel="Procesando pago…"
        />

        <PurchaseError
          hasError={status === "error" || isVoid}
          message={errorMessage}
        />

        <ButtonLink href={`/events/${event.id}`} variant="secondary" block>
          Volver al evento
        </ButtonLink>
      </form>
    </article>
  );
}
