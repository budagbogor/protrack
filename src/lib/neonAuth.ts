import { createAuthClient } from "@neon/auth";

const authUrl = import.meta.env.VITE_NEON_AUTH_URL as string | undefined;

export const isNeonAuthConfigured = Boolean(authUrl && authUrl.trim().length > 0);

export const authClient = isNeonAuthConfigured
  ? createAuthClient(authUrl!.trim())
  : null;

export async function getAccessToken(): Promise<string | null> {
  if (!authClient) return null;
  try {
    const res = await authClient.token();
    return res?.data?.token ?? null;
  } catch {
    return null;
  }
}
