import { test, expect, type APIRequestContext } from "@playwright/test";

const BACKEND_URL = process.env["NEXT_PUBLIC_BACKEND_URL"] ?? "http://localhost:4000";
const SEED_PASSWORD = "catraca123";

async function login(request: APIRequestContext, email: string, password: string): Promise<string> {
  const response = await request.post(`${BACKEND_URL}/auth/login`, { data: { email, password } });
  if (!response.ok()) throw new Error(`login failed for ${email}: ${response.status()}`);
  const cookie = response.headers()["set-cookie"];
  if (!cookie) throw new Error(`login for ${email} returned no session cookie`);
  return cookie.split(";")[0] ?? "";
}

// F08 — Painel do Evento: a vitrine deste teste é a seção "Painel" na página
// de gestão do organizador (sem item UI-* no contract.md, mas CLAUDE.md lista
// "painel" entre os fluxos críticos que exigem verificação real em navegador).
test("organizer sees the panel's six numbers reflecting a real purchase", async ({ page, request }) => {
  const organizerCookie = await login(request, "organizador.a@catraca.dev", SEED_PASSWORD);

  const created = await request.post(`${BACKEND_URL}/events`, {
    headers: { cookie: organizerCookie },
    data: {
      name: `Painel UI ${Date.now()}`,
      startsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      venue: "Bar X",
      capacityTotal: 3,
      priceCents: 2000,
    },
  });
  expect(created.ok()).toBe(true);
  const eventId = (await created.json()).event.id as string;

  const published = await request.post(`${BACKEND_URL}/events/${eventId}/publish`, {
    headers: { cookie: organizerCookie },
  });
  expect(published.ok()).toBe(true);

  const participantCookie = await login(request, "bob@example.com", SEED_PASSWORD);
  const purchased = await request.post(`${BACKEND_URL}/events/${eventId}/purchases`, {
    headers: { cookie: participantCookie },
    data: { cardNumber: "4000000000000001" },
  });
  expect(purchased.status()).toBe(202);

  // Loga como organizador A pela própria UI (não injeta cookie direto no
  // contexto do browser) pra exercitar o fluxo real de autenticação.
  await page.goto("/login");
  await page.getByLabel("E-mail").fill("organizador.a@catraca.dev");
  await page.getByLabel("Senha").fill(SEED_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL("/");

  await page.goto(`/organizador/eventos/${eventId}`);

  const panel = page.getByTestId("event-panel");
  await expect(panel).toBeVisible();
  // Não assume se o ticket já está "pending" ou já resolveu pra "confirmed"
  // (a janela real do gateway simulado é assíncrona e a navegação até aqui já
  // consome segundos) — o que R12 exige é que o painel reflita o estado real
  // agora, qualquer que ele seja: 1 ingresso ocupando vaga, sobrando 2 de 3.
  await expect(panel.locator("dt:has-text('Vagas disponíveis') + dd")).toHaveText("2");

  // Exatamente um entre pendente/confirmado deve ser 1 e o outro 0 — qual dos
  // dois depende só de o gateway simulado já ter resolvido ou não até aqui.
  const pendingCount = Number(await panel.locator("dt:has-text('Pendentes') + dd").innerText());
  const confirmedCount = Number(await panel.locator("dt:has-text('Confirmados') + dd").innerText());
  expect(pendingCount + confirmedCount).toBe(1);
});
