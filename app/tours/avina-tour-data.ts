import "server-only";
import { cache } from "react";
import { publicHotel, publicTours } from "./avina-public";

function avinaRequest(origin: string, path: string) {
  return fetch(new URL(path, origin), { cache: "no-store", signal: AbortSignal.timeout(8000) });
}

export const readAvinaTours = cache(async (recordId = "") => {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin || recordId && !recordId.startsWith("avina-")) return [];
  const params = new URLSearchParams(recordId ? { record_id: recordId } : {});
  const result = await avinaRequest(origin, "/internal/avina/tours?" + params);
  if (!result.ok) throw new Error("AVINA_TOURS_UNAVAILABLE");
  return publicTours((await result.json())?.data);
});

export const readAvinaHotel = cache(async (id: string) => {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin || !/^avina-[a-zA-Z0-9_-]{1,90}$/.test(id)) return undefined;
  const result = await avinaRequest(origin, "/internal/avina/hotels/" + id);
  if (result.status === 404) return undefined;
  if (!result.ok) throw new Error("AVINA_HOTEL_UNAVAILABLE");
  const response = await result.json();
  const profile = publicHotel(response?.profile, id);
  return profile ? { profile, data: publicTours(response.data) } : undefined;
});
