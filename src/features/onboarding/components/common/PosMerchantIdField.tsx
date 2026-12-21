import { forwardRef } from "react";
import { useTranslation } from "react-i18next";
import { Input, type InputProps } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RequiredMark } from "@/components/ui/required-mark";
import { cn } from "@/lib/utils";
import { POS_MERCHANT_ID_MAX_LENGTH } from "../../utils/posMerchantId";

/**
 * 2026-12-12: one POS id input for onboarding, add-outlet and both edit forms. Only label, required mark, input and
 * error - no hint text (user request). Each form passes class names so it matches the inputs around it.
 * `errorKey` is an i18n key (zod / server message) rendered with the label.
 * 2026-12-18 (review RW-1; was PosStoreRefField): it now takes the outlet's merchant ID (label = the provider's
 * merchantIdLabel), never the POS's restaurant ID.
 * 2026-12-19 (user decision U1): the merchant ID is never editable after creation, so `readOnly` now renders plain
 * text (label + `value`) instead of a disabled input; the editable input is for create-time forms only.
 */
interface PosMerchantIdFieldProps extends Omit<InputProps, "className"> {
  id: string;
  label: string;
  // 2026-12-21 (build fix): optional - the read-only view (U1) shows no required mark, so callers omit it there.
  required?: boolean;
  errorKey?: string;
  className?: string;
  labelClassName?: string;
  inputClassName?: string;
  errorClassName?: string;
}

export const PosMerchantIdField = forwardRef<HTMLInputElement, PosMerchantIdFieldProps>(
  ({ id, label, required, errorKey, className, labelClassName, inputClassName, errorClassName, ...props }, ref) => {
    const { t } = useTranslation();
    if (props.readOnly) {
      return (
        <div className={cn("space-y-1.5", className)}>
          <Label htmlFor={id} className={labelClassName}>{label}</Label>
          <p id={id} className="pl-1 text-base font-semibold text-slate-900 dark:text-slate-100 break-all">
            {String(props.value ?? "")}
          </p>
        </div>
      );
    }
    return (
      <div className={cn("space-y-1.5", className)}>
        <Label htmlFor={id} className={labelClassName}>
          {label}
          {required && <RequiredMark />}
        </Label>
        <Input
          id={id}
          ref={ref}
          maxLength={POS_MERCHANT_ID_MAX_LENGTH}
          autoComplete="off"
          placeholder={label}
          aria-invalid={!!errorKey}
          className={cn("dark:bg-slate-900 dark:text-white dark:border-slate-700", inputClassName)}
          {...props}
        />
        {errorKey && (
          <p className={cn("text-red-500 dark:text-red-400 text-xs pl-1 font-medium", errorClassName)}>
            {t(errorKey, { label })}
          </p>
        )}
      </div>
    );
  },
);
PosMerchantIdField.displayName = "PosMerchantIdField";
