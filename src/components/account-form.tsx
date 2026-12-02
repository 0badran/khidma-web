"use client";

import { useRef, useState, useTransition } from "react";
import Image from "next/image";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SecurityForms } from "@/components/security-forms";
import { CityCombobox } from "@/components/city-combobox";
import { Field } from "@/components/form-field";
import { FormSelect } from "@/components/form-select";
import { useLocationCheck } from "@/components/location-gate";
import { SUPPORTED_LOCATION } from "@/lib/api-contract";
import {
  deleteAccount,
  signPhotoUpload,
  updateProfile,
} from "@/lib/client-api";

type Option = { id: number; nameAr: string; nameEn: string };
const FIXED_GOV_ID = String(SUPPORTED_LOCATION.governorateId);
const FIXED_CITY_ID = String(SUPPORTED_LOCATION.cityId);

export type AccountData = {
  role: "customer" | "provider";
  name: string;
  email: string;
  phone: string;
  birthDate: string;
  customerCityId: number | null;
  provider: {
    categoryId: number;
    governorateId: number;
    cityId: number;
    photoUrl: string | null;
    yearsOfExperience: number | null;
    bio: string | null;
  } | null;
};

export function AccountForm({
  data,
  categories,
  governorates,
}: {
  data: AccountData;
  categories: Option[];
  governorates: Option[];
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [photoUrl, setPhotoUrl] = useState(data.provider?.photoUrl ?? null);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { city: detectedCity } = useLocationCheck();
  const isProvider = data.role === "provider";

  const activeCityId = detectedCity?.id ?? SUPPORTED_LOCATION.cityId;
  const activeGovId = detectedCity?.governorateId ?? SUPPORTED_LOCATION.governorateId;
  const activeGovKey = String(activeGovId);
  const activeCityKey = String(activeCityId);
  const activeCityName = detectedCity?.nameAr ?? SUPPORTED_LOCATION.cityNameAr;
  const activeGovName = detectedCity?.governorateNameAr ?? SUPPORTED_LOCATION.governorateNameAr;

  const hasActiveGov = governorates.some((g) => g.id === activeGovId);
  const governorateOptions = [
    ...governorates.map((g) => ({ value: String(g.id), label: g.nameAr })),
    ...(hasActiveGov
      ? []
      : [{ value: activeGovKey, label: activeGovName }]),
  ];

  const schema = z
    .object({
      name: z.string().min(2, t("Validation.minName")).max(100, t("Validation.minName")),
      birthDate: z.string(),
      categoryId: z.string(),
      governorateId: z.string(),
      cityId: z.string(),
      yearsOfExperience: z.string(),
      bio: z.string().max(1000, t("Validation.bio")),
    })
    .superRefine((v, ctx) => {
      if (!isProvider) return;
      if (!v.birthDate) ctx.addIssue({ code: "custom", path: ["birthDate"], message: t("Validation.required") });
      for (const key of ["categoryId", "cityId"] as const) {
        if (!v[key]) ctx.addIssue({ code: "custom", path: [key], message: t("Validation.required") });
      }
      if (v.yearsOfExperience) {
        const n = Number(v.yearsOfExperience);
        if (!Number.isInteger(n) || n < 0 || n > 60) {
          ctx.addIssue({ code: "custom", path: ["yearsOfExperience"], message: t("Validation.years") });
        }
      }
    });
  type Values = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    control,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: data.name,
      birthDate: data.birthDate,
      categoryId: String(data.provider?.categoryId ?? ""),
      governorateId: FIXED_GOV_ID,
      cityId: FIXED_CITY_ID,
      yearsOfExperience: data.provider?.yearsOfExperience?.toString() ?? "",
      bio: data.provider?.bio ?? "",
    },
  });

  const categoryId = useWatch({ control, name: "categoryId" });

  const handleAuthRedirect = (code?: string) => {
    if (code === "UNAUTHORIZED" || code === "REFRESH_INVALID") {
      router.replace("/login");
      router.refresh();
      return true;
    }
    return false;
  };

  const onSubmit = (v: Values) => {
    const body: Record<string, unknown> = { name: v.name, birthDate: v.birthDate || null };
    if (!isProvider && data.customerCityId !== activeCityId) {
      body.cityId = activeCityId;
    }
    if (isProvider) {
      body.categoryId = Number(v.categoryId);
      body.cityId = activeCityId;
      body.yearsOfExperience = v.yearsOfExperience ? Number(v.yearsOfExperience) : null;
      body.bio = v.bio || null;
    }
    startTransition(async () => {
      const result = await updateProfile(data.role, body, t("Account.failed"));
      if (result.ok) {
        toast.success(result.message);
        router.refresh();
        return;
      }
      toast.error(result.message);
      if (handleAuthRedirect(result.code)) return;
      if (result.code === "CITY_OUT_OF_SUPPORT") {
        setValue("governorateId", FIXED_GOV_ID);
        setValue("cityId", FIXED_CITY_ID);
      }
      for (const [field, messages] of Object.entries(result.fields ?? {})) {
        if (field in v) setError(field as keyof Values, { message: messages[0] });
      }
    });
  };

  const onPhoto = async (file: File) => {
    setUploading(true);
    try {
      const signed = await signPhotoUpload(t("Account.failed"));
      if (!signed.ok) {
        toast.error(signed.message);
        handleAuthRedirect(signed.code);
        return;
      }
      const { uploadUrl, apiKey, signature, params } = signed.sign;
      const form = new FormData();
      form.append("file", file);
      form.append("api_key", apiKey);
      form.append("signature", signature);
      for (const [key, value] of Object.entries(params)) form.append(key, value);
      const res = await fetch(uploadUrl, { method: "POST", body: form });
      const uploaded = (await res.json()) as { secure_url?: string };
      if (!res.ok || !uploaded.secure_url) {
        toast.error(t("Account.uploadFailed"));
        return;
      }
      const saved = await updateProfile(
        "provider",
        { photoUrl: uploaded.secure_url },
        t("Account.failed"),
      );
      if (saved.ok) {
        setPhotoUrl(uploaded.secure_url);
        toast.success(saved.message);
        router.refresh();
      } else {
        toast.error(saved.message);
        handleAuthRedirect(saved.code);
      }
    } catch {
      toast.error(t("Account.uploadFailed"));
    } finally {
      setUploading(false);
    }
  };

  const onDelete = () => {
    startTransition(async () => {
      const result = await deleteAccount(t("Account.failed"));
      if (result.ok) {
        toast.success(result.message);
        router.replace("/");
        router.refresh();
        return;
      }
      toast.error(result.message);
      handleAuthRedirect(result.code);
    });
  };

  return (
    <div className="flex flex-col gap-8">
      {isProvider ? (
        <div className="flex items-center gap-4">
          {photoUrl ? (
            <Image
              src={photoUrl}
              alt=""
              width={96}
              height={96}
              unoptimized
              className="size-24 shrink-0 object-cover"
            />
          ) : (
            <div className="size-24 shrink-0 bg-muted" />
          )}
          <div className="flex flex-col gap-1">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void onPhoto(file);
                e.target.value = "";
              }}
            />
            <Button
              type="button"
              variant="outline"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              {uploading ? t("Account.uploading") : photoUrl ? t("Account.changePhoto") : t("Account.addPhoto")}
            </Button>
            <span className="text-xs text-muted-foreground">{t("Account.photoHint")}</span>
          </div>
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Field label={t("Account.email")}>
          <Input value={data.email} readOnly disabled dir="ltr" />
        </Field>
        <Field label={t("Account.phone")}>
          <Input value={data.phone} readOnly disabled dir="ltr" />
        </Field>
        <Field required label={t("Account.name")} error={errors.name?.message}>
          <Input {...register("name")} />
        </Field>
        <Field required={isProvider} label={isProvider ? t("Account.birthDate") : t("Account.birthDateOptional")} error={errors.birthDate?.message}>
          <Input type="date" {...register("birthDate")} dir="ltr" />
        </Field>

        {isProvider ? (
          <Field required label={t("Account.category")} error={errors.categoryId?.message}>
            <FormSelect
              value={categoryId}
              ariaLabel={t("Account.category")}
              onValueChange={(next) => setValue("categoryId", next, { shouldValidate: true })}
              options={[
                { value: "", label: t("Account.choose") },
                ...categories.map((c) => ({ value: String(c.id), label: c.nameAr })),
              ]}
            />
          </Field>
        ) : null}

        <Field label={t("Account.governorate")}>
          <FormSelect
            disabled
            value={activeGovKey}
            ariaLabel={t("Account.governorate")}
            onValueChange={() => {}}
            options={governorateOptions}
          />
        </Field>
        <Field required={isProvider} label={t("Account.city")} error={errors.cityId?.message}>
          <CityCombobox
            disabled
            cityId={activeCityKey}
            governorateId={activeGovKey}
            defaultLabel={activeCityName}
            onSelect={() => {}}
            placeholder={t("Account.citySearch")}
            emptyText={t("Account.cityEmpty")}
            ariaLabel={t("Account.city")}
          />
        </Field>
        <p className="text-xs text-muted-foreground">{t("Account.nabrouhOnlyNotice")}</p>

        {isProvider ? (
          <>
            <Field label={t("Account.years")} error={errors.yearsOfExperience?.message}>
              <Input type="number" min={0} max={60} {...register("yearsOfExperience")} dir="ltr" />
            </Field>
            <Field label={t("Account.bio")} error={errors.bio?.message}>
              <textarea
                {...register("bio")}
                rows={4}
                className="w-full border border-input bg-transparent p-2.5 text-xs outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50"
              />
            </Field>
          </>
        ) : null}

        <Button type="submit" disabled={pending || uploading}>
          {pending ? t("Account.saving") : t("Account.save")}
        </Button>
      </form>

      <SecurityForms />

      <section className="flex flex-col gap-3 border border-destructive/30 p-4">
        <h2 className="font-bold text-destructive">{t("Account.deleteTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("Account.deleteBody")}</p>
        {confirmDelete ? (
          <div className="flex gap-2">
            <Button variant="destructive" disabled={pending} onClick={onDelete}>
              {t("Account.deleteConfirm")}
            </Button>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>
              {t("Account.cancel")}
            </Button>
          </div>
        ) : (
          <Button variant="destructive" className="w-fit" onClick={() => setConfirmDelete(true)}>
            {t("Account.delete")}
          </Button>
        )}
      </section>
    </div>
  );
}
