import "server-only";

import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import {
  backendUrl,
  isApiSuccessEnvelope,
  type ApiErrorEnvelope,
} from "@/lib/api-contract";
import {
  clearSessionCookies,
  getAccessToken,
  getRefreshToken,
  refreshSession,
  setSessionCookies,
} from "@/lib/session";

type AuthMode = "none" | "required" | "optional" | "logout";
type SessionMode = "none" | "set" | "clear";
type RevalidateMode = "none" | "layout" | "provider";

type RouteSpec = {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  pattern: RegExp;
  auth: AuthMode;
  session: SessionMode;
  revalidate: RevalidateMode;
};

type TokensPayload = {
  token: string;
  refreshToken: string;
  expiresIn: number;
  user: unknown;
};

const ROUTE_SPECS: RouteSpec[] = [
  { method: "GET", pattern: /^\/cities$/, auth: "none", session: "none", revalidate: "none" },
  { method: "POST", pattern: /^\/auth\/register\/request-otp$/, auth: "none", session: "none", revalidate: "none" },
  { method: "POST", pattern: /^\/auth\/register\/verify-otp$/, auth: "none", session: "none", revalidate: "none" },
  { method: "POST", pattern: /^\/auth\/register$/, auth: "none", session: "set", revalidate: "layout" },
  { method: "POST", pattern: /^\/auth\/login$/, auth: "none", session: "set", revalidate: "layout" },
  { method: "POST", pattern: /^\/auth\/logout$/, auth: "logout", session: "clear", revalidate: "layout" },
  { method: "POST", pattern: /^\/auth\/forgot-password\/request-otp$/, auth: "none", session: "none", revalidate: "none" },
  { method: "POST", pattern: /^\/auth\/forgot-password\/reset$/, auth: "none", session: "none", revalidate: "none" },
  { method: "POST", pattern: /^\/auth\/change-password$/, auth: "required", session: "none", revalidate: "none" },
  { method: "POST", pattern: /^\/auth\/change-email\/request-otp$/, auth: "required", session: "none", revalidate: "none" },
  { method: "POST", pattern: /^\/auth\/change-email$/, auth: "required", session: "none", revalidate: "layout" },
  { method: "POST", pattern: /^\/auth\/change-phone$/, auth: "required", session: "none", revalidate: "layout" },
  { method: "DELETE", pattern: /^\/auth\/me$/, auth: "required", session: "clear", revalidate: "layout" },
  { method: "PATCH", pattern: /^\/providers\/me$/, auth: "required", session: "none", revalidate: "layout" },
  { method: "PATCH", pattern: /^\/customers\/me$/, auth: "required", session: "none", revalidate: "layout" },
  { method: "POST", pattern: /^\/uploads\/sign$/, auth: "required", session: "none", revalidate: "none" },
  { method: "POST", pattern: /^\/providers\/(\d+)\/ratings$/, auth: "optional", session: "none", revalidate: "provider" },
  { method: "DELETE", pattern: /^\/providers\/(\d+)\/ratings\/(\d+)$/, auth: "required", session: "none", revalidate: "provider" },
];

function errorResponse(status: number, code: string, message: string) {
  const body: ApiErrorEnvelope = {
    success: false,
    message,
    error: { code, message },
  };
  return NextResponse.json(body, { status });
}

function matchRoute(method: string, path: string) {
  for (const spec of ROUTE_SPECS) {
    if (spec.method !== method) continue;
    const match = spec.pattern.exec(path);
    if (match) return { spec, providerId: match[1] };
  }
  return null;
}

export async function forwardToBackend(
  request: NextRequest,
  segments: string[],
) {
  const path = `/${segments.join("/")}`;
  const matched = matchRoute(request.method, path);
  if (!matched) {
    return errorResponse(404, "NOT_FOUND", "المسار غير موجود.");
  }

  const upstreamUrl = backendUrl(path);
  if (!upstreamUrl) {
    return errorResponse(500, "INTERNAL_ERROR", "إعدادات الخادم غير مكتملة.");
  }
  const targetUrl =
    request.method === "GET"
      ? `${upstreamUrl}${request.nextUrl.search}`
      : upstreamUrl;

  const { spec, providerId } = matched;

  let bodyText: string | undefined;
  if (spec.auth === "logout") {
    const refresh = await getRefreshToken();
    bodyText = JSON.stringify(refresh ? { refreshToken: refresh } : {});
  } else if (request.method === "POST" || request.method === "PATCH") {
    const raw = await request.text();
    if (raw.trim().length > 0) {
      try {
        JSON.parse(raw);
        bodyText = raw;
      } catch {
        return errorResponse(400, "INVALID_JSON", "صيغة الطلب غير صالحة.");
      }
    }
  }

  let token: string | undefined;
  let hasSessionCookie = false;
  if (spec.auth === "required") {
    token = (await getAccessToken()) ?? (await refreshSession()) ?? undefined;
    if (!token) {
      await clearSessionCookies();
      return errorResponse(401, "UNAUTHORIZED", "يجب تسجيل الدخول أولاً.");
    }
  } else if (spec.auth === "optional") {
    const [access, refresh] = await Promise.all([
      getAccessToken(),
      getRefreshToken(),
    ]);
    hasSessionCookie = Boolean(access || refresh);
    if (hasSessionCookie) {
      token = access ?? (await refreshSession()) ?? undefined;
    }
  } else if (spec.auth === "logout") {
    token = await getAccessToken();
  }

  const send = (accessToken?: string) =>
    fetch(targetUrl, {
      method: request.method,
      headers: {
        "Content-Type": "application/json",
        "Accept-Language": "ar",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: bodyText,
      ...(request.method === "GET"
        ? { next: { revalidate: 3600 } }
        : { cache: "no-store" as const }),
    });

  try {
    let res = await send(token);
    const canRetry =
      spec.auth === "required" || (spec.auth === "optional" && hasSessionCookie);
    if (res.status === 401 && canRetry) {
      const renewed = await refreshSession();
      if (renewed) {
        token = renewed;
        res = await send(token);
      }
    }

    const json: unknown = await res.json().catch(() => null);

    if (res.status === 401 && canRetry) {
      await clearSessionCookies();
    }

    if (spec.session === "clear") {
      await clearSessionCookies();
      revalidatePath("/", "layout");
      if (json && typeof json === "object") {
        return NextResponse.json(json, { status: res.status });
      }
      return NextResponse.json(
        { success: true, message: "تم تسجيل الخروج بنجاح.", data: null },
        { status: 200 },
      );
    }

    if (res.ok && spec.session === "set" && isApiSuccessEnvelope<TokensPayload>(json)) {
      await setSessionCookies(json.data);
      revalidatePath("/", "layout");
      return NextResponse.json(
        { ...json, data: { user: json.data.user } },
        { status: res.status },
      );
    }

    if (res.ok) {
      if (spec.revalidate === "layout") revalidatePath("/", "layout");
      else if (spec.revalidate === "provider" && providerId) {
        revalidatePath(`/ar/providers/${providerId}`);
      }
    }

    if (json && typeof json === "object") {
      return NextResponse.json(json, { status: res.status });
    }
    return errorResponse(
      res.status || 502,
      "INTERNAL_ERROR",
      "استجابة غير متوقعة من الخادم.",
    );
  } catch {
    if (spec.auth === "logout") {
      await clearSessionCookies();
      revalidatePath("/", "layout");
      return NextResponse.json(
        { success: true, message: "تم تسجيل الخروج بنجاح.", data: null },
        { status: 200 },
      );
    }
    return errorResponse(502, "INTERNAL_ERROR", "تعذر الاتصال بالخادم.");
  }
}
