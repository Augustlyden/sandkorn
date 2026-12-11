import { createHash, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { config } from "../config.js";

export function safeEqual(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a).digest();
  const hashB = createHash("sha256").update(b).digest();
  return timingSafeEqual(hashA, hashB);
}

function challenge(res: Response) {
  res.set("WWW-Authenticate", 'Basic realm="Sandkorn Batch"');
  res.status(401).send("Authentication required");
}

export function basicAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Basic ")) return challenge(res);

  const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
  const separator = decoded.indexOf(":"); // first colon only
  if (separator === -1) return challenge(res);

  const user = decoded.slice(0, separator);
  const password = decoded.slice(separator + 1);

  const userOk = safeEqual(user, config.adminUser);
  const passwordOk = safeEqual(password, config.adminPassword);
  if (userOk && passwordOk) return next();

  challenge(res);
}