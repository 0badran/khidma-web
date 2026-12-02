"use client";

import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { StarIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/form-field";
import { submitRating } from "@/lib/client-api";

export function RatingForm({
  providerId,
  signedIn,
}: {
  providerId: number;
  signedIn: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    if (stars === 0) {
      toast.error(t("Rating.pickStars"));
      setFieldErrors({ stars: t("Rating.pickStars") });
      return;
    }
    if (!signedIn && (!name.trim() || !phone.trim())) {
      toast.error(t("Rating.guestFields"));
      return;
    }
    startTransition(async () => {
      const result = await submitRating(
        providerId,
        {
          stars,
          ...(comment.trim() ? { comment: comment.trim() } : {}),
          ...(signedIn ? {} : { name: name.trim(), phone: phone.trim() }),
        },
        t("Rating.failed"),
      );
      if (result.ok) {
        toast.success(result.message);
        setStars(0);
        setComment("");
        router.refresh();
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

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 border p-4">
      <h3 className="font-bold">{t("Rating.title")}</h3>
      <div className="flex flex-col gap-1">
        <div className="flex gap-1" role="radiogroup" aria-label={t("Rating.title")}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={stars === n}
              aria-label={String(n)}
              onClick={() => setStars(n)}
              className="p-0.5"
            >
              <StarIcon
                weight={n <= stars ? "fill" : "regular"}
                className={n <= stars ? "size-6 text-amber-500" : "size-6 text-muted-foreground"}
              />
            </button>
          ))}
        </div>
        {fieldErrors.stars ? (
          <span className="text-xs text-destructive">{fieldErrors.stars}</span>
        ) : null}
      </div>
      {signedIn ? null : (
        <>
          <Field required label={t("Rating.name")} error={fieldErrors.name}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field required label={t("Rating.phone")} error={fieldErrors.phone}>
            <Input type="tel" inputMode="tel" placeholder="01012345678" value={phone} onChange={(e) => setPhone(e.target.value)} dir="ltr" />
          </Field>
        </>
      )}
      <Field label={t("Rating.comment")} error={fieldErrors.comment}>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={1000}
          rows={3}
          className="w-full border border-input bg-transparent p-2.5 text-xs outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50"
        />
      </Field>
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? t("Rating.sending") : t("Rating.submit")}
      </Button>
    </form>
  );
}
