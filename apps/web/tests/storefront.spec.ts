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

test("UI-STOREFRONT-01: sold-out event shows a label instead of a buy action", async ({ page, request }) => {
  const organizerCookie = await login(request, "organizador.a@catraca.dev", SEED_PASSWORD);

  const created = await request.post(`${BACKEND_URL}/events`, {
    headers: { cookie: organizerCookie },
    data: {
      name: `Vitrine esgotada ${Date.now()}`,
      startsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      venue: "Bar X",
      capacityTotal: 1,
      priceCents: 5000,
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

  await page.goto(`/events/${eventId}`);

  await expect(page.getByText("Ingressos esgotados")).toBeVisible();
  await expect(page.getByRole("button", { name: "Comprar ingresso" })).toHaveCount(0);
});
