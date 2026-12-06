import type { UserRole } from "@/domain/user/user.entity";

export type GetCurrentUserInput = {
  token: string;
};

export type GetCurrentUserOutput = {
  user: { id: string; name: string; email: string; role: UserRole } | null;
};
