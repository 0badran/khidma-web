"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  ArrowClockwiseIcon,
  MapPinAreaIcon,
  SpinnerIcon,
} from "@phosphor-icons/react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { City } from "@/lib/api-contract";
import { checkLocation } from "@/lib/client-api";

const CACHE_KEY = "khidma-location-check";
const GEOLOCATION_TIMEOUT_MS = 10_000;
const GEOLOCATION_MAX_AGE_MS = 5 * 60 * 1000;

export type LocationStatus =
  | "idle"
  | "locating"
  | "checking"
  | "supported"
  | "unsupported"
  | "fallback";

type LocationState = {
  status: LocationStatus;
  city: City | null;
  message: string | null;
};

type CachedLocation =
  | { status: "supported"; city: City; message: string }
  | { status: "unsupported"; message: string };

type LocationContextValue = LocationState & {
  rechecking: boolean;
  recheck: () => void;
};

const INITIAL_STATE: LocationState = {
  status: "idle",
  city: null,
  message: null,
};

const LocationContext = createContext<LocationContextValue>({
  ...INITIAL_STATE,
  rechecking: false,
  recheck: () => {},
});

function readCachedLocation(): CachedLocation | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedLocation>;
    if (
      parsed.status === "supported" &&
      parsed.city &&
      typeof parsed.city.id === "number" &&
      typeof parsed.city.governorateId === "number" &&
      typeof parsed.message === "string"
    ) {
      return parsed as CachedLocation;
    }
    if (parsed.status === "unsupported" && typeof parsed.message === "string") {
      return parsed as CachedLocation;
    }
  } catch {
    // Storage unavailable or invalid.
  }
  return null;
}

function writeCachedLocation(value: CachedLocation) {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(value));
  } catch {
    // Storage unavailable.
  }
}

function clearCachedLocation() {
  try {
    sessionStorage.removeItem(CACHE_KEY);
  } catch {
    // Storage unavailable.
  }
}

function isValidCoordinates(lat: number, lng: number) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/** Provides shared geolocation check state and triggers the initial location check. */
export function LocationProvider({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const router = useRouter();
  const [state, setState] = useState<LocationState>(INITIAL_STATE);
  const [rechecking, setRechecking] = useState(false);
  const inFlightRef = useRef(false);

  const runCheck = useCallback(
    (manual: boolean) => {
      if (inFlightRef.current) return;
      if (typeof window === "undefined" || !("geolocation" in navigator)) {
        setState({ status: "fallback", city: null, message: null });
        setRechecking(false);
        return;
      }

      inFlightRef.current = true;
      if (manual) {
        clearCachedLocation();
        setRechecking(true);
      } else {
        setState((prev) =>
          prev.status === "unsupported"
            ? prev
            : { status: "locating", city: null, message: null },
        );
      }

      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;
          if (!isValidCoordinates(lat, lng)) {
            inFlightRef.current = false;
            setRechecking(false);
            setState((prev) =>
              prev.status === "unsupported"
                ? prev
                : { status: "fallback", city: null, message: null },
            );
            return;
          }

          if (!manual) {
            setState((prev) =>
              prev.status === "unsupported"
                ? prev
                : { status: "checking", city: null, message: null },
            );
          }

          const result = await checkLocation(
            { lat, lng },
            t("Location.checkFailed"),
          );

          inFlightRef.current = false;
          setRechecking(false);

          if (!result.ok) {
            if (result.code === "MAINTENANCE_MODE") {
              router.replace("/maintenance");
              return;
            }
            const fieldError =
              result.fields?.lat?.[0] ?? result.fields?.lng?.[0];
            toast.error(fieldError ?? result.message);
            setState((prev) =>
              prev.status === "unsupported"
                ? prev
                : { status: "fallback", city: null, message: null },
            );
            return;
          }

          if (result.data?.supported) {
            const next: CachedLocation = {
              status: "supported",
              city: result.data.city,
              message: result.message,
            };
            writeCachedLocation(next);
            setState(next);
            return;
          }

          const unsupportedMsg = result.message;
          writeCachedLocation({ status: "unsupported", message: unsupportedMsg });
          toast.warning(unsupportedMsg);
          setState({
            status: "unsupported",
            city: null,
            message: unsupportedMsg,
          });
        },
        () => {
          inFlightRef.current = false;
          setRechecking(false);
          // Permission denied, unavailable, or timed out: continue with fixed fallback city.
          setState({ status: "fallback", city: null, message: null });
        },
        {
          enableHighAccuracy: manual,
          timeout: GEOLOCATION_TIMEOUT_MS,
          maximumAge: manual ? 0 : GEOLOCATION_MAX_AGE_MS,
        },
      );
    },
    [router, t],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      const cached = readCachedLocation();
      if (cached) {
        if (cached.status === "supported") {
          setState({
            status: "supported",
            city: cached.city,
            message: cached.message,
          });
        } else {
          setState({
            status: "unsupported",
            city: null,
            message: cached.message,
          });
        }
        return;
      }
      runCheck(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [runCheck]);

  const recheck = useCallback(() => {
    runCheck(true);
  }, [runCheck]);

  return (
    <LocationContext.Provider value={{ ...state, rechecking, recheck }}>
      {children}
    </LocationContext.Provider>
  );
}

/** Reads the current geolocation availability check state and retry action. */
export function useLocationCheck() {
  return useContext(LocationContext);
}

/** Blocks page content with the server message when the detected location is out of scope. */
export function LocationGate({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const pathname = usePathname();
  const { status, message, rechecking, recheck } = useLocationCheck();

  if (status === "unsupported" && pathname !== "/maintenance") {
    return (
      <main className="container flex flex-1 flex-col items-center justify-center py-8">
        <div className="flex w-full max-w-md flex-col gap-4">
          <Alert className="p-4">
            <MapPinAreaIcon className="text-primary" />
            <AlertTitle className="text-sm">
              {t("Location.blockedTitle")}
            </AlertTitle>
            <AlertDescription className="text-sm">
              {message ?? t("Location.checkFailed")}
            </AlertDescription>
          </Alert>
          <Button
            type="button"
            variant="outline"
            disabled={rechecking}
            onClick={recheck}
            className="w-full"
          >
            {rechecking ? (
              <SpinnerIcon className="animate-spin" data-icon="inline-start" />
            ) : (
              <ArrowClockwiseIcon data-icon="inline-start" />
            )}
            {rechecking ? t("Location.checking") : t("Location.recheck")}
          </Button>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
