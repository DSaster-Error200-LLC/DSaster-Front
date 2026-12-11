import { useEffect, useId, useRef, useState } from "react";
import type { Event } from "@/api/search";
import ButtonLink from "@/app/components/ButtonLink";
import {
  PurchaseError,
  PurchaseFormField,
  PurchaseSubmitButton,
} from "@/app/events/[eventId]/purchase/components";
import {
  emailFieldError,
  fullNameFieldError,
} from "@/app/lib/buyer-validation";
import { startCheckout } from "@/app/lib/start-checkout";

interface BuyerDetailsProps {
  readonly event: Event;
  readonly onContinue: (expiresAt: string, purchaseId: string) => void;
}

interface FieldErrors {
  readonly fullName?: string;
  readonly email?: string;
}

const validators = {
  fullName: fullNameFieldError,
  email: emailFieldError,
} as const;

export default function BuyerDetails({
  event,
  onContinue,
}: Readonly<BuyerDetailsProps>) {
  const id = useId();
  const fullNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<"idle" | "pending" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState(
    "No se pudo iniciar la compra. Inténtalo de nuevo.",
  );
  const isPending = status === "pending";
  // Inputs are disabled while pending: focus a server-rejected field once re-enabled.
  const focusAfterPendingRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isPending) return;
    focusAfterPendingRef.current?.focus();
    focusAfterPendingRef.current = null;
  }, [isPending]);

  async function submit() {
    const fullName = fullNameRef.current;
    const email = emailRef.current;
    if (!fullName || !email || isPending) return;

    fullName.value = fullName.value.trim();
    email.value = email.value.trim();
    const nextErrors = {
      fullName: fullNameFieldError(fullName) || undefined,
      email: emailFieldError(email) || undefined,
    };
    setErrors(nextErrors);

    if (nextErrors.fullName) return fullName.focus();
    if (nextErrors.email) return email.focus();

    setStatus("pending");
    const buyer = { fullName: fullName.value, email: email.value };
    const result = await startCheckout(event.id, buyer);
    if (result.status === "success") {
      onContinue(result.expiresAt, result.purchaseId);
    } else if (result.status === "invalid") {
      setErrors({ fullName: result.fullName, email: result.email });
      focusAfterPendingRef.current = result.fullName ? fullName : email;
      setStatus("idle");
    } else {
      setErrorMessage(result.message);
      setStatus("error");
    }
  }

  function revalidate(input: HTMLInputElement) {
    const name = input.name as keyof typeof validators;
    if (errors[name]) {
      setErrors({ ...errors, [name]: validators[name](input) || undefined });
    }
  }

  return (
    <article className="mx-auto max-w-xl px-6 py-12">
      <h1 id={`${id}-heading`} className="text-display-l uppercase text-ink">
        Tus datos
      </h1>
      <p className="mt-3 wrap-break-word text-body text-ink-muted">
        Para comprar entradas de {event.name}.
      </p>

      <form
        noValidate
        aria-labelledby={`${id}-heading`}
        aria-busy={isPending}
        className="mt-8 space-y-5"
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          void submit();
        }}
      >
        <PurchaseFormField
          id={id}
          name="fullName"
          label="Nombre completo"
          type="text"
          autoComplete="name"
          inputRef={fullNameRef}
          disabled={isPending}
          error={errors.fullName}
          onChange={(changeEvent) => revalidate(changeEvent.currentTarget)}
        />
        <PurchaseFormField
          id={id}
          name="email"
          label="Correo electrónico"
          type="email"
          autoComplete="email"
          inputRef={emailRef}
          disabled={isPending}
          error={errors.email}
          onChange={(changeEvent) => revalidate(changeEvent.currentTarget)}
        />

        <PurchaseSubmitButton
          isPending={isPending}
          disabled={isPending}
          label="Iniciar compra"
          pendingLabel="Iniciando…"
        />

        <PurchaseError hasError={status === "error"} message={errorMessage} />

        <ButtonLink href={`/events/${event.id}`} variant="secondary" block>
          Volver al evento
        </ButtonLink>
      </form>
    </article>
  );
}
