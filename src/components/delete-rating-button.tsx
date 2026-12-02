"use client";

import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteRating } from "@/lib/client-api";

export function DeleteRatingButton({
  providerId,
  ratingId,
}: {
  providerId: number;
  ratingId: number;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);

  const onDelete = () => {
    startTransition(async () => {
      const result = await deleteRating(providerId, ratingId, t("Rating.deleteFailed"));
      if (result.ok) {
        toast.success(result.message);
        router.refresh();
        return;
      }
      toast.error(result.message);
      if (result.code === "RATING_NOT_FOUND") {
        router.refresh();
      } else if (result.code === "UNAUTHORIZED" || result.code === "REFRESH_INVALID") {
        router.replace("/login");
        router.refresh();
      }
    });
  };

  return (
    <div className="flex flex-col gap-2">
      {confirming ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="destructive" size="sm" disabled={pending} onClick={onDelete}>
            {t("Rating.deleteConfirm")}
          </Button>
          <Button variant="outline" size="sm" disabled={pending} onClick={() => setConfirming(false)}>
            {t("Rating.cancel")}
          </Button>
        </div>
      ) : (
        <Button variant="outline" size="sm" className="w-fit" onClick={() => setConfirming(true)}>
          {t("Rating.delete")}
        </Button>
      )}
    </div>
  );
}
