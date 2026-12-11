import { expect, test } from "@playwright/test";

async function signIn(page: import("@playwright/test").Page, email: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("DemoPass123!");
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("clinician signs in and opens the practice workspace", async ({ page }) => {
  await signIn(page, "yuki.t@example.com");
  await expect(page).toHaveURL(/\/p\/hashona/);
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
});

test("multi-practice user chooses a practice and can switch", async ({ page }) => {
  await signIn(page, "hannah.h@example.com");
  await expect(page).toHaveURL(/\/workspaces/);
  await page.getByRole("link", { name: "Hashona Biokinetics" }).click();
  await expect(page).toHaveURL(/\/p\/hashona/);
  await page.getByLabel("Switch practice").selectOption("riverside");
  await expect(page).toHaveURL(/\/p\/riverside/);
});

test("drawer returns focus and asks before discarding changes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "yuki.t@example.com");
  await expect(page).toHaveURL(/\/p\/hashona/);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Patients" }).click();
  const register = page.getByRole("button", { name: "Register patient" });
  await register.click();
  const dialog = page.getByRole("dialog", { name: "Register patient" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("First name").fill("Drawer");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Discard changes?" })).toBeVisible();
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(register).toBeFocused();
});
