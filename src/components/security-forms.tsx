"use client";

import { useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/form-field";
import { OtpInput } from "@/components/otp-input";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  type ApiResult,
} from "@/lib/api-contract";
import {
  changeEmail,
  changeEmailRequest,
  changePassword,
  changePhone,
} from "@/lib/client-api";
import { readDraft, writeDraft } from "@/lib/draft-store";

function useAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const run = <T,>(
    action: () => Promise<ApiResult<T>>,
    okText: string,
    onOk?: (result: Extract<ApiResult<T>, { ok: true }>) => void,
  ) => {
    setFieldErrors({});
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        toast.success(result.message || okText);
        onOk?.(result);
        return;
      }
      toast.error(result.message);
      if (result.code === "UNAUTHORIZED" || result.code === "REFRESH_INVALID") {
        router.replace("/login");
        router.refresh();
        return;
      }
      if (result.fields) {
        const mapped: Record<string, string> = {};
        for (const [field, messages] of Object.entries(result.fields)) {
          if (messages[0]) mapped[field] = messages[0];
        }
        setFieldErrors(mapped);
      }
    });
  };
  return { pending, fieldErrors, setFieldErrors, run, router };
}

function PasswordForm() {
  const t = useTranslations();
  const { pending, fieldErrors, setFieldErrors, run } = useAction();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (next.length < PASSWORD_MIN_LENGTH || next.length > PASSWORD_MAX_LENGTH) {
      setFieldErrors({ newPassword: t("Validation.password") });
      return;
    }
    run(
      () => changePassword({ currentPassword: current, newPassword: next }, t("Security.failed")),
      t("Security.passwordChanged"),
      () => {
        setCurrent("");
        setNext("");
      },
    );
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <h3 className="font-bold">{t("Security.passwordTitle")}</h3>
      <Field required label={t("Security.currentPassword")} error={fieldErrors.currentPassword}>
        <Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" dir="ltr" required />
      </Field>
      <Field required label={t("Security.newPassword")} error={fieldErrors.newPassword}>
        <Input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" dir="ltr" required />
      </Field>
      <Button type="submit" disabled={pending} className="w-fit">
        {t("Security.change")}
      </Button>
    </form>
  );
}

function EmailForm() {
  const t = useTranslations();
  const { pending, fieldErrors, run, router } = useAction();
  const [saved] = useState(() =>
    readDraft<{ step: 1 | 2; newEmail: string; password: string; otp: string }>("change-email"),
  );
  const [step, setStep] = useState<1 | 2>(saved?.step ?? 1);
  const [newEmail, setNewEmail] = useState(saved?.newEmail ?? "");
  const [password, setPassword] = useState(saved?.password ?? "");
  const [otp, setOtp] = useState(saved?.otp ?? "");

  useEffect(() => {
    writeDraft("change-email", { step, newEmail, password, otp });
  }, [step, newEmail, password, otp]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      run(
        () => changeEmailRequest({ newEmail, password }, t("Security.failed")),
        t("Security.codeSent"),
        () => setStep(2),
      );
    } else {
      run(
        () => changeEmail({ newEmail, otp }, t("Security.failed")),
        t("Security.emailChanged"),
        () => {
          setStep(1);
          setNewEmail("");
          setPassword("");
          setOtp("");
          router.refresh();
        },
      );
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <h3 className="font-bold">{t("Security.emailTitle")}</h3>
      <Field required label={t("Security.newEmail")} error={fieldErrors.newEmail}>
        <Input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} dir="ltr" required readOnly={step === 2} />
      </Field>
      {step === 1 ? (
        <Field required label={t("Security.currentPassword")} error={fieldErrors.password}>
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" dir="ltr" required />
        </Field>
      ) : (
        <Field required label={t("Security.otp")} error={fieldErrors.otp}>
          <OtpInput
            value={otp}
            onChange={setOtp}
            invalid={Boolean(fieldErrors.otp)}
            required
          />
        </Field>
      )}
      <Button type="submit" disabled={pending} className="w-fit">
        {step === 1 ? t("Security.sendCode") : t("Security.confirm")}
      </Button>
    </form>
  );
}

function PhoneForm() {
  const t = useTranslations();
  const { pending, fieldErrors, run, router } = useAction();
  const [newPhone, setNewPhone] = useState("");
  const [password, setPassword] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(
      () => changePhone({ newPhone, password }, t("Security.failed")),
      t("Security.phoneChanged"),
      () => {
        setNewPhone("");
        setPassword("");
        router.refresh();
      },
    );
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <h3 className="font-bold">{t("Security.phoneTitle")}</h3>
      <Field required label={t("Security.newPhone")} error={fieldErrors.newPhone}>
        <Input type="tel" inputMode="tel" placeholder="01012345678" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} dir="ltr" required />
      </Field>
      <Field required label={t("Security.currentPassword")} error={fieldErrors.password}>
        <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" dir="ltr" required />
      </Field>
      <Button type="submit" disabled={pending} className="w-fit">
        {t("Security.change")}
      </Button>
    </form>
  );
}

export function SecurityForms() {
  const t = useTranslations();
  return (
    <section className="flex flex-col gap-6 border-t pt-6">
      <h2 className="text-lg font-bold">{t("Security.title")}</h2>
      <PasswordForm />
      <EmailForm />
      <PhoneForm />
    </section>
  );
}
