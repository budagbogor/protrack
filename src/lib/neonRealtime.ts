import {
  createRealtimeClient,
  nodePostgresParsers,
  type SealedLiveQuery,
} from "@neon/realtime/client";
import { getAccessToken } from "./neonAuth";

const realtimeUrl = import.meta.env.VITE_NEON_REALTIME_URL as string | undefined;

export const isNeonRealtimeConfigured = Boolean(
  realtimeUrl && realtimeUrl.trim().length > 0
);

export const realtimeClient = isNeonRealtimeConfigured
  ? createRealtimeClient({
      url: realtimeUrl!.trim(),
      parsers: nodePostgresParsers,
    })
  : null;

export interface LiveProjectRow {
  id: string;
  config: unknown;
  departments: unknown;
  simulated_date: string;
  updated_at: string;
}

export interface LiveTaskRow {
  pk: string;
  project_id: string;
  id: string;
  title: string;
  data: unknown;
  updated_at: string;
}

export async function fetchSealedLiveQuery<T>(
  target: "projects" | "tasks"
): Promise<SealedLiveQuery<T>> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error("Belum masuk ke akun Neon Auth.");
  }
  const res = await fetch("/api/neon/realtime/live", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ target }),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `Gagal membuat live query (${res.status})`);
  }
  return (await res.json()) as SealedLiveQuery<T>;
}
