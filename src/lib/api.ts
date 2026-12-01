import {
  ApiError,
  backendUrl,
  isApiErrorEnvelope,
  isApiSuccessEnvelope,
  type PaginationMeta,
} from "@/lib/api-contract";

export class MaintenanceError extends Error {}

export type Category = {
  id: number;
  nameAr: string;
  nameEn: string;
  imageUrl: string;
  sortOrder: number;
};

export type Banner = {
  id: number;
  imageUrl: string;
  titleAr: string | null;
  titleEn: string | null;
  linkUrl: string | null;
  sortOrder: number;
};

export type Governorate = { id: number; nameAr: string; nameEn: string };

export type City = {
  id: number;
  governorateId: number;
  nameAr: string;
  nameEn: string;
  governorateNameAr: string;
  governorateNameEn: string;
};

export type Provider = {
  id: number;
  name: string;
  age: number | null;
  cityId: number;
  cityNameAr: string;
  cityNameEn: string;
  governorateId: number;
  governorateNameAr: string;
  governorateNameEn: string;
  photoUrl: string;
  yearsOfExperience: number | null;
  categoryId: number;
  categoryNameAr: string;
  categoryNameEn: string;
  avgRating: number | null;
  ratingsCount: number;
};

export type ProviderDetails = Provider & {
  bio: string | null;
  phone: string;
  callUrl: string;
  whatsappUrl: string;
};

export type Rating = {
  id: number;
  raterName: string;
  stars: number;
  comment: string | null;
  createdAt: string;
  mine: boolean;
};

export type ProviderFilters = {
  q?: string;
  categoryId?: string;
  governorateId?: string;
  cityId?: string;
  page?: number;
  limit?: number;
};

async function apiGet<T>(
  path: string,
  locale: string,
  options: { revalidate?: number; token?: string } = {},
): Promise<{ data: T; meta?: PaginationMeta } | null> {
  const url = backendUrl(path);
  if (!url) throw new Error("NEXT_PUBLIC_API_URL is not set");
  const { revalidate = 60, token } = options;
  const res = await fetch(url, {
    headers: {
      "Accept-Language": locale,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(token ? { cache: "no-store" as const } : { next: { revalidate } }),
  });
  if (res.status === 503) throw new MaintenanceError();
  if (res.status === 404) return null;

  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    if (isApiErrorEnvelope(json)) {
      if (json.error.code === "MAINTENANCE_MODE") throw new MaintenanceError();
      throw new ApiError(
        res.status,
        json.error.code,
        json.message || json.error.message,
        json.error.fields,
      );
    }
    throw new ApiError(res.status, "HTTP_ERROR", `API ${path} failed with ${res.status}`);
  }
  if (!isApiSuccessEnvelope<T>(json)) {
    throw new ApiError(
      res.status,
      "INVALID_RESPONSE",
      `API ${path} returned an invalid response envelope`,
    );
  }
  return { data: json.data, meta: json.meta };
}

export async function getCategories(locale: string) {
  const res = await apiGet<Category[]>("/categories", locale);
  return res?.data ?? [];
}

export async function getBanners(locale: string) {
  try {
    const res = await apiGet<Banner[]>("/banners", locale);
    return res?.data ?? [];
  } catch (error) {
    if (error instanceof MaintenanceError) throw error;
    // Older API versions have no banners route. The home page then uses its built-in banners.
    return [];
  }
}

export async function getGovernorates(locale: string) {
  const res = await apiGet<Governorate[]>("/governorates", locale);
  return res?.data ?? [];
}

export async function getProviders(locale: string, filters: ProviderFilters = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const res = await apiGet<Provider[]>(`/providers?${params}`, locale);
  return {
    providers: res?.data ?? [],
    meta: res?.meta ?? {
      page: filters.page ?? 1,
      limit: filters.limit ?? 20,
      total: 0,
      totalPages: 0,
    },
  };
}

export async function getProvider(locale: string, id: string) {
  const res = await apiGet<ProviderDetails>(
    `/providers/${encodeURIComponent(id)}`,
    locale,
  );
  return res?.data ?? null;
}

export async function getRatings(locale: string, id: string, token?: string) {
  const path = `/providers/${encodeURIComponent(id)}/ratings`;
  if (token) {
    // The "mine" flag depends on who is signed in, so this read is never cached.
    try {
      const res = await apiGet<Rating[]>(path, locale, { token });
      return res?.data ?? [];
    } catch (error) {
      if (error instanceof MaintenanceError) throw error;
    }
  }
  const res = await apiGet<Rating[]>(path, locale);
  return res?.data ?? [];
}

export function pick(locale: string, ar: string, en: string) {
  return locale === "ar" ? ar : en;
}

export type CityQuery = { q?: string; id?: string; governorateId?: string };

export async function getCities(locale: string, query: CityQuery = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value) params.set(key, value);
  }
  const res = await apiGet<City[]>(`/cities?${params}`, locale, {
    revalidate: 3600,
  });
  return res?.data ?? [];
}
