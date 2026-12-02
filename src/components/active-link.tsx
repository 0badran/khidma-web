"use client";

import type { ComponentProps } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

type ActiveLinkProps = ComponentProps<typeof Link> & {
  activeClassName?: string;
  exact?: boolean;
};

/** Navigation link that marks the active route with `aria-current="page"` and active styles. */
export function ActiveLink({
  href,
  className,
  activeClassName,
  exact = false,
  ...props
}: ActiveLinkProps) {
  const pathname = usePathname() ?? "/";
  const rawTarget = typeof href === "string" ? href : (href.pathname ?? "");
  const target = rawTarget.split(/[?#]/)[0] || "/";
  const isActive =
    exact || target === "/"
      ? pathname === target
      : pathname === target || pathname.startsWith(`${target}/`);

  return (
    <Link
      href={href}
      aria-current={isActive ? "page" : undefined}
      data-active={isActive || undefined}
      className={cn(
        "transition-colors hover:text-primary",
        className,
        isActive && (activeClassName ?? "font-medium text-primary"),
      )}
      {...props}
    />
  );
}
