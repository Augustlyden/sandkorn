import dotenv from "dotenv";

dotenv.config();

function requireEnv(name: string): string {
  const variable = process.env[name];
  if (!variable) throw new Error(`Missing environment variable ${name} in .env`);
  return variable;
}

export const config = {
  store: requireEnv("SHOPIFY_STORE"),
  clientId: requireEnv("SHOPIFY_CLIENT_ID"),
  clientSecret: requireEnv("SHOPIFY_CLIENT_SECRET"),
  adminUser: requireEnv("ADMIN_USER"),
  adminPassword: requireEnv("ADMIN_PASSWORD"),
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: requireEnv("DATABASE_URL"),
};

export const API_VERSION = "2026-10";