import type { UserRole } from "@/domain/user/user.entity";

export type LoginInput = {
  email: string;
  password: string;
};

export type LoginOutput = {
  user: { id: string; name: string; email: string; role: UserRole };
  session: { token: string; expiresAt: Date };
};
