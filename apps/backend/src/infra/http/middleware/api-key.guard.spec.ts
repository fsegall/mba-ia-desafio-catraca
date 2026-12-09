import { describe, expect, it } from "vitest";
import { UnauthenticatedError } from "@/domain/_shared/errors";
import type { HttpRequest } from "@/infra/http/types";
import { ApiKeyGuard } from "./api-key.guard";

function buildRequest(headers: HttpRequest["headers"] = {}): HttpRequest {
  return { method: "GET", path: "/x", params: {}, query: {}, body: undefined, headers };
}

describe("ApiKeyGuard", () => {
  const guard = new ApiKeyGuard("expected-key");

  it("throws UnauthenticatedError when the header is missing", () => {
    expect(() => guard.ensureAuthorized(buildRequest())).toThrow(UnauthenticatedError);
  });

  it("throws UnauthenticatedError when the header does not match", () => {
    expect(() => guard.ensureAuthorized(buildRequest({ "x-api-key": "wrong-key" }))).toThrow(UnauthenticatedError);
  });

  it("does not throw when the header matches the expected key", () => {
    expect(() => guard.ensureAuthorized(buildRequest({ "x-api-key": "expected-key" }))).not.toThrow();
  });
});
