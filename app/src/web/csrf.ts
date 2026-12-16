import { createHmac } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { config } from "../config.js";
import { safeEqual } from "./auth.js";

const CSRF_TOKEN = createHmac("sha256", config.adminPassword)
  .update("csrf-token")
  .digest("hex");

export function csrfField(): string {
  return `<input type="hidden" name="csrf" value="${CSRF_TOKEN}">`;
}

export function requireCsrf(req: Request, res: Response, next: NextFunction) {
  const sent = typeof req.body?.csrf === "string" ? req.body.csrf : "";
  if (safeEqual(sent, CSRF_TOKEN)) return next();
  res
    .status(403)
    .send("Invalid or missing form token. Go back, reload the page and try again.");
}