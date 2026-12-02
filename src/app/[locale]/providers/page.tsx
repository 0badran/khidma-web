import { Suspense } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect, Link } from "@/i18n/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormSelect } from "@/components/form-select";
import { ProviderCitySync } from "@/components/provider-city-sync";
import { ProviderCard } from "@/components/provider-card";
import { SUPPORTED_LOCATION } from "@/lib/api-contract";
import {
  getCategories,
  getProviders,
  MaintenanceError,
} from "@/lib/api";

const PAGE_SIZE = 12;

export default async function ProvidersPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    categoryId?: string;
    governorateId?: string;
    cityId?: string;
    page?: string;
  }>;
}) {
  const locale = await getLocale();
  const t = await getTranslations();
  const { q, categoryId, governorateId, cityId, page } = await searchParams;
  const pageNumber = Math.max(1, Number(page) || 1);
  const activeGovId = governorateId || String(SUPPORTED_LOCATION.governorateId);
  const activeCityId = cityId || String(SUPPORTED_LOCATION.cityId);

  let categories, result;
  try {
    [categories, result] = await Promise.all([
      getCategories(locale),
      getProviders(locale, {
        q,
        categoryId,
        governorateId: activeGovId,
        cityId: activeCityId,
        page: pageNumber,
        limit: PAGE_SIZE,
      }),
    ]);
  } catch (error) {
    if (error instanceof MaintenanceError) {
      return redirect({ href: "/maintenance", locale });
    }
    throw error;
  }

  const pageHref = (target: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (categoryId) params.set("categoryId", categoryId);
    if (governorateId) params.set("governorateId", governorateId);
    if (cityId) params.set("cityId", cityId);
    params.set("page", String(target));
    return `/providers?${params}`;
  };
  const { page: currentPage, totalPages } = result.meta;
  const hasNext = currentPage < totalPages;

  return (
    <main className="container flex flex-1 flex-col gap-6 py-8">
      <h1 className="text-2xl font-bold">{t("Providers.title")}</h1>
      <div className="flex flex-col gap-2">
        <form className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_auto]">
          <Input name="q" defaultValue={q} placeholder={t("Providers.searchPlaceholder")} />
          <FormSelect
            name="categoryId"
            defaultValue={categoryId ?? ""}
            ariaLabel={t("Providers.category")}
            className="w-full sm:min-w-40"
            options={[
              { value: "", label: t("Providers.allCategories") },
              ...categories.map((c) => ({ value: String(c.id), label: c.nameAr })),
            ]}
          />
          <Suspense>
            <ProviderCitySync activeCityId={activeCityId} />
          </Suspense>
          <Button type="submit">
            {t("Providers.apply")}
          </Button>
        </form>
        <p className="text-xs text-muted-foreground">{t("Providers.nabrouhOnlyNotice")}</p>
      </div>

      {result.providers.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">{t("Providers.empty")}</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
          {result.providers.map((provider) => (
            <ProviderCard key={provider.id} provider={provider} />
          ))}
        </div>
      )}

      <nav className="flex items-center justify-between gap-2">
        {currentPage > 1 ? (
          <Link href={pageHref(currentPage - 1)} className={buttonVariants({ variant: "outline" })}>
            {t("Providers.previous")}
          </Link>
        ) : (
          <span />
        )}
        {totalPages > 0 ? (
          <span className="text-sm text-muted-foreground">
            {t("Providers.pageOf", { page: currentPage, totalPages })}
          </span>
        ) : null}
        {hasNext ? (
          <Link href={pageHref(currentPage + 1)} className={buttonVariants({ variant: "outline" })}>
            {t("Providers.next")}
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </main>
  );
}
