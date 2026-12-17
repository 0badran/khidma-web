"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/i18n/navigation";
import { useLocationCheck } from "@/components/location-check";
import { SUPPORTED_LOCATION } from "@/lib/api-contract";

/** Syncs URL filters when geolocation resolves to a supported city other than the default fallback. */
export function ProviderCitySync({ activeCityId }: { activeCityId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { city } = useLocationCheck();

  useEffect(() => {
    if (!city) return;
    if (city.id === SUPPORTED_LOCATION.cityId) return;
    if (String(city.id) === activeCityId) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("governorateId", String(city.governorateId));
    params.set("cityId", String(city.id));
    params.delete("page");
    router.replace(`/providers?${params}`);
  }, [activeCityId, city, router, searchParams]);

  if (!city || city.id === SUPPORTED_LOCATION.cityId) return null;
  return (
    <>
      <input type="hidden" name="governorateId" value={String(city.governorateId)} />
      <input type="hidden" name="cityId" value={String(city.id)} />
    </>
  );
}
