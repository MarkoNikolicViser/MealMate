"use client";
import type { CookingHistoryEntry, Difficulty, Meal, MealCategory, PlannedMeal, ShoppingItem } from "@/lib/types";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && path !== "/api/auth/login" && typeof window !== "undefined") window.dispatchEvent(new Event("mealmate:unauthorized"));
    const message = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string" ? payload.error : "Something went wrong. Please try again.";
    throw new Error(message);
  }
  return payload as T;
}

export interface MealFilters {
  search?: string;
  category?: MealCategory | "all";
  difficulty?: Difficulty | "all";
  sort?: "recent" | "oldest" | "name";
}

export function mealQuery(filters: MealFilters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value && value !== "all" && value !== "recent") params.set(key, value); });
  return `/api/meals${params.size ? `?${params.toString()}` : ""}`;
}

export const fetchMeals = (filters?: MealFilters) => api<Meal[]>(mealQuery(filters));

export function planQuery(from: string, to: string) {
  return `/api/plans?${new URLSearchParams({ from, to })}`;
}

export const fetchPlans = (from: string, to: string) => api<PlannedMeal[]>(planQuery(from, to));
export const fetchShopping = (from: string, to: string) => api<ShoppingItem[]>(`/api/shopping?${new URLSearchParams({ from, to })}`);
export const fetchCookingHistory = () => api<CookingHistoryEntry[]>("/api/history");
