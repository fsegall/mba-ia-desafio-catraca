import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  port: z.coerce.number().int().min(1).max(65535).default(4000),
  logLevel: z.enum(["debug", "info", "warn", "error"]).default("info"),
  databaseUrl: z.string().url(),
  webOrigin: z.string().url().default("http://localhost:3000"),
  sessionCookieName: z.string().min(1).default("catraca_session"),
  sessionTtlMs: z.coerce
    .number()
    .int()
    .positive()
    .default(7 * 24 * 60 * 60 * 1000),
});

const parsed = schema.safeParse({
  port: process.env["PORT"],
  logLevel: process.env["LOG_LEVEL"],
  databaseUrl: process.env["DATABASE_URL"],
  webOrigin: process.env["WEB_ORIGIN"],
  sessionCookieName: process.env["SESSION_COOKIE_NAME"],
  sessionTtlMs: process.env["SESSION_TTL_MS"],
});

if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten());
  process.exit(1);
}

export const config = Object.freeze(parsed.data);
