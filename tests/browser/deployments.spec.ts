import { expect, test } from "@playwright/test";

// Cold compilation/hydration on the shared development machine can take longer than a production navigation.
test.setTimeout(90_000);

test("deployment setup selects a GitHub repository and both hosting destinations", async ({ page }, testInfo) => {
  const targets: Array<Record<string, unknown>> = [];
  let submissions = 0;
  const accountId = "a".repeat(32);
  await page.route("**/api/deployments**", async route => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/api/, "");
    let response: unknown;
    if (path === "/deployments") response = {
      connections: ["github", "railway", "cloudflare"].map(provider => ({ provider, configured: true, connection: { label: "Fictional maker" }, installUrl: null })),
      projects: [{ id: "local-project", name: "My full-stack project", slug: "my-project", repositoryUrl: "https://github.com/maker/demo" }], targets,
    };
    else if (path === "/deployments/github/installations") response = { items: [{ id: 7, name: "maker" }], hasMore: false };
    else if (path === "/deployments/github/repositories") response = { items: [{ id: 42, fullName: "maker/demo", defaultBranch: "main", installationId: 7 }], hasMore: false };
    else if (path === "/deployments/github/branches") response = { items: ["main", "staging"], hasMore: false };
    else if (path === "/deployments/destinations/railway") response = { projects: [{ id: "railway-project", name: "Personal project", environments: [{ id: "env", name: "production" }] }] };
    else if (path === "/deployments/destinations/cloudflare") response = url.searchParams.has("accountId") ? { tokens: [{ id: "token", name: "Build token" }] } : { accounts: [{ id: accountId, name: "Personal Cloudflare account" }], hasMore: false };
    else if (path === "/deployments/targets" && route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      expect(body.repository).toBe("maker/demo"); expect(body.branch).toBe("main");
      if (body.provider === "railway") { expect(body.config.railwayProjectId).toBe("railway-project"); expect(body.config.railwayEnvironmentId).toBe("env"); }
      else { expect(body.config.cloudflareAccountId).toBe(accountId); expect(body.config.cloudflareWorkerName).toBe("demo-worker"); }
      const target = { ...body, id: `target-${targets.length + 1}`, activeRunId: null, runs: [] };
      targets.push(target); response = { id: target.id };
    }
    else if (path === "/deployments/targets/target-1/deploy") {
      submissions++;
      expect(route.request().postDataJSON().requestKey).toMatch(/^[a-f0-9-]{36}$/);
      targets[0].activeRunId = "run-1";
      targets[0].runs = [{ id: "run-1", status: "building", url: null, errorCode: null, createdAt: new Date().toISOString() }];
      response = { id: "run-1", status: "queued" };
    } else return route.fulfill({ status: 404, json: { message: `Unexpected test route ${path}` } });
    await route.fulfill({ json: response });
  });
  await page.goto("/en/deployments?project=my-project");
  await expect(page.getByRole("heading", { name: "Deployments", exact: true })).toBeVisible();
  async function select(label: string, value: string) {
    await page.getByRole("combobox", { name: label, exact: true }).click();
    await page.getByRole("option", { name: value, exact: true }).click();
  }
  await select("GitHub repository", "maker/demo");
  await select("Railway project", "Personal project");
  await select("Environment", "production");
  await page.getByRole("button", { name: "Add service", exact: true }).click();
  await page.getByText("Advanced service actions", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Deploy", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Deploy", exact: true }).click();
  await expect(page.getByText("Building", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Deployment in progress", exact: true })).toBeDisabled();
  expect(submissions).toBe(1);
  await select("Hosting service", "Cloudflare");
  await select("Cloudflare account", "Personal Cloudflare account");
  await page.getByLabel("New Worker name", { exact: true }).fill("demo-worker");
  await select("Cloudflare build token", "Build token");
  await page.getByRole("button", { name: "Add service", exact: true }).click();
  await expect(page.getByText("Ready to deploy. No hosting resources are created until you press Deploy.")).toBeVisible();
  expect(targets.length).toBe(2);
  await page.screenshot({ path: testInfo.outputPath("deployments-desktop.png"), fullPage: true });
  await page.setViewportSize({ width: 320, height: 900 });
  await expect(page.getByRole("heading", { name: "Deployment services", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto("/deployments?project=my-project");
  await expect(page.getByRole("heading", { name: "استقرارها", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "سرویس‌های استقرار", exact: true })).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("deployments-mobile-fa.png"), fullPage: true });
});

test("deployment page has a Persian sign-in state and does not expose a setup form to guests", async ({ page }) => {
  await page.route("**/api/deployments", route => route.fulfill({ status: 401, json: { message: "Sign in" } }));
  await page.goto("/deployments");
  await expect(page.getByRole("heading", { name: "استقرارها", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "برای مدیریت استقرارها وارد شوید." })).toBeVisible();
  await expect(page.getByRole("button", { name: "افزودن سرویس" })).toHaveCount(0);
});
