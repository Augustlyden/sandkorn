import dotenv from "dotenv";

dotenv.config();

function requirement(name: string): string {
  const variable = process.env[name];
  if (!variable) throw new Error(`Missing environment variable ${name} in .env`);
  return variable;
}

export const config = {
  shop: requirement("SHOPIFY_STORE"),
  clientId: requirement("SHOPIFY_CLIENT_ID"),
  clientSecret: requirement("SHOPIFY_CLIENT_SECRET"),
};

export const API_VERSION = "2026-10";