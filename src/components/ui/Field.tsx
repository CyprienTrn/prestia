import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
};

export function Field({ label, hint, error, className, id, ...rest }: FieldProps) {
  const generatedId = useId();
  const inputId = id ?? rest.name ?? generatedId;
  const errorId = error ? `${inputId}-erreur` : undefined;
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <label htmlFor={inputId} className="text-small font-semibold">
        {label} {hint && <span className="font-normal text-ink-muted">{hint}</span>}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        className={cn(
          "h-12 w-full rounded-sm border bg-raised px-3 text-body text-ink placeholder:text-ink-muted",
          error ? "border-alerte" : "border-line",
        )}
        {...rest}
      />
      {error && (
        <p id={errorId} className="text-small text-alerte">
          {error}
        </p>
      )}
    </div>
  );
}
