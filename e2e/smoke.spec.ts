import { test, expect } from "@playwright/test";

const CSM_PASSCODE = process.env.NEXT_PUBLIC_CSM_DEV_PASSCODE ?? "csm2026";

test.describe("Smoke E2E — Studio → Play → Report", () => {
  test("Studio CSM : accès protégé et liste des presets", async ({ page }) => {
    await page.goto("/studio");
    // Mur de code CSM
    await expect(page.getByPlaceholder("Code d'accès CSM")).toBeVisible();
    await page.getByPlaceholder("Code d'accès CSM").fill(CSM_PASSCODE);
    await page.keyboard.press("Enter");
    // Liste des cohortes
    await expect(page.getByText("Plaque PACA — Detox CRM")).toBeVisible();
    await expect(page.getByText("Onboarding Junior")).toBeVisible();
  });

  test("Studio [slug] : 5 onglets accessibles", async ({ page }) => {
    await page.goto("/studio");
    await page.getByPlaceholder("Code d'accès CSM").fill(CSM_PASSCODE);
    await page.keyboard.press("Enter");
    await page.getByRole("link", { name: "Paramétrer" }).first().click();

    // Vérifier la présence des 5 onglets
    for (const label of ["Concessions", "Infomédiaires", "Matrice souffrance", "Parcours DO", "Équipe"]) {
      await expect(page.getByRole("button", { name: label })).toBeVisible();
    }

    // Naviguer sur chaque onglet
    await page.getByRole("button", { name: "Infomédiaires" }).click();
    await expect(page.getByText(/Flux constructeur|Portail annonceur|Label VO/i)).toBeVisible();

    await page.getByRole("button", { name: "Matrice souffrance" }).click();
    await expect(page.getByText(/\[S\]/)).toBeVisible();

    await page.getByRole("button", { name: "Équipe" }).click();
    await expect(page.getByText(/Vendeur|Chef des ventes|E-seller/i)).toBeVisible();
  });

  test("Play [slug] : écran d'authentification", async ({ page }) => {
    await page.goto("/play/plaque-paca-detox");
    await expect(page.getByText("Choisissez votre concession")).toBeVisible();
    // Première concession disponible
    await page.getByRole("button").first().click();
    // Étape membres
    await expect(page.getByText("Qui êtes-vous ?")).toBeVisible();
  });

  test("Report [slug] : accès protégé par passcode", async ({ page }) => {
    await page.goto("/report/plaque-paca-detox");
    await expect(page.getByText("Rapport Exécutif")).toBeVisible();
    await expect(page.getByPlaceholder("Code Direction")).toBeVisible();
    // Mauvais code
    await page.getByPlaceholder("Code Direction").fill("wrong");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Code incorrect")).toBeVisible();
  });

  test("Admin insights : accès CSM", async ({ page }) => {
    await page.goto("/admin/insights");
    await expect(page.getByText("Méta-Dashboard CSM")).toBeVisible();
    await page.getByPlaceholder("Code CSM").fill(CSM_PASSCODE);
    await page.keyboard.press("Enter");
    await expect(page.getByText("Cohortes actives")).toBeVisible();
  });
});
