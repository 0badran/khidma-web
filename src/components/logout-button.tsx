"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { logoutUser } from "@/lib/client-api";

/** Signs out the active user, shows the server message, and navigates home. */
export function LogoutButton() {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const onLogout = () => {
    startTransition(async () => {
      const result = await logoutUser(t("Header.logoutSuccess"));
      if (result.ok) {
        toast.success(result.message);
      } else {
        toast.error(result.message);
      }
      router.replace("/");
      router.refresh();
    });
  };

  return (
    <Button type="button" variant="outline" disabled={pending} onClick={onLogout}>
      {t("Header.logout")}
    </Button>
  );
}
