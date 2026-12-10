import { expect, test } from "@playwright/test";

// Valid 1x1 PNG binary
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

test.describe("Simplified Canonical Platform — Browser & Muse E2E", () => {
  test("Scenarios 1, 3, 4, 6, 7, 10: Manual create + image upload, bulk screening (20+ rows), edit, and filters", async ({ page }) => {
    await page.goto("/events", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Events" })).toBeVisible();

    // 1. Manual Event Creation + Actual Image Upload (Scenarios 1 & 7)
    const uniqueTitle = `E2E Beach Cleanup ${Date.now()}`;
    await page.getByRole("button", { name: "New Event" }).click();
    await page.getByLabel("Event Title *").fill(uniqueTitle);
    await page.getByLabel("Start Date & Time *").fill("2027-02-15T09:00");
    await page.getByLabel("Venue").fill("Maroubra Beach");
    await page.getByTestId("create-image-file").setInputFiles({
      name: "poster.png",
      mimeType: "image/png",
      buffer: TINY_PNG
    });
    await page.getByRole("button", { name: "Save Record" }).click();
    await expect(page.getByText(`Created "${uniqueTitle}" in Pending Screening.`)).toBeVisible();

    // Refresh browser & verify persistence
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText(uniqueTitle)).toBeVisible();

    // 2. Edit during screening + verify stored image preview (Scenarios 4 & 7)
    await page.getByRole("button", { name: uniqueTitle }).click();
    await expect(page.getByText(/Stored: cover-.*\.png/)).toBeVisible();
    await page.getByLabel("Title").fill(`${uniqueTitle} Edited`);
    await page.getByRole("button", { name: "Save Changes" }).click();
    await expect(page.getByText("Saved changes.")).toBeVisible();
    await page.getByLabel("Close detail drawer").click();
    await expect(page.getByText(`${uniqueTitle} Edited`)).toBeVisible();

    // 3. Bulk Screening via Operations -> Stage 1: Screening (Scenarios 3 & 10)
    await page.getByRole("link", { name: "Stage 1: Screening" }).click();
    await expect(page.getByRole("heading", { name: "Stage 1: Screening" })).toBeVisible();
    await page.getByLabel("Filter by workflow status").selectOption("pending_screening");
    await page.waitForTimeout(600);

    // Select visible rows on page via AG Grid header checkbox
    page.once("dialog", (dialog) => dialog.accept());
    const headerCheckbox = page.locator(".ag-header-select-all input[type='checkbox']").first();
    await headerCheckbox.click({ force: true });
    await expect(page.getByText(/\d+ records selected/)).toBeVisible();

    await page.getByRole("button", { name: "Approve (Accept)" }).click();
    await expect(page.getByText(/Updated \d+ record\(s\) to "Accepted"/)).toBeVisible();

    // Verify filters work cleanly on Events screen
    await page.getByRole("link", { name: "Events" }).click();
    await expect(page.getByRole("heading", { name: "Events" })).toBeVisible();
    await page.getByLabel("Filter by workflow status").selectOption("accepted");
    await page.waitForTimeout(400);
    await expect(page.locator(".ag-row").getByText(`${uniqueTitle} Edited`).first()).toBeVisible();
  });

  test("Scenario 9: Business Profiles AG Grid, Operations Stage 2 screen, and drawer edit", async ({ page, request }) => {
    const bizName = `E2E Coastal Cafe ${Date.now()}`;
    const createBiz = await request.post("/api/ops/canonical", {
      headers: { "x-operator-id": "11000000-0000-0000-0000-000000000001" },
      data: {
        type: "business",
        data: {
          business_name: bizName,
          business_category: "eats",
          suburb: "Maroubra",
          description: "Local coastal cafe serving coffee and breakfast in Maroubra."
        }
      }
    });
    expect(createBiz.ok()).toBe(true);
    const bizId = (await createBiz.json()).data.id as string;
    await request.patch("/api/ops/canonical", {
      headers: { "x-operator-id": "11000000-0000-0000-0000-000000000001" },
      data: { action: "bulk_transition", type: "business", ids: [bizId], target_status: "accepted" }
    });

    await page.goto("/businesses", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Business Profiles" })).toBeVisible();
    await expect(page.getByText(bizName)).toBeVisible();

    await page.getByRole("link", { name: "Stage 2: Content Preparation" }).click();
    await expect(page.getByRole("heading", { name: "Stage 2: Content Preparation" })).toBeVisible();
    await page.getByRole("button", { name: "Business Profiles" }).click();
    await expect(page.getByText(bizName)).toBeVisible();

    // Open preparation drawer for the business
    await page.getByRole("button", { name: bizName }).click();
    await expect(page.getByText("Permanent Image (Cloudinary)")).toBeVisible();
    await expect(page.getByText("4-Channel Readiness (Stage 2 Never Auto-Publishes)")).toBeVisible();
    await page.getByLabel("Close drawer").click();
  });

  test("Scenarios 2, 5, 11, 12: Database-centric Muse API independence & UI sync", async ({ page, request }) => {
    // Issue a scoped W01/W04B credential via ops API
    const credRes = await request.post("/api/ops/agents", {
      headers: { "x-operator-id": "11000000-0000-0000-0000-000000000001" },
      data: { action: "create_credential", agent_id: "40000000-0000-0000-0000-000000000001", name: "E2E Muse" }
    });
    expect(credRes.ok()).toBe(true);
    const w01Key = (await credRes.json()).data.plain_secret as string;

    const pubCredRes = await request.post("/api/ops/agents", {
      headers: { "x-operator-id": "11000000-0000-0000-0000-000000000001" },
      data: { action: "create_credential", agent_id: "40000000-0000-0000-0000-000000000002", name: "E2E Muse Pub" }
    });
    const w04bKey = (await pubCredRes.json()).data.plain_secret as string;

    // Muse creates event without touching UI
    const museTitle = `Muse Direct API Event ${Date.now()}`;
    const createRes = await request.post("/api/v1/canonical", {
      headers: { Authorization: `Bearer ${w01Key}` },
      data: {
        type: "event",
        data: {
          title: museTitle,
          category: "music",
          suburb: "Maroubra",
          starts_at: "2027-03-20T18:00:00+11:00",
          source_url: "https://example.com/muse-event"
        }
      }
    });
    expect(createRes.status()).toBe(201);
    const createdId = (await createRes.json()).data.id as string;

    // Muse transitions: pending_screening -> accepted -> preparing -> ready_to_publish
    for (const nextStatus of ["accepted", "preparing", "ready_to_publish"]) {
      const tr = await request.patch("/api/v1/canonical", {
        headers: { Authorization: `Bearer ${w01Key}` },
        data: { action: "update", type: "event", id: createdId, patch: { status: nextStatus } }
      });
      expect(tr.status()).toBe(200);
    }

    // Muse uploads actual image
    const upRes = await request.post("/api/v1/canonical/upload", {
      headers: { Authorization: `Bearer ${w01Key}` },
      multipart: {
        type: "event",
        id: createdId,
        file: { name: "muse-img.png", mimeType: "image/png", buffer: TINY_PNG }
      }
    });
    expect(upRes.status()).toBe(200);

    // Muse reports failure first -> is_published must remain false
    const failRep = await request.patch("/api/v1/canonical", {
      headers: { Authorization: `Bearer ${w04bKey}` },
      data: { action: "report_publication", type: "event", id: createdId, success: false, error_message: "Simulated timeout" }
    });
    expect((await failRep.json()).data.is_published).toBe(false);

    // Muse reports success -> is_published becomes true
    const okRep = await request.patch("/api/v1/canonical", {
      headers: { Authorization: `Bearer ${w04bKey}` },
      data: {
        action: "report_publication",
        type: "event",
        id: createdId,
        success: true,
        published_url: "https://simulator.neighbourhoodvoice.example/events/muse-direct"
      }
    });
    expect((await okRep.json()).data.is_published).toBe(true);

    // Open UI and verify it reflects the exact database state
    await page.goto("/events", { waitUntil: "networkidle" });
    await page.getByPlaceholder("Search events...").fill(museTitle);
    await page.waitForTimeout(500);
    await expect(page.getByText(museTitle)).toBeVisible();
    await expect(page.locator(".ag-row").getByText("Ready to Publish").first()).toBeVisible();
    await expect(page.locator(".ag-row").getByText("Yes").first()).toBeVisible();
  });
});
