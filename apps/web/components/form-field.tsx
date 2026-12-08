import type { InputHTMLAttributes } from "react";

type FormFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
};

export function FormField({ label, ...inputProps }: FormFieldProps) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <input
        {...inputProps}
        className="rounded border border-neutral-700 bg-neutral-900 px-3 py-2"
      />
    </label>
  );
}
