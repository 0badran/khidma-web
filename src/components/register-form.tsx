"use client";

import { useEffect, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/form-field";
import { FormSelect } from "@/components/form-select";
import { useLocationCheck } from "@/components/location-check";
import {
  EGYPTIAN_PHONE_REGEX,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/lib/api-contract";
import { registerUser } from "@/lib/client-api";
import { clearDraft, readDraft, writeDraft } from "@/lib/draft-store";

type Option = { id: number; nameAr: string; nameEn: string };

const DRAFT_KEY = "register";
const EMPTY_VALUES = {
  role: "provider",
  name: "",
  phone: "",
  password: "",
  categoryId: "",
} as const;

export function RegisterForm({
  categories,
}: {
  categories: Option[];
}) {
  const t = useTranslations();
  const router = useRouter();
  const { city } = useLocationCheck();
  const [pending, startTransition] = useTransition();
  const [saved] = useState(() => readDraft<Partial<typeof EMPTY_VALUES>>(DRAFT_KEY));

  const schema = z
    .object({
      role: z.enum(["customer", "provider"]),
      name: z.string().min(2, t("Validation.minName")).max(100, t("Validation.minName")),
      phone: z.string().regex(EGYPTIAN_PHONE_REGEX, t("Validation.phone")),
      password: z
        .string()
        .min(PASSWORD_MIN_LENGTH, t("Validation.password"))
        .max(PASSWORD_MAX_LENGTH, t("Validation.password")),
      categoryId: z.string(),
    })
    .superRefine((v, ctx) => {
      if (v.role !== "provider") return;
      if (!v.categoryId) {
        ctx.addIssue({ code: "custom", path: ["categoryId"], message: t("Validation.required") });
      }
    });
  type Values = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    control,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: saved
      ? {
          role: saved.role ?? EMPTY_VALUES.role,
          name: saved.name ?? "",
          phone: saved.phone ?? "",
          password: "",
          categoryId: saved.categoryId ?? "",
        }
      : EMPTY_VALUES,
  });

  const role = useWatch({ control, name: "role" });
  const nameValue = useWatch({ control, name: "name" });
  const phoneValue = useWatch({ control, name: "phone" });
  const categoryId = useWatch({ control, name: "categoryId" });
  const isProvider = role === "provider";

  useEffect(() => {
    writeDraft(DRAFT_KEY, {
      role,
      name: nameValue,
      phone: phoneValue,
      categoryId,
    });
  }, [role, nameValue, phoneValue, categoryId]);

  const onSubmit = (v: Values) => {
    const body: Record<string, unknown> = {
      role: v.role,
      name: v.name,
      phone: v.phone,
      password: v.password,
      ...(city ? { cityId: city.id } : {}),
    };
    if (v.role === "provider") {
      body.categoryId = Number(v.categoryId);
    }
    startTransition(async () => {
      const result = await registerUser(body, t("Register.failed"));
      if (result.ok) {
        clearDraft(DRAFT_KEY);
        toast.success(result.message);
        router.replace("/");
        router.refresh();
        return;
      }
      toast.error(result.message);
      for (const [field, messages] of Object.entries(result.fields ?? {})) {
        if (field in v && messages[0]) {
          setError(field as keyof Values, { message: messages[0] });
        }
      }
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t("Register.role")}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["provider"] as const).map((value) => (
            <label
              key={value}
              className="flex cursor-pointer items-center gap-2 border p-1 sm:p-2 lg:p-3 text-xs sm:text-sm has-checked:border-primary has-checked:bg-muted"
            >
              <input type="radio" value={value} {...register("role")} />
              {t(`Register.${value}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <Field required label={t("Register.name")} error={errors.name?.message}>
        <Input {...register("name")} autoComplete="name" />
      </Field>
      <Field required label={t("Register.phone")} error={errors.phone?.message}>
        <Input
          type="tel"
          inputMode="tel"
          placeholder="01012345678"
          {...register("phone")}
          autoComplete="tel"
          dir="ltr"
        />
      </Field>
      <Field required label={t("Register.password")} error={errors.password?.message}>
        <Input
          type="password"
          {...register("password")}
          autoComplete="new-password"
          dir="ltr"
        />
      </Field>
      {isProvider ? (
        <>
          <Field required label={t("Register.category")} error={errors.categoryId?.message}>
            <FormSelect
              value={categoryId}
              ariaLabel={t("Register.category")}
              onValueChange={(next) => setValue("categoryId", next, { shouldValidate: true })}
              options={[
                { value: "", label: t("Register.choose") },
                ...categories.map((c) => ({ value: String(c.id), label: c.nameAr })),
              ]}
            />
          </Field>
          <p className="text-xs text-muted-foreground">{t("Register.profileLater")}</p>
        </>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? t("Register.submitting") : t("Register.submit")}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        {t("Register.haveAccount")}{" "}
        <Link href="/login" className="text-primary underline-offset-4 hover:underline">
          {t("Register.login")}
        </Link>
      </p>
    </form>
  );
}
