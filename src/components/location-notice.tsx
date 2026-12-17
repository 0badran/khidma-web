"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { MapPinAreaIcon, XIcon } from "@phosphor-icons/react";
import { useLocationCheck } from "@/components/location-check";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

const DISMISS_KEY = "khidma-location-notice-dismissed";

/** Info notice for visitors outside the served area. It never blocks the page. */
export function LocationNotice() {
  const t = useTranslations();
  const { status } = useLocationCheck();
  // The notice only renders once the client check resolves, so reading the
  // session flag in the initializer cannot change the hydrated markup.
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return sessionStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  // Shown whenever the visitor is not confirmed inside the served area: the API
  // said they are outside, or the check never resolved (permission denied, no
  // geolocation support, timeout, or a failed request).
  const outside = status === "unsupported" || status === "fallback";
  if (!outside || dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Storage unavailable.
    }
  };

  return (
    <Alert className="border-primary/30 bg-primary/10">
      <MapPinAreaIcon className="text-primary!" />
      <AlertTitle>{t("Location.outsideNoticeTitle")}</AlertTitle>
      <AlertDescription>{t("Location.outsideNoticeBody")}</AlertDescription>
      <AlertAction>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t("Location.dismiss")}
          onClick={dismiss}
        >
          <XIcon />
        </Button>
      </AlertAction>
    </Alert>
  );
}
