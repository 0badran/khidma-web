import { getTranslations } from "next-intl/server";
import { LoginForm } from "@/components/login-form";

export default async function LoginPage() {
  const t = await getTranslations();
  return (
    <main className="container flex max-w-sm flex-1 flex-col gap-6 py-8">
      <h1 className="text-2xl font-bold">{t("Login.title")}</h1>
      <LoginForm />
    </main>
  );
}
