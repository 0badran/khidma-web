import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { RegisterForm } from "@/components/register-form";
import { getCategories, MaintenanceError } from "@/lib/api";

export default async function RegisterPage() {
  const locale = await getLocale();
  const t = await getTranslations();
  let categories;
  try {
    categories = await getCategories(locale);
  } catch (error) {
    if (error instanceof MaintenanceError) {
      return redirect({ href: "/maintenance", locale });
    }
    throw error;
  }
  return (
    <main className="container flex max-w-sm flex-1 flex-col gap-6 py-8">
      <h1 className="text-2xl font-bold">{t("Register.title")}</h1>
      <RegisterForm categories={categories} />
    </main>
  );
}
