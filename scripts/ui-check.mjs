import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const out = "/tmp/vocab-ui";
mkdirSync(out, { recursive: true });
const errors = [];
const browser = await chromium.launch({
  executablePath: "/usr/local/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (error) => errors.push(error.message));

function fail(message) {
  throw new Error(message);
}

async function putProgress(store) {
  const response = await page.request.put("http://127.0.0.1:5173/api/progress", {
    data: store,
    headers: { "content-type": "application/json" },
  });
  if (!response.ok()) fail(`progress save failed: ${response.status()}`);
}

await putProgress({ version: 1, lastUnitId: null, route: { name: "outline" }, units: {} });
await page.goto("http://127.0.0.1:5173/", { waitUntil: "networkidle" });
await page.getByTestId("tab-outline").waitFor();
await page.screenshot({ path: `${out}/01-outline.png`, fullPage: true });

await page.getByTestId("tab-path").click();
await page.screenshot({ path: `${out}/02-path.png`, fullPage: true });
await page.getByTestId("tab-stats").click();
await page.getByTestId("stats-empty").waitFor();
await page.screenshot({ path: `${out}/03-stats-empty.png`, fullPage: true });
await page.getByTestId("tab-outline").click();
await page.getByTestId("unit-u1").click();
await page.getByTestId("practice").waitFor();
await page.getByTestId("chinese").waitFor();
const firstChinese = (await page.getByTestId("chinese").innerText()).trim();
if (!firstChinese.includes("口径对齐")) fail(`unexpected first prompt: ${firstChinese}`);
await page.screenshot({ path: `${out}/04-practice.png` });

await page.keyboard.type("Wa");
await page.keyboard.press("Enter");
await page.getByTestId("error").waitFor();
const kept = (await page.getByTestId("slot-text-0").innerText()).replace(/\s/g, "");
if (kept !== "Wa") fail(`wrong submit cleared text: ${kept}`);
if (await page.locator(".current-word").count()) fail("a large word is still floating above the blanks");
const slotFont = await page.getByTestId("slot-text-0").evaluate((node) => Number.parseFloat(getComputedStyle(node).fontSize));
if (slotFont < 30 || slotFont > 42) fail(`typed letters are not clearly larger: ${slotFont}px`);
if ((await page.getByTestId("slot-0").getAttribute("data-wrong")) !== "true") fail("first slot was not marked wrong");
const red = await page.getByTestId("line-0").evaluate((node) => getComputedStyle(node).backgroundColor);
if (red !== "rgb(210, 75, 75)") fail(`expected red underline, got ${red}`);
await page.screenshot({ path: `${out}/05-wrong.png` });

await page.keyboard.press("Backspace");
await page.keyboard.press("Backspace");
await page.keyboard.type("We need alignment before the client call tomorrow");
await page.keyboard.press("Enter");
await page.getByText("正确").waitFor();
await page.waitForFunction(
  () => document.querySelector("[data-testid='chinese']")?.textContent?.includes("待办"),
  null,
  { timeout: 4000 },
);
await page.keyboard.type("Each");
await page.keyboard.press("Space");
if ((await page.getByTestId("slot-1").getAttribute("data-active")) !== "true") fail("space did not move to the next word");
if ((await page.getByTestId("slot-text-0").innerText()).trim() !== "Each") fail("completed word was not kept on its underline");

await page.keyboard.press("Control+;");
await page.getByTestId("answer").waitFor();
const answerText = (await page.getByTestId("answer").innerText()).replace(/\s+/g, " ");
if (!answerText.includes("Each action item needs an owner by Friday.")) fail(`answer missing: ${answerText}`);
const answerBox = await page.getByTestId("answer").boundingBox();
const chineseBox = await page.getByTestId("chinese").boundingBox();
if (!answerBox || !chineseBox || answerBox.y >= chineseBox.y) fail("answer is not above the Chinese sentence");
const textBox = await page.getByTestId("slot-text-0").locator(".slot-letters").boundingBox();
const lineBox = await page.getByTestId("line-0").boundingBox();
const slotBox = await page.getByTestId("slot-0").boundingBox();
if (!textBox || !lineBox || !slotBox) fail("missing slot geometry");
if (textBox.y + textBox.height > lineBox.y) fail("letters overlap the underline");
const gap = lineBox.y - (textBox.y + textBox.height);
if (gap > 16) fail(`letters are too far above the line: ${gap}px`);
const textMidX = textBox.x + textBox.width / 2;
const lineMidX = lineBox.x + lineBox.width / 2;
if (Math.abs(textMidX - lineMidX) > 4) fail(`word is not centered over its underline: ${textMidX} vs ${lineMidX}`);
const copies = await page.locator(".typing").getByText("Each", { exact: true }).count();
if (copies !== 1) fail(`typed word is shown ${copies} times`);
const activeLine = await page.getByTestId("line-1").evaluate((node) => getComputedStyle(node).backgroundColor);
if (activeLine !== "rgb(124, 92, 252)") fail(`expected purple active underline, got ${activeLine}`);
await page.screenshot({ path: `${out}/06-reveal.png` });

await page.reload({ waitUntil: "networkidle" });
await page.getByTestId("answer").waitFor();
if (!(await page.getByTestId("slot-text-0").innerText()).includes("Each")) fail("reload dropped typed text");

await page.getByRole("button", { name: "大纲" }).click();
await page.getByTestId("unit-u1").waitFor();
const card = await page.getByTestId("unit-u1").innerText();
if (!card.includes("最近学习")) fail(`recent unit not highlighted: ${card}`);
if (!card.includes("已练 1 / 40")) fail(`progress not shown: ${card}`);
await page.screenshot({ path: `${out}/07-outline-progress.png`, fullPage: true });
await page.reload({ waitUntil: "networkidle" });
await page.getByTestId("continue").click();
await page.getByTestId("practice").waitFor();
if (!(await page.getByTestId("slot-text-0").innerText()).includes("Each")) fail("继续练习 did not restore the item");
await page.getByTestId("tab-stats").waitFor({ state: "hidden" }).catch(() => {});
await page.screenshot({ path: `${out}/08-resumed.png` });

await page.setViewportSize({ width: 1100, height: 760 });
await page.screenshot({ path: `${out}/09-narrow-practice.png` });
await page.getByRole("button", { name: "大纲" }).click();
await page.screenshot({ path: `${out}/10-narrow-outline.png`, fullPage: true });

await page.setViewportSize({ width: 1440, height: 900 });
const seeded = readFileSync("/tmp/vocab-retest.json", "utf8");
await putProgress(JSON.parse(seeded));
await page.reload({ waitUntil: "networkidle" });
await page.getByTestId("progress").waitFor();
const progress = (await page.getByTestId("progress").innerText()).replace(/\s+/g, " ");
if (!progress.includes("再测")) fail(`expected retest progress, got ${progress}`);
if (await page.getByTestId("answer").count()) fail("retest showed the answer before reveal");
await page.screenshot({ path: `${out}/11-retest.png` });
await page.keyboard.type("We need alignment before the client call tomorrow");
await page.keyboard.press("Enter");
await page.getByTestId("complete").waitFor({ timeout: 4000 });
const score = await page.getByTestId("score").innerText();
const completeText = await page.getByTestId("complete").innerText();
if (!completeText.includes("再测 1 项")) fail(`completion missing retest count: ${completeText}`);
await page.screenshot({ path: `${out}/12-complete.png` });
await page.getByTestId("back-outline").click();
await page.getByTestId("tab-stats").click();
await page.getByTestId("stats").waitFor();
await page.screenshot({ path: `${out}/13-stats.png`, fullPage: true });

if (errors.length) fail(`page errors: ${errors.join(" | ")}`);
console.log(JSON.stringify({ ok: true, firstChinese, progress, score, errors }, null, 2));
await browser.close();
