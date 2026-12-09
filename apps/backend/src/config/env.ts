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
  // Quando definido, comprime proporcionalmente as janelas do gateway simulado
  // (2-5s e 30-40s) por este divisor, só pra acelerar teste/dev local. Vazio
  // ou ausente = janelas reais do PRD (o modo usado pelo avaliador).
  gatewayFastModeDivisor: z.preprocess(
    (v) => (v === undefined || v === "" ? undefined : v),
    z.coerce.number().positive().optional(),
  ),
  // Chave fixa de parceiro (F09) verificada no cabeçalho X-Api-Key das rotas
  // /api/partner/*, antes de qualquer outra validação. Documentada no README.
  partnerApiKey: z.string().min(1).default("catraca_partner_dev_key"),
});

const parsed = schema.safeParse({
  port: process.env["PORT"],
  logLevel: process.env["LOG_LEVEL"],
  databaseUrl: process.env["DATABASE_URL"],
  webOrigin: process.env["WEB_ORIGIN"],
  sessionCookieName: process.env["SESSION_COOKIE_NAME"],
  sessionTtlMs: process.env["SESSION_TTL_MS"],
  gatewayFastModeDivisor: process.env["GATEWAY_FAST_MODE"],
  partnerApiKey: process.env["PARTNER_API_KEY"],
});

if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten());
  process.exit(1);
}

export const config = Object.freeze(parsed.data);
