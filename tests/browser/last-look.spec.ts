import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { makeDocx, para, heading } from "../make-docx";
import { makePdf } from "../make-pdf";

const SAMPLE = readFileSync("public/sample-paper.docx");
const LINE = "We went to the farm and we saw that all of the cows were looking at us for a long time in the spring.";
const CLEAN = ["Abstract", LINE, "1. Introduction", LINE, LINE];
const pdf = (lines: string[]) => ({ name: "paper.pdf", mimeType: "application/pdf", buffer: Buffer.from(makePdf([lines])) });
const word = async () => ({ name: "clean.docx", mimeType: "", buffer: Buffer.from(await makeDocx([heading("Abstract"), para(LINE), heading("Introduction"), para(LINE)])) });
const choose = (page: Page, file: { name: string; mimeType: string; buffer: Buffer }) => page.getByLabel("Your paper").setInputFiles(file);
const errorsOn = (page: Page) => {
  const errors: string[] = [];
  // A library tries if it may run text as code. Our lock says no, which is what we want. Firefox reports it.
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("blocked a JavaScript eval")) errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
};
const title = (page: Page) => page.getByRole("heading", { level: 1 });
// The site says nothing about it, so ask the browser if the copy is saved.
const ready = (page: Page) => page.evaluate(() => navigator.serviceWorker.ready.then(() => true));

test("the sample shows its slips, and ignoring one lowers the count", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try a sample paper" }).click();
  await expect(title(page)).toHaveText("5 to fix, 5 to check");
  await expect(title(page)).toBeFocused();
  await expect(page.getByRole("article")).toHaveCount(10);
  await expect(page.getByText("We compared 6 numbers in your abstract")).toBeVisible();
  await page.getByRole("button", { name: /^Ignore: Table 3/ }).click();
  await expect(title(page)).toHaveText("4 to fix, 5 to check");
  await page.getByRole("button", { name: "Bring it back" }).click();
  await expect(title(page)).toHaveText("5 to fix, 5 to check");
});

test("a dropped file is checked, and a second one clears the first", async ({ page }) => {
  await page.goto("/");
  const drop = async (bytes: Buffer, name: string) => {
    const data = await page.evaluateHandle(([list, n]) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array(list as number[])], n as string));
      return transfer;
    }, [[...bytes], name] as const);
    await page.locator("main").dispatchEvent("drop", { dataTransfer: data });
  };
  await drop(SAMPLE, "first.docx");
  await expect(title(page)).toHaveText("5 to fix, 5 to check");
  await page.getByRole("button", { name: /^Ignore: Table 3/ }).click();
  await drop((await word()).buffer, "second.docx");
  await expect(title(page)).toHaveText(/^No slips found/);
  await expect(page.getByText("second.docx")).toBeVisible();
  await expect(page.getByText("ignored.")).toHaveCount(0);
});

test("a level with nothing in it is not counted", async ({ page }) => {
  await page.goto("/");
  await choose(page, { name: "a.docx", mimeType: "", buffer: Buffer.from(await makeDocx([para(`TODO: ${LINE}`)])) });
  await expect(title(page)).toHaveText("1 to fix");
});

test("a clean PDF says what it can and cannot tell", async ({ page }) => {
  await page.goto("/");
  await choose(page, pdf(CLEAN));
  await expect(title(page)).toHaveText(/^No slips found. Your move, Reviewer/);
  await expect(page.getByText("Word gives a better check.", { exact: true })).toBeVisible();
  await expect(page.getByText("it does not judge your science")).toBeVisible();
});

for (const [name, buffer, message] of [
  ["broken.docx", Buffer.from("PK and then nothing"), "We could not open this file."],
  ["old.doc", Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]), "This is an old Word file"],
  ["scan.pdf", Buffer.from(makePdf([[]])), "This PDF is a picture of a page"],
  ["photo.jpg", Buffer.from("not a paper"), "This is not a Word or PDF file."],
] as const) {
  test(`${name} gets a clear message, and the next file still works`, async ({ page }) => {
    await page.goto("/");
    await choose(page, { name, mimeType: "", buffer });
    await expect(page.getByRole("main").getByRole("alert")).toContainText(message);
    await choose(page, await word());
    await expect(title(page)).toHaveText(/^No slips found/);
  });
}

