"use client";

import { REGEXP_ONLY_DIGITS } from "input-otp";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";

const DEFAULT_LENGTH = 6;

/** Reusable 6-digit numeric OTP input wrapping shadcn InputOTP with forced LTR slot order. */
export function OtpInput({
  value,
  onChange,
  onBlur,
  name,
  invalid = false,
  length = DEFAULT_LENGTH,
  tabIndex,
  disabled,
  required,
}: {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  name?: string;
  invalid?: boolean;
  length?: number;
  tabIndex?: number;
  disabled?: boolean;
  required?: boolean;
}) {
  return (
    <div className="w-fit">
      <InputOTP
        maxLength={length}
        pattern={REGEXP_ONLY_DIGITS}
        inputMode="numeric"
        autoComplete="one-time-code"
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        name={name}
        tabIndex={tabIndex}
        disabled={disabled}
        required={required}
      >
        <InputOTPGroup>
          {Array.from({ length }, (_, index) => (
            <InputOTPSlot key={index} index={index} aria-invalid={invalid} />
          ))}
        </InputOTPGroup>
      </InputOTP>
    </div>
  );
}
