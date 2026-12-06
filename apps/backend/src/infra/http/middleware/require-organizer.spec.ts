import { describe, expect, it } from "vitest";
import { ForbiddenError, UnauthenticatedError } from "@/domain/_shared/errors";
import type { AuthenticatedUser, HttpRequest } from "@/infra/http/types";
import { requireOrganizer } from "./require-organizer";

function buildRequest(user?: AuthenticatedUser): HttpRequest {
  return { method: "GET", path: "/x", params: {}, query: {}, body: undefined, headers: {}, ...(user && { user }) };
}

describe("requireOrganizer", () => {
  it("throws UnauthenticatedError when there is no session user", () => {
    expect(() => requireOrganizer(buildRequest())).toThrow(UnauthenticatedError);
  });

  it("throws ForbiddenError when the session user is a participant", () => {
    const participant: AuthenticatedUser = { id: "u1", name: "Ana", email: "ana@x.com", role: "participant" };
    expect(() => requireOrganizer(buildRequest(participant))).toThrow(ForbiddenError);
  });

  it("returns the user when the session user is an organizer", () => {
    const organizer: AuthenticatedUser = { id: "u2", name: "Bea", email: "bea@x.com", role: "organizer" };
    expect(requireOrganizer(buildRequest(organizer))).toBe(organizer);
  });
});
