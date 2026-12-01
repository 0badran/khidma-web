"use client";

import { useEffect, useState } from "react";
import { isApiSuccessEnvelope } from "@/lib/api-contract";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";

export type CityChoice = { id: string; governorateId: string; label: string };

type ApiCity = {
  id: number;
  governorateId: number;
  nameAr: string;
  nameEn: string;
  governorateNameAr: string;
  governorateNameEn: string;
};

// Live city search against the API. The label carries the governorate name
// unless the list is already narrowed to one governorate.
export function CityCombobox({
  cityId,
  governorateId,
  onSelect,
  placeholder,
  emptyText,
  ariaLabel,
  className,
  disabled = false,
  defaultLabel,
}: {
  cityId: string;
  governorateId?: string;
  onSelect: (city: CityChoice | null) => void;
  placeholder: string;
  emptyText: string;
  ariaLabel: string;
  className?: string;
  disabled?: boolean;
  defaultLabel?: string;
}) {
  const [selected, setSelected] = useState<CityChoice | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<CityChoice[]>([]);
  const [loading, setLoading] = useState(false);

  const toChoice = (c: ApiCity, withGovernorate: boolean): CityChoice => ({
    id: String(c.id),
    governorateId: String(c.governorateId),
    label: withGovernorate ? `${c.nameAr}، ${c.governorateNameAr}` : c.nameAr,
  });

  const fixedChoice: CityChoice | null =
    disabled && cityId && defaultLabel
      ? { id: cityId, governorateId: governorateId ?? "", label: defaultLabel }
      : null;

  // The parent cleared the city: reset the field.
  if (!cityId && selected) {
    setSelected(null);
    setQuery("");
  }

  // The parent set a city this field has not seen (a restored draft or the saved profile): look up its name.
  useEffect(() => {
    if ((disabled && defaultLabel) || !cityId || selected?.id === cityId) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const params = new URLSearchParams({ id: cityId, locale: "ar" });
        const res = await fetch(`/api/cities?${params}`, { signal: controller.signal });
        if (!res.ok) return;
        const json: unknown = await res.json().catch(() => null);
        if (!isApiSuccessEnvelope<ApiCity[]>(json)) return;
        const found = json.data[0];
        if (!found) return;
        const choice = toChoice(found, true);
        setSelected(choice);
        setQuery(choice.label);
      } catch {
        // The field stays empty; the user can pick again.
      }
    })();
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityId, disabled, defaultLabel]);

  const searching = !selected || query !== selected.label;

  useEffect(() => {
    if (!open || disabled) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ locale: "ar" });
        if (governorateId) params.set("governorateId", governorateId);
        if (searching && query) params.set("q", query);
        const res = await fetch(`/api/cities?${params}`, { signal: controller.signal });
        if (!res.ok) throw new Error("lookup failed");
        const json: unknown = await res.json().catch(() => null);
        if (!isApiSuccessEnvelope<ApiCity[]>(json)) throw new Error("lookup failed");
        setItems(json.data.map((c) => toChoice(c, !governorateId)));
      } catch (error) {
        if ((error as Error).name !== "AbortError") setItems([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, query, governorateId, disabled]);

  const activeValue = fixedChoice ?? (cityId ? selected : null);
  const activeInput = fixedChoice ? fixedChoice.label : query;

  return (
    <Combobox
      items={items}
      filter={null}
      disabled={disabled}
      value={activeValue}
      onValueChange={(value: CityChoice | null) => {
        if (disabled) return;
        setSelected(value);
        setQuery(value?.label ?? "");
        onSelect(value);
      }}
      inputValue={activeInput}
      onInputValueChange={(value) => {
        if (!disabled) setQuery(value);
      }}
      open={disabled ? false : open}
      onOpenChange={(next) => {
        if (!disabled) setOpen(next);
      }}
      itemToStringLabel={(item: CityChoice) => item.label}
      isItemEqualToValue={(a: CityChoice, b: CityChoice) => a.id === b.id}
    >
      <ComboboxInput
        placeholder={placeholder}
        aria-label={ariaLabel}
        disabled={disabled}
        showTrigger={!disabled}
        showClear={Boolean(cityId) && !disabled}
        className={className}
      />
      <ComboboxContent>
        <ComboboxEmpty>{loading ? "..." : emptyText}</ComboboxEmpty>
        <ComboboxList>
          {(item: CityChoice) => (
            <ComboboxItem key={item.id} value={item}>
              {item.label}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
