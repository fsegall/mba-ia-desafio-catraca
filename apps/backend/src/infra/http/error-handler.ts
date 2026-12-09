import { AppError } from "@/domain/_shared/errors";
import type { HttpResponse } from "./types";

export function toHttpResponse(error: unknown): HttpResponse {
  if (error instanceof AppError) {
    return { status: error.status, body: { code: error.code, message: error.message } };
  }

  return {
    status: 500,
    body: { code: "internal_error", message: "Internal server error" },
  };
}

// A API de parceiros (F09) tem um vocabulário de erro fixo e externo
// ({ error: "<slug>" }), diferente do {code,message} genérico acima — ver
// contract.md de F09, seção HTTP API. Os códigos de domínio reaproveitados
// de F04 (PurchaseTicketUseCase, sem alterá-lo) são traduzidos aqui para
// esse vocabulário, só para as rotas /api/partner/* (ver HttpRoute.mapError).
const PARTNER_ERROR_SLUGS: Record<string, string> = {
  UNAUTHORIZED: "unauthorized",
  VALIDATION_ERROR: "invalid_request",
  INVALID_CARD: "invalid_request",
  EVENT_NOT_AVAILABLE: "event_not_available",
  SOLD_OUT: "sold_out",
  TICKET_NOT_FOUND: "ticket_not_found",
};

export function toPartnerHttpResponse(error: unknown): HttpResponse {
  if (error instanceof AppError) {
    const slug = PARTNER_ERROR_SLUGS[error.code] ?? "internal_error";
    return { status: error.status, body: { error: slug } };
  }

  return { status: 500, body: { error: "internal_error" } };
}
