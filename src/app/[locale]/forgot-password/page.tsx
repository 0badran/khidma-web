import { getTranslations } from "next-intl/server";
import { ForgotPasswordForm } from "@/components/forgot-password-form";

export default async function ForgotPasswordPage() {
  const t = await getTranslations();
  return (
    <main className="container flex max-w-sm flex-1 flex-col gap-6 py-8">
      <h1 className="text-2xl font-bold">{t("Forgot.title")}</h1>
      <ForgotPasswordForm />
    </main>
  );
}
