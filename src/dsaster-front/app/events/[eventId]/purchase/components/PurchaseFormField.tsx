import { RefObject } from "react";
import { TextField } from "@dsaster/ui";

interface PurchaseFormFieldProps {
  readonly id: string;
  readonly name: "fullName" | "email" | "cardNumber" | "cardExpiry" | "cardCvv";
  readonly label: string;
  readonly type: string;
  readonly autoComplete: string;
  readonly inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  readonly placeholder?: string;
  readonly hint?: string;
  readonly className?: string;
  readonly maxLength?: number;
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly disabled: boolean;
  readonly error?: string;
  readonly onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  readonly onBlur?: (event: React.FocusEvent<HTMLInputElement>) => void;
}

export function PurchaseFormField({
  id,
  name,
  label,
  type,
  autoComplete,
  inputMode,
  placeholder,
  hint,
  className,
  maxLength,
  inputRef,
  disabled,
  error,
  onChange,
  onBlur,
}: Readonly<PurchaseFormFieldProps>) {
  return (
    <TextField
      ref={inputRef}
      id={`${id}-${name}`}
      name={name}
      label={label}
      type={type}
      autoComplete={autoComplete}
      inputMode={inputMode}
      placeholder={placeholder}
      hint={hint}
      className={className}
      required
      maxLength={maxLength ?? (type === "email" ? 254 : undefined)}
      disabled={disabled}
      error={error}
      onChange={onChange}
      onBlur={onBlur}
    />
  );
}
