import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { ActiveLink } from "@/components/active-link";
import { Suspense } from "react";
import { UserMenu } from "@/components/user-menu";
import { ThemeToggle } from "@/components/theme-toggle";

export async function SiteHeader() {
  const t = await getTranslations();
  return (
    <header className="border-b">
      <div className="container flex items-center justify-between gap-x-2 lg:gap-x-4 py-2">
        <Link href="/" className="shrink-0">
          <Image
            src="/logo.png"
            alt={t("Header.brand")}
            width={40}
            height={60}
            unoptimized
            className="h-12 w-auto sm:h-16"
          />
        </Link>
        <nav className="flex items-center gap-1 sm:gap-2 text-sm">
          <ActiveLink href="/providers">{t("Header.providers")}</ActiveLink>
          <Suspense>
            <UserMenu />
          </Suspense>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