test("it works with the keyboard only", async ({ page }) => {
  await page.goto("/");
  const press = async (name: string) => {
    const target = page.getByRole("button", { name });
    for (let i = 0; i < 30 && !(await target.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
    await expect(target).toBeFocused();
    await page.keyboard.press("Enter");
  };
  await press("Try a sample paper");
  await expect(title(page)).toHaveText("5 to fix, 5 to check");
  await press("Share");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("copy, save and share", async ({ page, context, browserName }) => {
  const canRead = browserName === "chromium"; // only this one lets a test look at what was copied
  if (canRead) await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.getByRole("button", { name: "Try a sample paper" }).click();
  if (canRead) {
    await page.getByRole("button", { name: "Copy the list" }).click();
    await expect(page.getByText("List copied.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("1. FIX: 45 out of 120 is 37.5%, not 35.7%.");
  }
  const [report] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save the report" }).click()]);
  expect(readFileSync((await report.path())!, "utf8")).toMatch(/^Last Look: 5 to fix, 5 to check/);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("heading")).toHaveText("Last Look found 10 slips before Reviewer 2 did.");
  await expect(page.getByRole("dialog").getByRole("heading")).toBeFocused(); // not a button, which would get a ring around it
  const [picture] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Save picture" }).click()]);
  const png = readFileSync((await picture.path())!);
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
});

test("the last line says who built it, and nothing else", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  const last = page.getByRole("contentinfo");
  await expect(last).toHaveText("Built by Badar HossainPrivacy");
  await expect(last.getByRole("link", { name: "Badar Hossain" })).toHaveAttribute("href", "https://badar-hossain.me/");
  await expect(last.getByRole("link", { name: "Ravenence" })).toHaveAttribute("href", "https://ravenence.com");
  const logo = last.getByRole("img", { name: "Ravenence" });
  await expect.poll(() => logo.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
});

test("nothing is wider than a small phone", async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 320, height: 640 } })).newPage();
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.goto("/");
  await fits();
  await page.getByRole("button", { name: "Try a sample paper" }).click();
  await expect(title(page)).toHaveText("5 to fix, 5 to check");
  await fits();
  await page.goto("/privacy");
  await fits();
});

test("after one visit it works without internet, for Word and PDF", async ({ page, context }) => {
  await page.goto("/");
  await ready(page);
  await context.setOffline(true);
  await page.reload();
  const errors = errorsOn(page);
  await choose(page, pdf(CLEAN));
  await expect(title(page)).toHaveText(/^No slips found/);
  await page.getByRole("button", { name: "Check another paper" }).click();
  await choose(page, { name: "a.docx", mimeType: "", buffer: SAMPLE });
  await expect(title(page)).toHaveText("5 to fix, 5 to check");
  expect(errors).toEqual([]); // the checks ran beside the page, not on it
  await page.goto("/privacy");
  await expect(title(page)).toHaveText("Your paper never leaves your device");
});

test("checking a paper sends nothing out", async ({ page, baseURL }) => {
  const asked: string[] = [];
  page.on("request", (r) => {
    const { protocol, origin, pathname, search } = new URL(r.url());
    if (protocol === "blob:") return;
    // Our own icons and the worker have fixed settings behind the "?". Nothing else may.
    const extra = /^\/(?:apple-)?icon/.test(pathname) || search.startsWith("?params=") ? "" : search;
    asked.push(`${r.method()} ${origin}${extra}${r.postData() ? " WITH DATA" : ""}`);
  });
  const blocked = errorsOn(page);
  await page.goto("/");
  await choose(page, { name: "secret-title.docx", mimeType: "", buffer: SAMPLE });
  await expect(title(page)).toHaveText("5 to fix, 5 to check");
  await chooseAgain(page);
  expect([...new Set(asked)]).toEqual([`GET ${new URL(baseURL!).origin}`]);
  expect(blocked).toEqual([]);
  // And the lock holds: even our own page cannot reach another site.
  expect(await page.evaluate(() => fetch("https://example.com/", { method: "POST", body: "x" }).then(() => "sent", () => "blocked"))).toBe("blocked");
});

async function chooseAgain(page: Page) {
  await page.getByRole("button", { name: "Check another paper" }).click();
  await choose(page, pdf(CLEAN));
  await expect(title(page)).toHaveText(/^No slips found/);
}
