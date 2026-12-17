import { SiteHeader } from "@/components/site-header";
import { LocationProvider } from "@/components/location-check";
import { LocationNotice } from "@/components/location-notice";
import { ThemeProvider } from "@/components/theme-provider";
import { DirectionProvider } from "@/components/ui/direction";
import { Toaster } from "@/components/ui/sonner";
import { routing } from "@/i18n/routing";
import { getTheme, themeToCss } from "@/lib/theme";
import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { Cairo } from "next/font/google";
import { notFound } from "next/navigation";
import "../globals.css";

const cairo = Cairo({
  variable: "--font-cairo",
  subsets: ["arabic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "خدمة", template: "%s | خدمة" },
  description: "احجز خدمات الصيانة المنزلية بسهولة",
  appleWebApp: { capable: true, title: "خدمة", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#0F4C81",
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  const direction = "rtl";
  const theme = await getTheme();

  return (
    <html
      lang="ar"
      dir={direction}
      suppressHydrationWarning
      className={`${cairo.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {theme ? (
          <style
            id="khidma-theme"
            dangerouslySetInnerHTML={{ __html: themeToCss(theme) }}
          />
        ) : null}
        <ThemeProvider>
          <DirectionProvider direction={direction}>
            <NextIntlClientProvider>
              <LocationProvider>
                <SiteHeader />
                <LocationNotice />
                {children}
                <Toaster position="top-center" dir={direction} richColors />
              </LocationProvider>
            </NextIntlClientProvider>
          </DirectionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
