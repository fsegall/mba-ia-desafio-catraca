import type { UserRole } from "@/domain/user/user.entity";

export type RegisterParticipantInput = {
  name: string;
  email: string;
  password: string;
};

export type RegisterParticipantOutput = {
  user: { id: string; name: string; email: string; role: UserRole };
  session: { token: string; expiresAt: Date };
};
