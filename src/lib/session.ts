import "server-only";
import { cookies } from "next/headers";
import { backendUrl, isApiSuccessEnvelope } from "@/lib/api-contract";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  accessCookieOptions,
  refreshCookieOptions,
} from "@/lib/session-cookies";

export type SessionUser = {
  id: number;
  role: "customer" | "provider" | "admin";
  name: string;
  phone: string;
  email: string;
  birthDate: string | null;
  cityId?: number | null;
};

export async function setSessionCookies(tokens: {
  token: string;
  refreshToken: string;
  expiresIn: number;
}) {
  const store = await cookies();
  store.set(ACCESS_COOKIE, tokens.token, accessCookieOptions(tokens.expiresIn));
  store.set(REFRESH_COOKIE, tokens.refreshToken, refreshCookieOptions);
}

export async function clearSessionCookies() {
  const store = await cookies();
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
}

export async function getAccessToken() {
  return (await cookies()).get(ACCESS_COOKIE)?.value;
}

export async function getRefreshToken() {
  return (await cookies()).get(REFRESH_COOKIE)?.value;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const me = await getMe();
  return me?.user ?? null;
}

export type ProviderProfile = {
  categoryId: number;
  cityId: number;
  governorateId: number;
  photoUrl: string | null;
  yearsOfExperience: number | null;
  bio: string | null;
  isActive: boolean;
};

type MeResponse = {
  user: SessionUser;
  provider?: ProviderProfile;
  city?: { id: number; governorateId: number } | null;
};

export async function getMe(): Promise<{
  user: SessionUser;
  provider: ProviderProfile | null;
  city: { id: number; governorateId: number } | null;
} | null> {
  const token = await getAccessToken();
  const url = backendUrl("/auth/me");
  if (!token || !url) return null;
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json: unknown = await res.json().catch(() => null);
    if (!isApiSuccessEnvelope<MeResponse>(json) || !json.data?.user) return null;
    return {
      user: json.data.user,
      provider: json.data.provider ?? null,
      city: json.data.city ?? null,
    };
  } catch {
    return null;
  }
}

export async function refreshSession(): Promise<string | null> {
  const refresh = await getRefreshToken();
  const url = backendUrl("/auth/refresh");
  if (!refresh || !url) return null;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: refresh }),
      cache: "no-store",
    });
    if (!res.ok) {
      if (res.status === 401) await clearSessionCookies();
      return null;
    }
    const json: unknown = await res.json().catch(() => null);
    if (
      !isApiSuccessEnvelope<{ token: string; refreshToken: string; expiresIn: number }>(
        json,
      )
    ) {
      return null;
    }
    await setSessionCookies(json.data);
    return json.data.token;
  } catch {
    return null;
  }
}
