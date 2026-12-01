"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { CityCombobox } from "@/components/city-combobox";
import { FormSelect } from "@/components/form-select";
import { SUPPORTED_LOCATION } from "@/lib/api-contract";

type Named = { id: number; nameAr: string; nameEn: string };

export function LocationFilter({
  governorates,
  initialGovernorateId,
  initialCityId,
  disabled = false,
}: {
  governorates: Named[];
  initialGovernorateId: string;
  initialCityId: string;
  disabled?: boolean;
}) {
  const t = useTranslations("Providers");
  const [governorateId, setGovernorateId] = useState(
    disabled ? String(SUPPORTED_LOCATION.governorateId) : initialGovernorateId,
  );
  const [cityId, setCityId] = useState(
    disabled ? String(SUPPORTED_LOCATION.cityId) : initialCityId,
  );

  const activeGovId = disabled ? String(SUPPORTED_LOCATION.governorateId) : governorateId;
  const activeCityId = disabled ? String(SUPPORTED_LOCATION.cityId) : cityId;

  const hasSupportedGov = governorates.some(
    (g) => g.id === SUPPORTED_LOCATION.governorateId,
  );
  const items = [
    ...(disabled ? [] : [{ value: "", label: t("allGovernorates") }]),
    ...governorates.map((g) => ({ value: String(g.id), label: g.nameAr })),
    ...(disabled && !hasSupportedGov
      ? [
          {
            value: String(SUPPORTED_LOCATION.governorateId),
            label: SUPPORTED_LOCATION.governorateNameAr,
          },
        ]
      : []),
  ];

  return (
    <>
      <FormSelect
        name={disabled ? undefined : "governorateId"}
        value={activeGovId}
        options={items}
        ariaLabel={t("governorate")}
        className="h-9 w-full sm:min-w-40"
        disabled={disabled}
        onValueChange={(next) => {
          if (disabled) return;
          setGovernorateId(next);
          if (next && cityId) setCityId("");
        }}
      />
      {disabled ? null : <input type="hidden" name="cityId" value={activeCityId} />}
      <CityCombobox
        cityId={activeCityId}
        governorateId={activeGovId}
        disabled={disabled}
        defaultLabel={disabled ? SUPPORTED_LOCATION.cityNameAr : undefined}
        onSelect={(city) => {
          if (disabled) return;
          setCityId(city?.id ?? "");
          if (city) {
            setGovernorateId(city.governorateId);
          }
        }}
        placeholder={t("citySearch")}
        emptyText={t("cityEmpty")}
        ariaLabel={t("city")}
        className="h-9"
      />
    </>
  );
}
