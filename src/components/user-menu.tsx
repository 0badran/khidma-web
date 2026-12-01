import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { buttonVariants } from "@/components/ui/button";
import { LogoutButton } from "@/components/logout-button";
import { getSessionUser } from "@/lib/session";

export async function UserMenu() {
  const t = await getTranslations("Header");
  const user = await getSessionUser();

  if (!user) {
    return (
      <>
        <Link href="/login" className={buttonVariants({ variant: "ghost" })}>
          {t("login")}
        </Link>
        <Link href="/register" className={buttonVariants()}>
          {t("register")}
        </Link>
      </>
    );
  }

  return (
    <>
      <Link href="/account" className="text-muted-foreground hover:text-foreground">
        {user.name}
      </Link>
      <LogoutButton />
    </>
  );
}
