import { test, expect, type Page } from "@playwright/test";
import { fileURLToPath } from "url";

const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const upload = (page: Page, name: string) => page.setInputFiles("#sarif-file-input", fixture(name));
// Findings are the options of the findings listbox (menus elsewhere have items of their own).
const findings = (page: Page) => page.getByRole("listbox", { name: /Findings/ }).getByRole("option");
const detailTitle = (page: Page) => page.locator("h2#finding-detail-title");
const selected = (page: Page) => page.getByRole("listbox", { name: /Findings/ }).getByRole("option", { selected: true });

test("uploads a SARIF file and renders the parsed finding", async ({ page }) => {
  await page.goto("/");
  await upload(page, "sample.sarif");
  await expect(findings(page).filter({ hasText: /Planted SQL injection/i })).toBeVisible();
  await findings(page).first().click();
  await expect(page.getByRole("heading", { level: 2, name: /Planted SQL injection/i })).toBeVisible();
  await expect(page.getByText("SQLI-1")).toBeVisible();
});

test("shows an error for a malformed (non-JSON) file", async ({ page }) => {
  await page.goto("/");
  await upload(page, "malformed.json");
  await expect(page.getByText(/could not be opened: it is not valid JSON/i)).toBeVisible();
});

test("lists findings most severe first", async ({ page }) => {
  await page.goto("/");
  await upload(page, "mixed-severity.sarif");
  await expect(findings(page)).toHaveCount(4);
  await expect(findings(page).nth(0)).toContainText("Remote code execution");
  await expect(findings(page).nth(1)).toContainText("SQL injection");
  await expect(findings(page).nth(2)).toContainText("Weak hash");
  await expect(findings(page).nth(3)).toContainText("Verbose logging");
});

test("findings are operable by keyboard", async ({ page }) => {
  await page.goto("/");
  await upload(page, "mixed-severity.sarif");
  await findings(page).first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(selected(page)).toContainText("SQL injection");
  await expect(selected(page)).toBeFocused();
  await page.keyboard.press("End");
  await expect(selected(page)).toContainText("Verbose logging");
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  await expect(detailTitle(page)).toHaveText("Remote code execution");
  await expect(detailTitle(page)).toBeFocused();
  await page.getByRole("button", { name: "Next finding" }).click();
  await expect(detailTitle(page)).toHaveText("SQL injection in user lookup");
  await expect(page.getByText("2 of 4")).toBeVisible();
});

test("the finding header stays in place while the write-up scrolls", async ({ page }) => {
  await page.goto("/");
  await upload(page, "mixed-severity.sarif");
  await findings(page).first().click();
  const title = detailTitle(page);
  const before = await title.boundingBox();
  const details = page.getByRole("region", { name: "Finding details" });
  await details.evaluate(el => { el.scrollTop = el.scrollHeight; });
  expect(await details.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  expect((await title.boundingBox())!.y).toBe(before!.y);
  await expect(page.getByRole("button", { name: "Copy location src/Exec.java:7" })).toBeVisible();
});

test("the file input has a label and export waits for a scan", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Choose file" })).toBeVisible();
  await expect(page.getByLabel("SARIF file", { exact: true })).toHaveAttribute("type", "file");
  await expect(page.getByRole("button", { name: "Export report" })).toBeDisabled();
});

test("the page keeps its h1 on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "SARIF Viewer" })).toHaveCount(1);
});

test("opens the bundled demo scan and shows the scan overview", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open demo scan" }).click();
  await expect(findings(page).first()).toHaveAttribute("aria-setsize", "83");
  await expect(page.getByRole("heading", { level: 2, name: "Scan overview" })).toBeVisible();
  await expect(page.getByText("demo-bookstore.sarif").first()).toBeVisible();
});

test("Close scan returns to the welcome card and forgets the kept scan", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open demo scan" }).click();
  await expect(findings(page).first()).toBeVisible();
  await page.getByRole("button", { name: "Close scan" }).click();
  await expect(page.getByRole("heading", { name: "Welcome to the Glog.AI SARIF Viewer" })).toBeVisible();
  await expect(findings(page)).toHaveCount(0);
  // The kept copy is gone too: the next visit opens on the welcome card, not the closed scan.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Welcome to the Glog.AI SARIF Viewer" })).toBeVisible();
});

