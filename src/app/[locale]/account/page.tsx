import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { AccountForm } from "@/components/account-form";
import { getCategories, getGovernorates, MaintenanceError } from "@/lib/api";
import { getMe } from "@/lib/session";

export default async function AccountPage() {
  const locale = await getLocale();
  const t = await getTranslations();
  const me = await getMe();
  if (!me || me.user.role === "admin") {
    return redirect({ href: "/login", locale });
  }

  let categories, governorates;
  try {
    [categories, governorates] = await Promise.all([
      getCategories(locale),
      getGovernorates(locale),
    ]);
  } catch (error) {
    if (error instanceof MaintenanceError) {
      return redirect({ href: "/maintenance", locale });
    }
    throw error;
  }

  return (
    <main className="container flex max-w-md flex-1 flex-col gap-6 py-8">
      <h1 className="text-2xl font-bold">{t("Account.title")}</h1>
      {me.provider ? (
        <>
          {me.provider.isActive ? null : (
            <p role="alert" className="border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              {t("Account.inactive")}
            </p>
          )}
          <Link href={`/providers/${me.user.id}`} className="w-fit text-sm text-primary underline-offset-4 hover:underline">
            {t("Account.viewPublic")}
          </Link>
        </>
      ) : null}
      <AccountForm
        data={{
          role: me.user.role,
          name: me.user.name,
          email: me.user.email,
          phone: me.user.phone,
          birthDate: me.user.birthDate ?? "",
          customerCityId: me.city?.id ?? null,
          provider: me.provider,
        }}
        categories={categories}
        governorates={governorates}
       
      />
    </main>
  );
}
