import { PrismaClient } from "@prisma/client";
import { User, type UserRole } from "@/domain/user/user.entity";
import { BcryptPasswordHasher } from "@/infra/security/bcrypt-password-hasher";
import { PrismaUserRepository } from "@/infra/persistence/prisma-user.repository";

// Credenciais documentadas no README. Requisito 3 do brief: dois organizadores
// e um participante, seed idempotente (roda de novo sem erro).
// E-mail do participante fixado em "bob@example.com" porque o contract.md de
// F01 usa esse valor como precondição literal de API-REGISTER-02/API-LOGIN-01/02.
const SEED_PASSWORD = "catraca123";

const ACCOUNTS: Array<{ name: string; email: string; role: UserRole }> = [
  { name: "Organizador A", email: "organizador.a@catraca.dev", role: "organizer" },
  { name: "Organizador B", email: "organizador.b@catraca.dev", role: "organizer" },
  { name: "Bob (participante seed)", email: "bob@example.com", role: "participant" },
];

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  const userRepository = new PrismaUserRepository(prisma);
  const passwordHasher = new BcryptPasswordHasher();

  try {
    for (const account of ACCOUNTS) {
      const existing = await userRepository.findByEmail(account.email);
      if (existing) {
        console.log(`[seed] ${account.email} já existe, mantendo.`);
        continue;
      }

      const passwordHash = await passwordHasher.hash(SEED_PASSWORD);
      const user = User.create({
        name: account.name,
        email: account.email,
        passwordHash,
        role: account.role,
      });
      await userRepository.save(user);
      console.log(`[seed] criado ${account.role} ${account.email}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

await main();
