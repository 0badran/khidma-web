"use client";

import { useEffect, useState, useTransition } from "react";
import { useForm, useWatch, type FieldErrors } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CityCombobox } from "@/components/city-combobox";
import { Field } from "@/components/form-field";
import { FormSelect } from "@/components/form-select";
import { SUPPORTED_LOCATION } from "@/lib/api-contract";
import { registerUser, requestRegisterOtp, verifyRegisterOtp } from "@/lib/client-api";
import { clearDraft, readDraft, writeDraft } from "@/lib/draft-store";

type Option = { id: number; nameAr: string; nameEn: string };

type Step = "email" | "code" | "details" | "work";
const DRAFT_KEY = "register";
// Survives a reload within the tab. Never holds the password or the code.
// Once the email is verified it also keeps the step and the signed email
// proof from the API (bound to the email, valid 30 minutes), which the final
// sign-up call sends instead of the code. After it expires the user starts
// again at the email step.
const PROOF_KEEP_MS = 29 * 60 * 1000;
const SESSION_KEY = "khidma-register";
const FIXED_GOV_ID = String(SUPPORTED_LOCATION.governorateId);
const FIXED_CITY_ID = String(SUPPORTED_LOCATION.cityId);
const SAFE_FIELDS = [
  "role",
  "email",
  "name",
  "phone",
  "categoryId",
  "governorateId",
  "cityId",
] as const;
const EMPTY_VALUES = {
  role: "customer",
  email: "",
  name: "",
  phone: "",
  password: "",
  birthDate: "",
  otp: "",
  categoryId: "",
  governorateId: FIXED_GOV_ID,
  cityId: FIXED_CITY_ID,
} as const;