test("severity chips and the search box filter the list", async ({ page }) => {
  await page.goto("/");
  await upload(page, "mixed-severity.sarif");
  const severity = page.getByRole("group", { name: "Severity" });
  await severity.getByRole("button", { name: /Critical/ }).click();
  await expect(severity.getByRole("button", { name: /Critical/ })).toHaveAttribute("aria-pressed", "false");
  await expect(findings(page)).toHaveCount(3);
  await expect(page.getByRole("status").filter({ hasText: "3 of 4 findings shown" })).toBeAttached();
  await severity.getByRole("button", { name: /Critical/ }).click();

  await page.locator("main").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("/");
  await expect(page.getByLabel("Search findings")).toBeFocused();
  await page.keyboard.type("Exec.java");
  await expect(findings(page)).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(findings(page)).toHaveCount(4);
});

test("the overview filters by severity and weakness, and Overview returns to it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open demo scan" }).click();
  await page.getByRole("button", { name: /^CWE-89 SQL Injection/ }).click();
  await expect(page.getByRole("button", { name: "Remove tag filter CWE-89" })).toBeVisible();
  await expect(findings(page)).toHaveCount(8);
  await page.getByRole("button", { name: "Remove tag filter CWE-89" }).click();
  await page.getByRole("button", { name: /^Low: 18 findings/ }).click();
  // The list renders only the rows in view; its size is the whole filtered count.
  await expect(findings(page).first()).toHaveAttribute("aria-setsize", "18");
  await findings(page).first().click();
  await page.getByRole("button", { name: "Overview" }).click();
  await expect(page.getByRole("heading", { name: "Scan overview" })).toBeVisible();
});

test("the list width is kept on reload, and the list always starts open", async ({ page }) => {
  await page.goto("/");
  const pane = page.locator("#findings-pane");
  const width = () => pane.evaluate(el => el.getBoundingClientRect().width);
  const start = await width();
  const divider = page.getByRole("separator", { name: "Resize findings list" });
  await divider.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect.poll(width).toBeGreaterThan(start + 20);
  const resized = await width();
  // The width is saved as a percentage of the page once the resize ends.
  const saved = () => page.evaluate(() => localStorage.getItem("glog-sarif-split") || "");
  await expect.poll(saved).toMatch(/^4[0-5](\.\d+)?$/);
  await page.reload();
  await expect.poll(width).toBeCloseTo(resized, 0);
  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  await expect.poll(width).toBe(0);
  // A collapse is not saved: a new visit opens the list again, at the width it had before.
  await expect.poll(saved).toMatch(/^4[0-5](\.\d+)?$/);
  await page.reload();
  await expect.poll(width).toBeCloseTo(resized, 0);
  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  await expect.poll(width).toBe(0);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("shows the list, then one finding full screen, and Back returns to the same row", async ({ page }) => {
    await page.goto("/");
    await upload(page, "mixed-severity.sarif");
    await expect(page.getByRole("separator")).toHaveCount(0);
    await findings(page).nth(1).click();
    await expect(detailTitle(page)).toHaveText("SQL injection in user lookup");
    await expect(detailTitle(page)).toBeFocused();
    await expect(findings(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\?f=[0-9a-z]+$/);

    await page.getByRole("button", { name: "Back to findings" }).click();
    await expect(findings(page)).toHaveCount(4);
    await expect(page).not.toHaveURL(/\?f=/);
    await expect(selected(page)).toContainText("SQL injection");
    await expect(selected(page)).toBeFocused();
  });

  test("the browser back button closes the finding and a link reopens it", async ({ page }) => {
    await page.goto("/");
    await upload(page, "mixed-severity.sarif");
    await findings(page).first().click();
    await page.getByRole("button", { name: "Next finding" }).click();
    await expect(detailTitle(page)).toHaveText("SQL injection in user lookup");
    const link = page.url();

    await page.goBack();
    await expect(findings(page)).toHaveCount(4);

    await page.goto(link);
    await expect(detailTitle(page)).toHaveText("SQL injection in user lookup");
    await page.getByRole("button", { name: "Back to findings" }).click();
    await expect(findings(page)).toHaveCount(4);
  });

  test("arrow keys move through the list without opening findings", async ({ page }) => {
    await page.goto("/");
    await upload(page, "mixed-severity.sarif");
    await findings(page).first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(selected(page)).toContainText("SQL injection");
    await expect(detailTitle(page)).toHaveCount(0);
    await page.keyboard.press("Enter");
    await expect(detailTitle(page)).toHaveText("SQL injection in user lookup");
  });

  test("the page never scrolls sideways at 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");
    await page.getByRole("button", { name: "Open demo scan" }).click();
    await expect(findings(page).first()).toHaveAttribute("aria-setsize", "83");
    const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await page.getByRole("button", { name: "Export" }).click();
    const menu = await page.getByRole("menu").boundingBox();
    expect(menu!.x).toBeGreaterThanOrEqual(0);
    expect(menu!.x + menu!.width).toBeLessThanOrEqual(320);
    await page.keyboard.press("Escape");
    expect(await sideways()).toBe(0);
    await findings(page).first().click();
    expect(await sideways()).toBe(0);
  });

  test("the open file name is not squeezed by the file buttons", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open demo scan" }).click();
    await expect(findings(page).first()).toHaveAttribute("aria-setsize", "83");
    // Close scan and Open another file wrap onto their own row, so the whole name fits.
    const name = page.getByText("Open: demo-bookstore.sarif");
    await expect(name).toBeVisible();
    expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(page.getByRole("button", { name: "Close scan" })).toBeVisible();
  });
});

