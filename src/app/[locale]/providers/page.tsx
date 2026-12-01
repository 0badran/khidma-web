import { getLocale, getTranslations } from "next-intl/server";
import { redirect, Link } from "@/i18n/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormSelect } from "@/components/form-select";
import { LocationFilter } from "@/components/location-filter";
import { ProviderCard } from "@/components/provider-card";
import { SUPPORTED_LOCATION } from "@/lib/api-contract";
import {
  getCategories,
  getGovernorates,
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
    page?: string;
  }>;
}) {
  const locale = await getLocale();
  const t = await getTranslations("Providers");
  const { q, categoryId, page } = await searchParams;
  const pageNumber = Math.max(1, Number(page) || 1);
  const fixedGovId = String(SUPPORTED_LOCATION.governorateId);
  const fixedCityId = String(SUPPORTED_LOCATION.cityId);

  let categories, governorates, result;
  try {
    [categories, governorates, result] = await Promise.all([
      getCategories(locale),
      getGovernorates(locale),
      getProviders(locale, {
        q,
        categoryId,
        governorateId: fixedGovId,
        cityId: fixedCityId,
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
    params.set("page", String(target));
    return `/providers?${params}`;
  };
  const { page: currentPage, totalPages } = result.meta;
  const hasNext = currentPage < totalPages;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 py-8">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <div className="flex flex-col gap-2">
        <form className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_auto_auto_auto]">
          <Input name="q" defaultValue={q} placeholder={t("searchPlaceholder")} className="h-9" />
          <FormSelect
            name="categoryId"
            defaultValue={categoryId ?? ""}
            ariaLabel={t("category")}
            className="h-9 w-full sm:min-w-40"
            options={[
              { value: "", label: t("allCategories") },
              ...categories.map((c) => ({ value: String(c.id), label: c.nameAr })),
            ]}
          />
          <LocationFilter
            governorates={governorates}
            initialGovernorateId={fixedGovId}
            initialCityId={fixedCityId}
            disabled
          />
          <Button type="submit" size="lg">
            {t("apply")}
          </Button>
        </form>
        <p className="text-xs text-muted-foreground">{t("nabrouhOnlyNotice")}</p>
      </div>

      {result.providers.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">{t("empty")}</p>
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
            {t("previous")}
          </Link>
        ) : (
          <span />
        )}
        {totalPages > 0 ? (
          <span className="text-sm text-muted-foreground">
            {t("pageOf", { page: currentPage, totalPages })}
          </span>
        ) : null}
        {hasNext ? (
          <Link href={pageHref(currentPage + 1)} className={buttonVariants({ variant: "outline" })}>
            {t("next")}
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </main>
  );
}
