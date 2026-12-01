"use client";

import { useEffect, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/form-field";
import { clearDraft, readDraft, writeDraft } from "@/lib/draft-store";
import {
  forgotPasswordRequest,
  forgotPasswordReset,
} from "@/lib/client-api";

export function ForgotPasswordForm() {
  const t = useTranslations("Forgot");
  const tv = useTranslations("Validation");
  const [pending, startTransition] = useTransition();
  const [saved] = useState(() =>
    readDraft<{
      step: 1 | 2;
      values: { email: string; otp: string; newPassword: string };
    }>("forgot-password"),
  );
  const [step, setStep] = useState<1 | 2 | 3>(saved?.step ?? 1);

  const schema = z.object({
    email: z.email(tv("email")),
    otp: z.string().regex(/^\d{6}$/, tv("otp")),
    newPassword: z.string().min(8, tv("password")).max(128, tv("password")),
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
      const result = await forgotPasswordRequest(getValues("email"), t("failed"));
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
      const result = await forgotPasswordReset(v, t("failed"));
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
          {t("done")}
        </p>
        <Link href="/login" className="text-primary underline-offset-4 hover:underline">
          {t("toLogin")}
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <Field required label={t("email")} error={errors.email?.message}>
        <Input type="email" {...register("email")} autoComplete="email" dir="ltr" readOnly={step === 2} />
      </Field>
      {step === 1 ? (
        <Button type="button" size="lg" onClick={sendCode} disabled={pending}>
          {pending ? t("sending") : t("sendCode")}
        </Button>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t("codeSent")}</p>
          <Field required label={t("otp")} error={errors.otp?.message}>
            <Input {...register("otp")} inputMode="numeric" maxLength={6} dir="ltr" autoComplete="one-time-code" />
          </Field>
          <Field required label={t("newPassword")} error={errors.newPassword?.message}>
            <Input type="password" {...register("newPassword")} autoComplete="new-password" dir="ltr" />
          </Field>
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? t("saving") : t("reset")}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setStep(1)}>
            {t("back")}
          </Button>
        </>
      )}
    </form>
  );
}