// Drop a file the way a browser does: dragenter, dragover, drop, with a DataTransfer of Files.
const dropFile = async (page: Page, name: string, text: string, extra = 0) => {
  await page.evaluate(({ name, text, extra }) => {
    const dt = new DataTransfer();
    dt.items.add(new File([text], name, { type: "application/json" }));
    for (let i = 0; i < extra; i++) dt.items.add(new File(["{}"], `extra-${i}.sarif`));
    for (const type of ["dragenter", "dragover", "drop"]) {
      document.body.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
    }
  }, { name, text, extra });
};

test("a file dropped anywhere on the page opens", async ({ page }) => {
  await page.goto("/");
  const fs = await import("fs");
  const text = fs.readFileSync(fixture("mixed-severity.sarif"), "utf8");
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(["{}"], "x.sarif"));
    document.body.dispatchEvent(new DragEvent("dragenter", { bubbles: true, cancelable: true, dataTransfer: dt }));
  });
  await expect(page.getByText("Drop to open the SARIF file")).toBeVisible();
  await dropFile(page, "dropped.sarif", text);
  await expect(page.getByText("Drop to open the SARIF file")).toBeHidden();
  await expect(findings(page)).toHaveCount(4);
  await expect(page.getByText("dropped.sarif").first()).toBeVisible();
});

test("dropping several files opens the first and says so", async ({ page }) => {
  await page.goto("/");
  const fs = await import("fs");
  await dropFile(page, "first.sarif", fs.readFileSync(fixture("mixed-severity.sarif"), "utf8"), 2);
  await expect(findings(page)).toHaveCount(4);
  await expect(page.getByText(/The other 2 were not opened/).first()).toBeVisible();
});

test("a dropped file that is not SARIF keeps the open scan", async ({ page }) => {
  await page.goto("/");
  await upload(page, "mixed-severity.sarif");
  await dropFile(page, "notes.txt", "hello");
  await expect(page.getByText(/"notes.txt" could not be opened: it is not valid JSON/)).toBeVisible();
  await expect(findings(page)).toHaveCount(4);
});

