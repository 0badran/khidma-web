"use client";

import { useEffect, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/form-field";
import { OtpInput } from "@/components/otp-input";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/api-contract";
import { clearDraft, readDraft, writeDraft } from "@/lib/draft-store";
import {
  forgotPasswordRequest,
  forgotPasswordReset,
} from "@/lib/client-api";

export function ForgotPasswordForm() {
  const t = useTranslations();
  const [pending, startTransition] = useTransition();
  const [saved] = useState(() =>
    readDraft<{
      step: 1 | 2;
      values: { email: string; otp: string; newPassword: string };
    }>("forgot-password"),
  );
  const [step, setStep] = useState<1 | 2 | 3>(saved?.step ?? 1);

  const schema = z.object({
    email: z.email(t("Validation.email")),
    otp: z.string().regex(/^\d{6}$/, t("Validation.otp")),
    newPassword: z
      .string()
      .min(PASSWORD_MIN_LENGTH, t("Validation.password"))
      .max(PASSWORD_MAX_LENGTH, t("Validation.password")),
  });
  type Values = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    trigger,
    getValues,
    setError,
    control,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: saved?.values ?? { email: "", otp: "", newPassword: "" },
  });
  const allValues = useWatch({ control });

  useEffect(() => {
    if (step === 3) {
      clearDraft("forgot-password");
      return;
    }
    writeDraft("forgot-password", { step, values: allValues });
  }, [step, allValues]);

  const sendCode = () => {
    startTransition(async () => {
      if (!(await trigger("email"))) return;
      const result = await forgotPasswordRequest(getValues("email"), t("Forgot.failed"));
      if (!result.ok) {
        toast.error(result.message);
        if (result.fields?.email?.[0]) {
          setError("email", { message: result.fields.email[0] });
        }
        return;
      }
      toast.success(result.message);
      setStep(2);
    });
  };

  const onSubmit = (v: Values) => {
    startTransition(async () => {
      const result = await forgotPasswordReset(v, t("Forgot.failed"));
      if (result.ok) {
        toast.success(result.message);
        setStep(3);
        return;
      }
      toast.error(result.message);
      for (const [field, messages] of Object.entries(result.fields ?? {})) {
        if (field === "email" || field === "newPassword" || field === "otp") {
          setError(field, { message: messages[0] });
        }
      }
    });
  };

  if (step === 3) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="text-sm font-medium text-foreground">
          {t("Forgot.done")}
        </p>
        <Link href="/login" className="text-primary underline-offset-4 hover:underline">
          {t("Forgot.toLogin")}
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <Field required label={t("Forgot.email")} error={errors.email?.message}>
        <Input type="email" {...register("email")} autoComplete="email" dir="ltr" readOnly={step === 2} />
      </Field>
      {step === 1 ? (
        <Button type="button" onClick={sendCode} disabled={pending}>
          {pending ? t("Forgot.sending") : t("Forgot.sendCode")}
        </Button>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t("Forgot.codeSent")}</p>
          <Field required label={t("Forgot.otp")} error={errors.otp?.message}>
            <Controller
              name="otp"
              control={control}
              render={({ field }) => (
                <OtpInput
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  name={field.name}
                  invalid={Boolean(errors.otp)}
                />
              )}
            />
          </Field>
          <Field required label={t("Forgot.newPassword")} error={errors.newPassword?.message}>
            <Input type="password" {...register("newPassword")} autoComplete="new-password" dir="ltr" />
          </Field>
          <Button type="submit" disabled={pending}>
            {pending ? t("Forgot.saving") : t("Forgot.reset")}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setStep(1)}>
            {t("Forgot.back")}
          </Button>
        </>
      )}
    </form>
  );
}
