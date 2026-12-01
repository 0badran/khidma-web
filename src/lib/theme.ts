import { backendUrl, isApiSuccessEnvelope } from "@/lib/api-contract";

export type Theme = {
  light: Record<string, string>;
  dark: Record<string, string>;
};

// The API returns the theme using the same variable names as globals.css
// (without the `--` prefix). On any failure we return null and the site
// falls back to the defaults baked into globals.css.
export async function getTheme(): Promise<Theme | null> {
  const url = backendUrl("/settings/public");
  if (!url) return null;
  try {
    const res = await fetch(url, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;
    const json: unknown = await res.json().catch(() => null);
    if (!isApiSuccessEnvelope<{ theme?: Theme }>(json)) return null;
    return json.data?.theme ?? null;
  } catch {
    return null;
  }
}

export function themeToCss(theme: Theme): string {
  const toVars = (mode: Record<string, string>) =>
    Object.entries(mode)
      .map(([key, value]) => `  --${key}: ${value};`)
      .join("\n");
  return `:root {\n${toVars(theme.light)}\n}\n.dark {\n${toVars(theme.dark)}\n}`;
}
