"use client";

import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/form-field";
import { EGYPTIAN_PHONE_REGEX } from "@/lib/api-contract";
import { loginUser } from "@/lib/client-api";

export function LoginForm() {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const schema = z.object({
    phone: z.string().regex(EGYPTIAN_PHONE_REGEX, t("Validation.phone")),
    password: z.string().min(1, t("Validation.required")),
  });
  type Values = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  const onSubmit = (values: Values) => {
    startTransition(async () => {
      const result = await loginUser(values, t("Login.failed"));
      if (result.ok) {
        toast.success(result.message);
        router.replace("/");
        router.refresh();
        return;
      }
      toast.error(result.message);
      for (const [field, messages] of Object.entries(result.fields ?? {})) {
        if (field in values && messages[0]) {
          setError(field as keyof Values, { message: messages[0] });
        }
      }
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <Field required label={t("Login.phone")} error={errors.phone?.message}>
        <Input
          type="tel"
          inputMode="tel"
          placeholder="01012345678"
          {...register("phone")}
          autoComplete="tel"
          dir="ltr"
        />
      </Field>
      <Field required label={t("Login.password")} error={errors.password?.message}>
        <Input
          type="password"
          {...register("password")}
          autoComplete="current-password"
          dir="ltr"
        />
      </Field>
      <Link href="/forgot-password" className="w-fit text-sm text-primary underline-offset-4 hover:underline">
        {t("Login.forgot")}
      </Link>
      <Button type="submit" disabled={pending}>
        {pending ? t("Login.submitting") : t("Login.submit")}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        {t("Login.noAccount")}{" "}
        <Link href="/register" className="text-primary underline-offset-4 hover:underline">
          {t("Login.createAccount")}
        </Link>
      </p>
    </form>
  );
}
