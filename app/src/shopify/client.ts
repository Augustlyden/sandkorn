import { config, API_VERSION } from "../config.js";
import { fetchToken } from "./auth.js";

export async function graphql<T>(
  query: string,
  variables: Record<string, unknown> = {}
): Promise<T> {
  const token = await fetchToken();

  const response = await fetch(
    `https://${config.store}/admin/api/${API_VERSION}/graphql.json`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": token,
      },
      body: JSON.stringify({ query, variables }),
    }
  );

  if (!response.ok) {
    throw new Error(`GraphQL request failed: ${response.status} ${await response.text()}`);
  }

  const data = (await response.json()) as { data: T; errors?: unknown };
  if (data.errors) {
    throw new Error(`GraphQL errors: ${JSON.stringify(data.errors)}`);
  }
  return data.data;
}