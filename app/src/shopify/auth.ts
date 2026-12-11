import { config } from "../config";

let cache: { token: string; expiresAt: number } | null = null;

export async function fetchToken(): Promise<string> {
  const MARGINAL_MS = 60_000;
  if (cache && cache.expiresAt - MARGINAL_MS > Date.now()) {
    return cache.token;
  }

  const response = await fetch(`https://${config.store}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: "client_credentials",
    }),
  });

  if (!response.ok) {
    throw new Error(`Token fetch failed: ${response.status} ${await response.text()}`);
  }

  const data = (await response.json()) as { access_token: string; expires_in: number };
  cache = {
    token: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  return cache.token;
}