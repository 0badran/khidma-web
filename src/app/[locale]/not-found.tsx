import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  const t = useTranslations();
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-4 text-center">
      <h1 className="text-2xl font-bold">{t("NotFound.title")}</h1>
      <p className="text-muted-foreground">{t("NotFound.body")}</p>
      <Link href="/" className={buttonVariants()}>
        {t("NotFound.back")}
      </Link>
    </main>
  );
}