test("the export menu picks a report type, shows its scope and downloads it", async ({ page }) => {
  await page.goto("/");
  await upload(page, "mixed-severity.sarif");
  await page.getByRole("group", { name: "Severity" }).getByRole("button", { name: /Low/ }).click();
  await expect(findings(page)).toHaveCount(3);

  await page.getByRole("button", { name: "Export report" }).click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitemradio", { name: /Technical details/ })).toHaveAttribute("aria-checked", "true");
  await menu.getByRole("menuitemradio", { name: /Executive summary/ }).click();
  // Choosing a type keeps the menu open for the download.
  await expect(menu.getByRole("menuitemradio", { name: /Executive summary/ })).toHaveAttribute("aria-checked", "true");
  await expect(menu.getByText("Covers the 3 of 4 findings the filters show.")).toBeVisible();

  const download = page.waitForEvent("download");
  await menu.getByRole("menuitem", { name: "Download Markdown" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^sarif-executive-summary-\d{4}-\d{2}-\d{2}\.md$/);
  await expect(page.getByText(/Executive summary as Markdown, 3 of 4 findings/).first()).toBeVisible();
});

test("the export menu downloads a PDF", async ({ page }) => {
  await page.goto("/");
  await upload(page, "mixed-severity.sarif");
  await page.getByRole("button", { name: "Export report" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Download PDF" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  await expect(page.getByText(/Technical details as PDF, all 4 findings/).first()).toBeVisible();
});

// A scan this size used to put every row in the DOM (35k nodes for 5000 findings).
const bigScan = (count: number) => Buffer.from(JSON.stringify({
  version: "2.1.0",
  runs: [{
    tool: { driver: { name: "bulk", rules: [{ id: "R1" }] } },
    results: Array.from({ length: count }, (_, i) => ({
      ruleId: "R1",
      level: "warning",
      message: { text: `Bulk finding ${String(i + 1).padStart(4, "0")}` },
      locations: [{ physicalLocation: { artifactLocation: { uri: `src/file${i}.ts` }, region: { startLine: i + 1 } } }],
    })),
  }],
}));

test("a long list renders only the rows in view and stays keyboard operable", async ({ page }) => {
  await page.goto("/");
  await page.setInputFiles("#sarif-file-input", { name: "big.sarif", mimeType: "application/json", buffer: bigScan(2000) });
  await expect(page.getByRole("heading", { name: /Findings \(2000\)/ })).toBeVisible();
  expect(await findings(page).count()).toBeLessThan(60);
  await expect(findings(page).first()).toHaveAttribute("aria-setsize", "2000");

  await findings(page).first().focus();
  await page.keyboard.press("End");
  const focused = page.locator("[role=option]:focus");
  await expect(focused).toHaveAttribute("aria-posinset", "2000");
  await expect(focused).toHaveAttribute("aria-selected", "true");
  await expect(focused).toBeInViewport();

  // Scrolled away with the mouse, the selected row is still the list's tab stop.
  await page.getByRole("listbox", { name: /Findings/ }).evaluate(el => { el.scrollTop = 0; });
  await page.locator("#findings-search").focus();
  await page.keyboard.press("Tab");
  await expect(page.locator("[role=option]:focus")).toHaveAttribute("aria-posinset", "2000");
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("[role=option]:focus")).toHaveAttribute("aria-posinset", "1999");
  await expect(page.locator("[role=option]:focus")).toBeInViewport();
});

test("the export menu says how many findings each framework report maps", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open demo scan" }).click();
  await expect(page.getByRole("heading", { name: /Findings \(83\)/ })).toBeVisible();
  await page.getByRole("button", { name: "Export report" }).click();
  const menu = page.getByRole("menu");
  // The demo is a Glog scan with CWE tags only; ATT&CK used to find nothing in it.
  await expect(menu.getByRole("menuitemradio", { name: /MITRE ATT&CK/ })).toContainText("57 mapped");
  await expect(menu.getByRole("menuitemradio", { name: /OWASP Top 10/ })).toContainText("80 mapped");
  await expect(menu.getByRole("menuitemradio", { name: /Executive summary/ })).not.toContainText("mapped");
  await page.keyboard.press("Escape");
  // A click while the menu is still animating closed does not reopen it.
  await expect(menu).toBeHidden();
  await page.locator("#findings-search").fill("Cross-Site Scripting");
  await page.getByRole("button", { name: "Export report" }).click();
  await expect(menu.getByRole("menuitemradio", { name: /CWE Top 25/ })).toContainText(/\d+ mapped/);
  await expect(menu.getByRole("menuitemradio", { name: /MITRE ATT&CK/ })).not.toContainText("57 mapped");
});

test("a scan larger than localStorage allows comes back after a reload", async ({ page }) => {
  await page.goto("/");
  // About 7 MB, past the 5 MB localStorage limit that used to drop it.
  const padded = JSON.parse(bigScan(3000).toString());
  for (const r of padded.runs[0].results) r.message.markdown = `## Vulnerability Description\n\n${"x".repeat(2300)}`;
  await page.setInputFiles("#sarif-file-input", { name: "large.sarif", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(padded)) });
  await expect(page.getByRole("heading", { name: /Findings \(3000\)/ })).toBeVisible();
  await expect(page.getByText("File too large to keep")).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("heading", { name: /Findings \(3000\)/ })).toBeVisible();
  await expect(page.getByText("Open: large.sarif")).toBeVisible();
  await expect(page.getByText(/Restored from your last visit, saved /)).toBeVisible();
  // Nothing of it is left in localStorage.
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("lastSarif")))).toEqual([]);
});

test("the write-up has section links, numbered code and a collapsed example", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open demo scan" }).click();
  await findings(page).filter({ hasText: "Command Injection Through Non-Literal Input" }).first().click();

  // The snippet is numbered from the finding's line and dedented.
  const snippet = page.getByRole("group", { name: /^Code snippet, .*AdminController\.java:33/ });
  await expect(snippet).toContainText("33");
  await expect(snippet.locator("code")).toContainText(/^33Process p = Runtime/);

  const links = page.getByRole("navigation", { name: "Write-up sections" });
  await expect(links.getByRole("button")).toHaveText(["Code", "Description", "Fix", "Dependencies", "Mitigation", "References", "Example"]);

  // Example code that is not the project's starts collapsed; its link opens it and moves focus.
  const example = page.locator("details");
  await expect(example).not.toHaveAttribute("open", "");
  await links.getByRole("button", { name: "Example" }).click();
  await expect(example).toHaveAttribute("open", "");
  await expect(page.getByRole("heading", { name: "Standalone Example (not your code)" })).toBeFocused();

  // Links scroll the pane without adding history entries.
  expect(page.url()).not.toContain("#");
});
