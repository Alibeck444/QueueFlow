import type { ButtonHTMLAttributes } from "react";
import { buttonStyles, type ButtonVariant } from "./buttonStyles";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
}

export function Button({
  variant = "primary",
  loading = false,
  disabled,
  className = "",
  children,
  ...rest
}: Props) {
  return (
    <button disabled={disabled || loading} className={buttonStyles(variant, className)} {...rest}>
      {loading ? "Подождите…" : children}
    </button>
  );
}