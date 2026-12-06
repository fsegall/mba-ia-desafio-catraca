import type { RegisterHandler } from "./register.handler";
import type { LoginHandler } from "./login.handler";
import type { LogoutHandler } from "./logout.handler";
import type { GetMeHandler } from "./get-me.handler";
import type { HttpRoute } from "@/infra/http/types";

export type AuthHttpDeps = {
  registerHandler: RegisterHandler;
  loginHandler: LoginHandler;
  logoutHandler: LogoutHandler;
  getMeHandler: GetMeHandler;
};

export const authRoutes = (deps: AuthHttpDeps): HttpRoute[] => [
  { method: "POST", path: "/auth/register", handler: deps.registerHandler },
  { method: "POST", path: "/auth/login", handler: deps.loginHandler },
  { method: "POST", path: "/auth/logout", handler: deps.logoutHandler },
  { method: "GET", path: "/auth/me", handler: deps.getMeHandler },
];
