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
  const t = useTranslations("Account");
  const tv = useTranslations("Validation");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [photoUrl, setPhotoUrl] = useState(data.provider?.photoUrl ?? null);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const isProvider = data.role === "provider";

  const hasSupportedGov = governorates.some(
    (g) => g.id === SUPPORTED_LOCATION.governorateId,
  );
  const governorateOptions = [
    ...governorates.map((g) => ({ value: String(g.id), label: g.nameAr })),
    ...(hasSupportedGov
      ? []
      : [{ value: FIXED_GOV_ID, label: SUPPORTED_LOCATION.governorateNameAr }]),
  ];

  const schema = z
    .object({
      name: z.string().min(2, tv("minName")).max(100, tv("minName")),
      birthDate: z.string(),
      categoryId: z.string(),
      governorateId: z.string(),
      cityId: z.string(),
      yearsOfExperience: z.string(),
      bio: z.string().max(1000, tv("bio")),
    })
    .superRefine((v, ctx) => {
      if (!isProvider) return;
      if (!v.birthDate) ctx.addIssue({ code: "custom", path: ["birthDate"], message: tv("required") });
      for (const key of ["categoryId", "cityId"] as const) {
        if (!v[key]) ctx.addIssue({ code: "custom", path: [key], message: tv("required") });
      }
      if (v.yearsOfExperience) {
        const n = Number(v.yearsOfExperience);
        if (!Number.isInteger(n) || n < 0 || n > 60) {
          ctx.addIssue({ code: "custom", path: ["yearsOfExperience"], message: tv("years") });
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
  const governorateId = useWatch({ control, name: "governorateId" });
  const cityId = useWatch({ control, name: "cityId" });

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
    if (!isProvider && data.customerCityId !== SUPPORTED_LOCATION.cityId) {
      body.cityId = SUPPORTED_LOCATION.cityId;
    }
    if (isProvider) {
      body.categoryId = Number(v.categoryId);
      body.cityId = SUPPORTED_LOCATION.cityId;
      body.yearsOfExperience = v.yearsOfExperience ? Number(v.yearsOfExperience) : null;
      body.bio = v.bio || null;
    }
    startTransition(async () => {
      const result = await updateProfile(data.role, body, t("failed"));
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
      const signed = await signPhotoUpload(t("failed"));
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
        toast.error(t("uploadFailed"));
        return;
      }
      const saved = await updateProfile(
        "provider",
        { photoUrl: uploaded.secure_url },
        t("failed"),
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
      toast.error(t("uploadFailed"));
    } finally {
      setUploading(false);
    }
  };

  const onDelete = () => {
    startTransition(async () => {
      const result = await deleteAccount(t("failed"));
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
              {uploading ? t("uploading") : photoUrl ? t("changePhoto") : t("addPhoto")}
            </Button>
            <span className="text-xs text-muted-foreground">{t("photoHint")}</span>
          </div>
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Field label={t("email")}>
          <Input value={data.email} readOnly disabled dir="ltr" />
        </Field>
        <Field label={t("phone")}>
          <Input value={data.phone} readOnly disabled dir="ltr" />
        </Field>
        <Field required label={t("name")} error={errors.name?.message}>
          <Input {...register("name")} />
        </Field>
        <Field required={isProvider} label={isProvider ? t("birthDate") : t("birthDateOptional")} error={errors.birthDate?.message}>
          <Input type="date" {...register("birthDate")} dir="ltr" />
        </Field>

        {isProvider ? (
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
        ) : null}

        <Field label={t("governorate")}>
          <FormSelect
            disabled
            value={governorateId}
            ariaLabel={t("governorate")}
            onValueChange={() => {}}
            options={governorateOptions}
          />
        </Field>
        <Field required={isProvider} label={t("city")} error={errors.cityId?.message}>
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

        {isProvider ? (
          <>
            <Field label={t("years")} error={errors.yearsOfExperience?.message}>
              <Input type="number" min={0} max={60} {...register("yearsOfExperience")} dir="ltr" />
            </Field>
            <Field label={t("bio")} error={errors.bio?.message}>
              <textarea
                {...register("bio")}
                rows={4}
                className="w-full border border-input bg-transparent p-2.5 text-xs outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50"
              />
            </Field>
          </>
        ) : null}

        <Button type="submit" size="lg" disabled={pending || uploading}>
          {pending ? t("saving") : t("save")}
        </Button>
      </form>

      <SecurityForms />

      <section className="flex flex-col gap-3 border border-destructive/30 p-4">
        <h2 className="font-bold text-destructive">{t("deleteTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("deleteBody")}</p>
        {confirmDelete ? (
          <div className="flex gap-2">
            <Button variant="destructive" disabled={pending} onClick={onDelete}>
              {t("deleteConfirm")}
            </Button>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>
              {t("cancel")}
            </Button>
          </div>
        ) : (
          <Button variant="destructive" className="w-fit" onClick={() => setConfirmDelete(true)}>
            {t("delete")}
          </Button>
        )}
      </section>
    </div>
  );
}
