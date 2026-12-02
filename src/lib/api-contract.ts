export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessEnvelope<T = unknown> {
  success: true;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiErrorEnvelope {
  success: false;
  message: string;
  error: {
    code: string;
    message: string;
    fields?: Record<string, string[]>;
  };
}

export interface City {
  id: number;
  governorateId: number;
  nameAr: string;
  nameEn: string;
  governorateNameAr: string;
  governorateNameEn: string;
}

export interface LocationCheckRequest {
  lat: number;
  lng: number;
}

export type LocationCheckResponseData =
  | { supported: true; city: City }
  | { supported: false; city: null };

export const EGYPTIAN_PHONE_REGEX = /^01[0125]\d{8}$/;
export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 128;

export const SUPPORTED_LOCATION = {
  governorateId: 4,
  governorateNameAr: "الدقهلية",
  cityId: 155,
  cityNameAr: "نبروه",
} as const;

export type ApiResult<T = unknown> =
  | { ok: true; message: string; data?: T }
  | {
      ok: false;
      message: string;
      code?: string;
      fields?: Record<string, string[]>;
    };

export function backendUrl(path: string): string | null {
  const base = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "");
  if (!base) return null;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

export class ApiError extends Error {
  status: number;
  code: string;
  fields?: Record<string, string[]>;

  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string[]>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function isApiErrorEnvelope(value: unknown): value is ApiErrorEnvelope {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<ApiErrorEnvelope>;
  return (
    candidate.success === false &&
    typeof candidate.error === "object" &&
    candidate.error !== null &&
    typeof candidate.error.code === "string" &&
    typeof candidate.error.message === "string"
  );
}

export function isApiSuccessEnvelope<T = unknown>(
  value: unknown,
): value is ApiSuccessEnvelope<T> {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<ApiSuccessEnvelope<T>>;
  return candidate.success === true && "data" in candidate;
}

export function parseErrorEnvelope(
  body: unknown,
  fallback: string,
): { message: string; code?: string; fields?: Record<string, string[]> } {
  if (isApiErrorEnvelope(body)) {
    return {
      message: body.message || body.error.message || fallback,
      code: body.error.code,
      fields: body.error.fields,
    };
  }
  return { message: fallback };
}
