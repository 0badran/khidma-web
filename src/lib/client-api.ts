import {
  isApiSuccessEnvelope,
  parseErrorEnvelope,
  type ApiResult,
} from "@/lib/api-contract";

export type UploadSignature = {
  uploadUrl: string;
  apiKey: string;
  signature: string;
  params: Record<string, string>;
};

async function requestJson<T = unknown>(
  path: string,
  options: {
    method: "POST" | "PATCH" | "DELETE";
    body?: unknown;
    fallback: string;
  },
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method: options.method,
      headers:
        options.body === undefined
          ? undefined
          : { "Content-Type": "application/json" },
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: "same-origin",
    });
    const json: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      return { ok: false, ...parseErrorEnvelope(json, options.fallback) };
    }
    if (!isApiSuccessEnvelope<T>(json)) {
      return { ok: false, message: options.fallback };
    }
    return { ok: true, message: json.message, data: json.data };
  } catch {
    return { ok: false, message: options.fallback };
  }
}

export function requestRegisterOtp(email: string, fallback: string) {
  return requestJson<null>("/api/auth/register/request-otp", {
    method: "POST",
    body: { email },
    fallback,
  });
}

export function verifyRegisterOtp(email: string, otp: string, fallback: string) {
  return requestJson<{ verificationToken: string }>("/api/auth/register/verify-otp", {
    method: "POST",
    body: { email, otp },
    fallback,
  });
}

export function registerUser(body: Record<string, unknown>, fallback: string) {
  return requestJson<{ user: { id: number; role: string } }>("/api/auth/register", {
    method: "POST",
    body,
    fallback,
  });
}

export function loginUser(
  body: { identifier: string; password: string },
  fallback: string,
) {
  return requestJson<{ user: { id: number; role: string } }>("/api/auth/login", {
    method: "POST",
    body,
    fallback,
  });
}

export function logoutUser(fallback: string) {
  return requestJson<null>("/api/auth/logout", {
    method: "POST",
    fallback,
  });
}

export function forgotPasswordRequest(email: string, fallback: string) {
  return requestJson<null>("/api/auth/forgot-password/request-otp", {
    method: "POST",
    body: { email },
    fallback,
  });
}

export function forgotPasswordReset(
  body: { email: string; otp: string; newPassword: string },
  fallback: string,
) {
  return requestJson<null>("/api/auth/forgot-password/reset", {
    method: "POST",
    body,
    fallback,
  });
}

export function updateProfile(
  role: "customer" | "provider",
  body: Record<string, unknown>,
  fallback: string,
) {
  const path = role === "provider" ? "/api/providers/me" : "/api/customers/me";
  return requestJson<null>(path, {
    method: "PATCH",
    body,
    fallback,
  });
}

export async function signPhotoUpload(
  fallback: string,
): Promise<
  | { ok: true; sign: UploadSignature }
  | { ok: false; code?: string; message: string }
> {
  const out = await requestJson<UploadSignature>("/api/uploads/sign", {
    method: "POST",
    body: { purpose: "provider" },
    fallback,
  });
  if (!out.ok) return { ok: false, code: out.code, message: out.message };
  if (!out.data) return { ok: false, message: fallback };
  return { ok: true, sign: out.data };
}

export function deleteAccount(fallback: string) {
  return requestJson<null>("/api/auth/me", {
    method: "DELETE",
    fallback,
  });
}

export function submitRating(
  providerId: number,
  body: { stars: number; comment?: string; name?: string; phone?: string },
  fallback: string,
) {
  return requestJson<{ id: number }>(`/api/providers/${providerId}/ratings`, {
    method: "POST",
    body,
    fallback,
  });
}

export function deleteRating(
  providerId: number,
  ratingId: number,
  fallback: string,
) {
  return requestJson<null>(`/api/providers/${providerId}/ratings/${ratingId}`, {
    method: "DELETE",
    fallback,
  });
}

export function changePassword(
  body: { currentPassword: string; newPassword: string },
  fallback: string,
) {
  return requestJson<null>("/api/auth/change-password", {
    method: "POST",
    body,
    fallback,
  });
}

export function changeEmailRequest(
  body: { newEmail: string; password: string },
  fallback: string,
) {
  return requestJson<null>("/api/auth/change-email/request-otp", {
    method: "POST",
    body,
    fallback,
  });
}

export function changeEmail(
  body: { newEmail: string; otp: string },
  fallback: string,
) {
  return requestJson<{ email: string }>("/api/auth/change-email", {
    method: "POST",
    body,
    fallback,
  });
}

export function changePhone(
  body: { newPhone: string; password: string },
  fallback: string,
) {
  return requestJson<{ phone: string }>("/api/auth/change-phone", {
    method: "POST",
    body,
    fallback,
  });
}
