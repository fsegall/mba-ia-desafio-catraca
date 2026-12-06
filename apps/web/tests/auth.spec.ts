import { test, expect } from "@playwright/test";

test("UI-REGISTER-01: submit valid form lands on an authenticated page", async ({ page }) => {
  const email = `ana.${Date.now()}@example.com`;

  await page.goto("/cadastro");
  await page.getByLabel("Nome").fill("Ana Silva");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill("senha1234");
  await page.getByRole("button", { name: "Cadastrar" }).click();

  await expect(page).toHaveURL("/");
  const cookies = await page.context().cookies();
  expect(cookies.some((cookie) => cookie.name === "catraca_session")).toBe(true);
});

test("UI-LOGIN-01: wrong credentials show an inline error", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill("inexistente@example.com");
  await page.getByLabel("Senha").fill("senha-errada");
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page).toHaveURL("/login");
  await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
});
