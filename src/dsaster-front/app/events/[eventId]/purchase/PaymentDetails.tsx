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
  cardCvvLength,
  cardDigits,
  cardExpiryError,
  cardNumberError,
  formatCardNumber,
  formatExpiry,
  isAmex,
} from "@/app/lib/card-validation";
import {
  authorizeCard,
  payPurchase,
  requestPaymentToken,
  type RequestPaymentTokenResult,
} from "@/app/lib/pay";

interface PaymentDetailsProps {
  readonly event: Event;
  readonly onPaid: (
    tickets: readonly TicketResponse[],
    cardLast4: string,
  ) => void;
  readonly onSessionExpired: () => void;
}

type CardField = "cardNumber" | "cardExpiry" | "cardCvv";
type FieldErrors = Partial<Record<CardField, string>>;
type TokenState =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly token: string }
  | { readonly status: "error"; readonly message: string };

const cardFields: readonly CardField[] = [
  "cardNumber",
  "cardExpiry",
  "cardCvv",
];
// Card data reads best in the monospace face: groups of digits line up.
const cardInputClass = "[&_input]:font-mono";

const DECLINED_MESSAGE = "Tu tarjeta fue rechazada. Prueba con otra tarjeta.";
const VOID_MESSAGE =
  "Demasiados intentos de pago. La compra no se puede completar.";

/**
 * Rewrites the input's value. Typing at the end keeps the caret at the end;
 * an edit in the middle keeps it after the same number of digits.
 */
function reformat(input: HTMLInputElement, format: (value: string) => string) {
  const { value } = input;
  const caret = input.selectionStart ?? value.length;
  const next = format(value);
  if (next === value) return;
  input.value = next;
  if (caret >= value.length) return;
  const digitsBefore = value.slice(0, caret).replaceAll(/\D/g, "").length;
  let position = 0;
  for (
    let seen = 0;
    position < next.length && seen < digitsBefore;
    position++
  ) {
    if (/\d/.test(next[position])) seen++;
  }
  input.setSelectionRange(position, position);
}

/** True when the buyer is typing (not deleting) at the end of the field. */
function isTypingAtEnd(changeEvent: React.ChangeEvent<HTMLInputElement>) {
  const input = changeEvent.currentTarget;
  const { inputType } = changeEvent.nativeEvent as InputEvent;
  return (
    !inputType?.startsWith("delete") &&
    input.selectionStart === input.value.length
  );
}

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
  // One POST /startpayment per attempt: Strict Mode runs the effect twice, and
  // two concurrent calls race at Payment's /init (502, or a replaced token).
  const tokenRequest = useRef<{
    readonly attempt: number;
    readonly result: Promise<RequestPaymentTokenResult>;
  }>(null);
  const [amex, setAmex] = useState(false);
  const cvvLength = cardCvvLength(amex);

  const validators: Record<CardField, (value: string) => string> = {
    cardNumber: cardNumberError,
    cardExpiry: (value) => cardExpiryError(value),
    cardCvv: (value) => cardCvvError(value, amex),
  };

  useEffect(() => {
    let active = true;
    if (tokenRequest.current?.attempt !== tokenAttempt) {
      tokenRequest.current = {
        attempt: tokenAttempt,
        result: requestPaymentToken(),
      };
    }
    void tokenRequest.current.result.then((result) => {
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
    for (const field of cardFields) {
      nextErrors[field] = validators[field](inputs[field].value) || undefined;
    }
    setErrors(nextErrors);
    const firstInvalid = cardFields.find((field) => nextErrors[field]);
    if (firstInvalid) return inputs[firstInvalid].focus();

    setStatus("pending");
    const cardNumberDigits = cardDigits(inputs.cardNumber.value);
    const authorization = await authorizeCard(
      token,
      {
        number: cardNumberDigits,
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
    if (payment.status === "success") {
      onPaid(payment.tickets, cardNumberDigits.slice(-4));
    } else if (payment.status === "expired") onSessionExpired();
    else fail(payment.message);
  }

  /** Shows a field's error on blur, and clears it as soon as the value is fixed. */
  function revalidate(input: HTMLInputElement, onBlur = false) {
    const name = input.name as CardField;
    if (errors[name] || (onBlur && input.value)) {
      setErrors((current) => ({
        ...current,
        [name]: validators[name](input.value) || undefined,
      }));
    }
  }

  function changeCardNumber(changeEvent: React.ChangeEvent<HTMLInputElement>) {
    const input = changeEvent.currentTarget;
    reformat(input, formatCardNumber);
    const digits = cardDigits(input.value);
    setAmex(isAmex(digits));
    revalidate(input);
    // shortcut: moves on at the usual length (15 Amex, 16 others); a 19-digit card can click back.
    if (
      isTypingAtEnd(changeEvent) &&
      digits.length === (isAmex(digits) ? 15 : 16)
    ) {
      cardExpiryRef.current?.focus();
    }
  }

  function changeExpiry(changeEvent: React.ChangeEvent<HTMLInputElement>) {
    const input = changeEvent.currentTarget;
    const typing = isTypingAtEnd(changeEvent);
    reformat(input, (value) => formatExpiry(value, !typing));
    revalidate(input);
    if (typing && input.value.length === 5 && !cardExpiryError(input.value)) {
      cardCvvRef.current?.focus();
    }
  }

  function changeCvv(changeEvent: React.ChangeEvent<HTMLInputElement>) {
    const input = changeEvent.currentTarget;
    reformat(input, (value) => value.replaceAll(/\D/g, "").slice(0, 4));
    revalidate(input);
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
          className={cardInputClass}
          inputRef={cardNumberRef}
          disabled={disabled}
          error={errors.cardNumber}
          onChange={changeCardNumber}
          onBlur={(blurEvent) => revalidate(blurEvent.currentTarget, true)}
        />
        <div className="grid grid-cols-2 gap-(--space-4)">
          <PurchaseFormField
            id={id}
            name="cardExpiry"
            label="Fecha de vencimiento"
            type="text"
            autoComplete="cc-exp"
            inputMode="numeric"
            placeholder="MM/AA"
            maxLength={5}
            className={cardInputClass}
            inputRef={cardExpiryRef}
            disabled={disabled}
            error={errors.cardExpiry}
            onChange={changeExpiry}
            onBlur={(blurEvent) => revalidate(blurEvent.currentTarget, true)}
          />
          <PurchaseFormField
            id={id}
            name="cardCvv"
            label="CVV"
            type="text"
            autoComplete="cc-csc"
            inputMode="numeric"
            placeholder={"0".repeat(cvvLength)}
            hint={
              amex
                ? "4 dígitos al frente de la tarjeta."
                : "3 dígitos al reverso de la tarjeta."
            }
            maxLength={cvvLength}
            className={cardInputClass}
            inputRef={cardCvvRef}
            disabled={disabled}
            error={errors.cardCvv}
            onChange={changeCvv}
            onBlur={(blurEvent) => revalidate(blurEvent.currentTarget, true)}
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
