import { expect, test, type Page } from '@playwright/test';

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
  });
  expect(overflow).toBe(false);
}

test.describe('CampusRecover E2E — Recruiter Walkthrough & Responsive Checks', () => {
  test('full demo workflow: landing -> report -> match -> claim -> staff review -> handover -> persist -> reset', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Public Landing Page & Interactive Preview
    await page.goto('/');
    await assertNoHorizontalOverflow(page);
    await expect(
      page.getByRole('heading', { name: /Lost on campus\./i }),
    ).toBeVisible();

    // Test interactive preview toggle on landing page
    await page.getByRole('button', { name: 'Lost Report' }).click();
    await expect(page.getByText(/Sony Wireless Headphones/i)).toBeVisible();

    // Toggle dark & light theme
    const themeToggle = page.getByRole('button', { name: /Switch to dark theme/i });
    await themeToggle.click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByRole('button', { name: /Switch to light theme/i }).click();

    // 2. Explore Demo -> Student Dashboard
    await page.getByRole('button', { name: 'Explore Demo' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await assertNoHorizontalOverflow(page);
    await expect(page.getByText(/Recent Matches for Your Reports/i)).toBeVisible();

    // 3. Report Lost Item & Live Match Discovery
    await page.goto('/report');
    await assertNoHorizontalOverflow(page);
    await page.getByLabel(/Item Title/i).fill('Lost Casio fx-991ES Scientific Calculator');
    await page.locator('#report-category').selectOption('Electronics');
    await page.locator('#report-color').selectOption('Silver');
    await page.getByLabel(/Brand \/ Model/i).fill('Casio');
    await page.locator('#report-zone').selectOption('Lecture Hall Complex (LHC)');
    await page.getByLabel(/General Area Hint/i).fill('Hall LHC-204 Front Row');
    await page
      .getByLabel(/Public Description/i)
      .fill('Lost my silver Casio fx-991ES calculator with black slide cover during Signals quiz.');

    // Live match preview should surface the seeded found Casio calculator
    await expect(
      page.getByText('Casio fx-991ES Plus Scientific Calculator'),
    ).toBeVisible();

    await page
      .getByRole('button', { name: /Publish Report & Run Matching/i })
      .click();

    // Lands on Item Detail page with ranked matches
    await expect(page).toHaveURL(/\/items\//);
    await assertNoHorizontalOverflow(page);
    await expect(page.getByText(/Ranked Match Candidates/i)).toBeVisible();

    // 4. Submit Claim on the matched Found Calculator
    await page.getByRole('button', { name: 'Submit Claim' }).first().click();
    await page
      .getByLabel(/Ownership Explanation/i)
      .fill('Left my silver Casio fx-991ES calculator in LHC-204 after the Signals & Systems quiz.');
    await page
      .getByLabel(/Private Identifying Details/i)
      .fill('Initials AK etched on the back protective slide cover');
    await page
      .getByRole('button', { name: /Submit Claim for Staff Review/i })
      .click();

    await expect(
      page.getByText(/Ownership claim submitted for staff verification/i),
    ).toBeVisible();

    // 5. Browse + Search + Refresh Persistence
    await page.goto('/browse');
    await assertNoHorizontalOverflow(page);
    await page
      .getByLabel('Search lost and found items')
      .fill('Lost Casio fx-991ES');
    await expect(
      page.getByText('Lost Casio fx-991ES Scientific Calculator'),
    ).toBeVisible();

    // Reload page and confirm browser-local persistence survives refresh
    await page.reload();
    await page
      .getByLabel('Search lost and found items')
      .fill('Lost Casio fx-991ES');
    await expect(
      page.getByText('Lost Casio fx-991ES Scientific Calculator'),
    ).toBeVisible();

    // 6. Switch to Demo Staff View -> Approve Claim -> Confirm Handover -> Return
    await page.getByRole('button', { name: 'Staff View' }).click();
    await page.goto('/staff');
    await assertNoHorizontalOverflow(page);

    // Find the Casio claim card in Review Queue and approve it
    const casioClaimCard = page
      .locator('div')
      .filter({ hasText: 'Casio fx-991ES Plus Scientific Calculator' })
      .filter({ has: page.getByRole('button', { name: /Approve & Issue Pickup Code/i }) })
      .last();

    await casioClaimCard
      .getByRole('button', { name: /Approve & Issue Pickup Code/i })
      .click();

    const approvalBanner = page.getByText(/Claim approved! Pickup handover code/i);
    await expect(approvalBanner).toBeVisible();
    const bannerText = await approvalBanner.innerText();
    const codeMatch = bannerText.match(/CR\d{4}/);
    expect(codeMatch).not.toBeNull();
    const pickupCode = codeMatch![0];

    // Switch to Handover Desk tab and confirm handover with the generated code
    await page.getByRole('tab', { name: /Handover Desk/i }).click();
    const codeInput = page.getByLabel(
      /Enter handover code for Casio fx-991ES Plus Scientific Calculator/i,
    );
    await codeInput.fill(pickupCode);
    await codeInput
      .locator('..')
      .getByRole('button', { name: /Confirm Handover & Mark Returned/i })
      .click();

    await expect(
      page.getByText(/Handover verified and item marked Returned/i),
    ).toBeVisible();

    // Verify Audit History records the staff handover
    await page.getByRole('tab', { name: /Audit History/i }).click();
    await expect(
      page.getByText(/Confirmed handover & marked "Casio fx-991ES Plus Scientific Calculator" returned/i),
    ).toBeVisible();

    // 7. Reset Sample Data restores seeded state
    await page.getByRole('button', { name: /Reset Sample Data/i }).click();
    await page.goto('/browse');
    await page.getByLabel('Search lost and found items').fill('Lost Casio fx-991ES');
    await expect(
      page.getByText(/No items match these filters/i),
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test('claims, activity, and navigation have zero overflow across breakpoints', async ({
    page,
  }) => {
    for (const path of ['/dashboard', '/browse', '/claims', '/activity', '/staff']) {
      await page.goto(path);
      await assertNoHorizontalOverflow(page);
    }
  });
});
