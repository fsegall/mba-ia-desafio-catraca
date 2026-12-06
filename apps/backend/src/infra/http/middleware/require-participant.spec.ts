import { describe, expect, it } from "vitest";
import { ForbiddenError, UnauthenticatedError } from "@/domain/_shared/errors";
import type { AuthenticatedUser, HttpRequest } from "@/infra/http/types";
import { requireParticipant } from "./require-participant";

function buildRequest(user?: AuthenticatedUser): HttpRequest {
  return { method: "GET", path: "/x", params: {}, query: {}, body: undefined, headers: {}, ...(user && { user }) };
}

describe("requireParticipant", () => {
  it("throws UnauthenticatedError when there is no session user", () => {
    expect(() => requireParticipant(buildRequest())).toThrow(UnauthenticatedError);
  });

  it("throws ForbiddenError when the session user is an organizer", () => {
    const organizer: AuthenticatedUser = { id: "u1", name: "Bea", email: "bea@x.com", role: "organizer" };
    expect(() => requireParticipant(buildRequest(organizer))).toThrow(ForbiddenError);
  });

  it("returns the user when the session user is a participant", () => {
    const participant: AuthenticatedUser = { id: "u2", name: "Ana", email: "ana@x.com", role: "participant" };
    expect(requireParticipant(buildRequest(participant))).toBe(participant);
  });
});