export function RegisterForm({
  categories,
  governorates,
}: {
  categories: Option[];
  governorates: Option[];
}) {
  const t = useTranslations("Register");
  const tv = useTranslations("Validation");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [saved] = useState(() =>
    readDraft<{ step: Step; values: Values }>(DRAFT_KEY),
  );
  const [step, setStep] = useState<Step>(saved?.step ?? "email");
  const [cooldown, setCooldown] = useState(0);
  const [proof, setProof] = useState<{ token: string; at: number } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const schema = z
    .object({
      role: z.enum(["customer", "provider"]),
      email: z.email(tv("email")),
      name: z.string().min(2, tv("minName")).max(100, tv("minName")),
      phone: z.string().regex(/^\+?\d{8,15}$/, tv("phone")),
      password: z.string().min(8, tv("password")).max(128, tv("password")),
      birthDate: z.string(),
      otp: z.string(),
      categoryId: z.string(),
      governorateId: z.string(),
      cityId: z.string(),
    })
    .superRefine((v, ctx) => {
      if (v.role !== "provider") return;
      if (!v.birthDate) ctx.addIssue({ code: "custom", path: ["birthDate"], message: tv("required") });
      for (const key of ["categoryId", "cityId"] as const) {
        if (!v[key]) ctx.addIssue({ code: "custom", path: [key], message: tv("required") });
      }
    });
  type Values = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    trigger,
    getValues,
    setValue,
    setError,
    reset,
    clearErrors,
    control,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: saved?.values
      ? { ...saved.values, governorateId: FIXED_GOV_ID, cityId: FIXED_CITY_ID }
      : EMPTY_VALUES,
  });
  const role = useWatch({ control, name: "role" });
  const allValues = useWatch({ control });
  const verifiedEmail = useWatch({ control, name: "email" });

  useEffect(() => {
    if (saved) return;
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return;
      const { verified, ...stored } = JSON.parse(raw) as Partial<Values> & {
        verified?: { step: Step; token: string; at: number };
      };
      const fresh =
        verified &&
        (verified.step === "details" || verified.step === "work") &&
        typeof verified.token === "string" &&
        Date.now() - verified.at < PROOF_KEEP_MS;
      // Applied on the next tick. The storage was already read above, before
      // the effect below rewrites it.
      setTimeout(() => {
        reset({
          ...EMPTY_VALUES,
          ...stored,
          governorateId: FIXED_GOV_ID,
          cityId: FIXED_CITY_ID,
        });
        if (fresh) {
          setProof({ token: verified.token, at: verified.at });
          // The password is never stored, so the user returns to the first
          // step that asks for it.
          setStep("details");
        }
      }, 0);
    } catch {
      // Storage unavailable or corrupt: start empty.
    }
    // Runs once on mount, after hydration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    writeDraft(DRAFT_KEY, { step, values: allValues });
    try {
      const safe: Record<string, unknown> = {};
      for (const key of SAFE_FIELDS) safe[key] = allValues[key];
      if ((step === "details" || step === "work") && proof) {
        safe.verified = { step, token: proof.token, at: proof.at };
      }
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(safe));
    } catch {
      // Storage unavailable: the in-memory draft still works.
    }
  }, [step, allValues, proof]);

  const categoryId = useWatch({ control, name: "categoryId" });
  const governorateId = useWatch({ control, name: "governorateId" });
  const cityId = useWatch({ control, name: "cityId" });

  const isProvider = role === "provider";
  const total = isProvider ? 3 : 2;
  const current = { email: 1, code: 1, details: 2, work: 3 }[step];

  const hasSupportedGov = governorates.some(
    (g) => g.id === SUPPORTED_LOCATION.governorateId,
  );
  const governorateOptions = [
    ...governorates.map((g) => ({ value: String(g.id), label: g.nameAr })),
    ...(hasSupportedGov
      ? []
      : [{ value: FIXED_GOV_ID, label: SUPPORTED_LOCATION.governorateNameAr }]),
  ];

  // Stage 1: only the email. A taken email is reported right here.
  const submitEmail = async () => {
    if (!(await trigger("email"))) return;
    startTransition(async () => {
      const result = await requestRegisterOtp(getValues("email"), t("failed"));
      if (!result.ok) {
        toast.error(result.message);
        const fieldMsg = result.fields?.email?.[0] ?? result.message;
        setError("email", { message: fieldMsg });
        return;
      }
      toast.success(result.message);
      setStep("code");
      setCooldown(60);
      setTimeout(() => document.querySelector<HTMLInputElement>("input[name=otp]")?.focus(), 50);
    });
  };

  const resendCode = () => {
    if (cooldown > 0) return;
    startTransition(async () => {
      clearErrors("otp");
      const result = await requestRegisterOtp(getValues("email"), t("failed"));
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      setValue("otp", "");
      setCooldown(60);
    });
  };

  // Stage 2: the code is checked by the API before anything else is asked.
  const submitCode = () => {
    const otp = getValues("otp");
    if (!/^\d{6}$/.test(otp)) {
      setError("otp", { message: tv("otp") });
      return;
    }
    startTransition(async () => {
      const result = await verifyRegisterOtp(getValues("email"), otp, t("failed"));
      if (!result.ok) {
        toast.error(result.message);
        setError("otp", { message: result.fields?.otp?.[0] ?? result.message });
        return;
      }
      const token = result.data?.verificationToken;
      if (!token) {
        toast.error(t("failed"));
        return;
      }
      toast.success(result.message);
      setProof({ token, at: Date.now() });
      setValue("otp", "");
      setStep("details");
    });
  };

  // Stage 3: a customer creates the account here, a provider continues.
  const submitDetails = async () => {
    const fields: (keyof Values)[] = ["name", "phone", "password"];
    if (getValues("role") === "provider") fields.push("birthDate");
    if (!(await trigger(fields))) return;
    if (getValues("role") === "provider") {
      setStep("work");
      return;
    }
    void handleSubmit(onSubmit, onInvalid)();
  };

  const submitWork = async () => {
    if (!(await trigger(["categoryId", "cityId"]))) return;
    void handleSubmit(onSubmit, onInvalid)();
  };

  // A field from an earlier step is missing or wrong: go back to that step.
  const onInvalid = (errs: FieldErrors<Values>) => {
    if (errs.name || errs.phone || errs.password || errs.birthDate) setStep("details");
    else if (errs.categoryId || errs.cityId) setStep("work");
  };

  const onSubmit = (v: Values) => {
    if (!proof) {
      setStep("email");
      return;
    }
    const body: Record<string, unknown> = {
      role: v.role,
      name: v.name,
      phone: v.phone,
      email: v.email,
      password: v.password,
      verificationToken: proof.token,
      cityId: SUPPORTED_LOCATION.cityId,
    };
    if (v.role === "provider") {
      body.birthDate = v.birthDate;
      body.categoryId = Number(v.categoryId);
    }
    startTransition(async () => {
      const result = await registerUser(body, t("failed"));
      if (result.ok) {
        clearDraft(DRAFT_KEY);
        try {
          sessionStorage.removeItem(SESSION_KEY);
        } catch {
          // Nothing to clear.
        }
        toast.success(result.message);
        router.replace("/");
        router.refresh();
        return;
      }
      toast.error(result.message);
      if (result.code === "CITY_OUT_OF_SUPPORT") {
        setValue("governorateId", FIXED_GOV_ID);
        setValue("cityId", FIXED_CITY_ID);
      }
      if (result.fields?.verificationToken) {
        // The email proof expired or was refused: verify the email again.
        setProof(null);
        setValue("otp", "");
        setStep("email");
        return;
      }
      const fieldErrors = Object.entries(result.fields ?? {}).filter(
        ([field]) => field in v,
      );
      for (const [field, messages] of fieldErrors) {
        setError(field as keyof Values, { message: messages[0] });
      }
      // A problem in an earlier stage sends the user back to fix it.
      const failed = fieldErrors.map(([field]) => field);
      if (failed.some((f) => f === "categoryId" || f === "cityId")) {
        setStep(v.role === "provider" ? "work" : "details");
      } else if (failed.includes("email")) {
        setStep("email");
      } else if (failed.includes("otp")) {
        setStep("code");
      } else if (failed.length) {
        setStep("details");
      }
    });
  };

  // Starts over: clears every field, the email proof and the stored draft.
  const startOver = () => {
    reset(EMPTY_VALUES);
    setProof(null);
    setCooldown(0);
    clearDraft(DRAFT_KEY);
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Nothing to clear.
    }
    setStep("email");
  };

  const loginLink = (
    <p className="text-center text-sm text-muted-foreground">
      {t("haveAccount")}{" "}
      <Link href="/login" className="text-primary underline-offset-4 hover:underline">
        {t("login")}
      </Link>
    </p>
  );

  const progress = (
    <p className="text-sm text-muted-foreground">{t("stepOf", { current, total })}</p>
  );

  const locationFields = (
    <>
      <Field label={t("governorate")}>
        <FormSelect
          disabled
          value={governorateId}
          ariaLabel={t("governorate")}
          onValueChange={() => {}}
          options={governorateOptions}
        />
      </Field>
      <Field required label={t("city")} error={errors.cityId?.message}>
        <CityCombobox
          disabled
          cityId={cityId}
          governorateId={governorateId}
          defaultLabel={SUPPORTED_LOCATION.cityNameAr}
          onSelect={() => {}}
          placeholder={t("citySearch")}
          emptyText={t("cityEmpty")}
          ariaLabel={t("city")}
        />
      </Field>
      <p className="text-xs text-muted-foreground">{t("nabrouhOnlyNotice")}</p>
    </>
  );

  if (step === "email" || step === "code") {
    const codeOpen = step === "code";
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (codeOpen) submitCode();
          else void submitEmail();
        }}
        className="flex flex-col gap-4"
      >
        {progress}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{t("role")}</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["customer", "provider"] as const).map((value) => (
              <label
                key={value}
                className="flex cursor-pointer items-center gap-2 border p-3 text-sm has-checked:border-primary has-checked:bg-muted"
              >
                <input type="radio" value={value} disabled={codeOpen} {...register("role")} />
                {t(value)}
              </label>
            ))}
          </div>
        </fieldset>
        <Field required label={t("email")} error={errors.email?.message}>
          <Input
            type="email"
            {...register("email")}
            autoComplete="email"
            dir="ltr"
            autoFocus
            readOnly={codeOpen}
            className={codeOpen ? "bg-muted" : undefined}
          />
        </Field>
        <div
          inert={!codeOpen}
          aria-hidden={!codeOpen}
          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
            codeOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="flex flex-col gap-4">
              <p className="text-sm text-muted-foreground">{t("codeSent")}</p>
              <Field required label={t("otp")} error={errors.otp?.message}>
                <Input
                  {...register("otp")}
                  inputMode="numeric"
                  maxLength={6}
                  dir="ltr"
                  autoComplete="one-time-code"
                  tabIndex={codeOpen ? 0 : -1}
                />
              </Field>
            </div>
          </div>
        </div>
        <Button type="submit" size="lg" disabled={pending}>
          {codeOpen
            ? pending
              ? t("verifying")
              : t("verify")
            : pending
              ? t("sending")
              : t("sendCode")}
        </Button>
        {codeOpen ? (
          <Button
            type="button"
            variant="outline"
            disabled={pending || cooldown > 0}
            onClick={resendCode}
          >
            {cooldown > 0 ? t("resendIn", { seconds: cooldown }) : t("resend")}
          </Button>
        ) : null}
        {codeOpen ? (
          <Button type="button" variant="ghost" onClick={() => setStep("email")}>
            {t("changeEmail")}
          </Button>
        ) : null}
        {loginLink}
      </form>
    );
  }

  if (step === "work") {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitWork();
        }}
        className="flex flex-col gap-4"
      >
        {progress}
        <Field required label={t("category")} error={errors.categoryId?.message}>
          <FormSelect
            value={categoryId}
            ariaLabel={t("category")}
            onValueChange={(next) => setValue("categoryId", next, { shouldValidate: true })}
            options={[
              { value: "", label: t("choose") },
              ...categories.map((c) => ({ value: String(c.id), label: c.nameAr })),
            ]}
          />
        </Field>
        {locationFields}
        <p className="text-xs text-muted-foreground">{t("profileLater")}</p>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? t("submitting") : t("submit")}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setStep("details")}>
          {t("back")}
        </Button>
        {loginLink}
      </form>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submitDetails();
      }}
      className="flex flex-col gap-4"
    >
      {progress}
      <div className="flex flex-col gap-2">
        <Field label={t("email")}>
          <Input value={verifiedEmail} readOnly disabled dir="ltr" />
        </Field>
        <Button type="button" variant="link" className="self-start" onClick={startOver}>
          {t("changeEmailStartOver")}
        </Button>
      </div>
      <Field required label={t("name")} error={errors.name?.message}>
        <Input {...register("name")} autoComplete="name" />
      </Field>
      <Field required label={t("phone")} error={errors.phone?.message}>
        <Input type="tel" inputMode="tel" placeholder="01012345678" {...register("phone")} autoComplete="tel" dir="ltr" />
      </Field>
      {isProvider ? (
        <Field required label={t("birthDate")} error={errors.birthDate?.message}>
          <Input
            type="date"
            {...register("birthDate")}
            dir="ltr"
            className="block min-w-0 max-w-full appearance-none text-start [&::-webkit-date-and-time-value]:text-start"
          />
        </Field>
      ) : null}
      <Field required label={t("password")} error={errors.password?.message}>
        <Input type="password" {...register("password")} autoComplete="new-password" dir="ltr" />
      </Field>
      {isProvider ? null : locationFields}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t("submitting") : isProvider ? t("next") : t("submit")}
      </Button>
      {loginLink}
    </form>
  );
}
