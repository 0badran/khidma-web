"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations();
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-4 text-center">
      <h1 className="text-2xl font-bold">{t("Error.title")}</h1>
      <p className="text-muted-foreground">{t("Error.body")}</p>
      <Button onClick={reset}>
        {t("Error.retry")}
      </Button>
    </main>
  );
}
