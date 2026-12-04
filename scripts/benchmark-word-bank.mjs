import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const [mode, topic] = process.argv.slice(2);
assert.ok(["baseline", "compare", "freshness"].includes(mode),
  "Use baseline, compare, or freshness followed by a topic for Add Words.");
const baseline = { port: process.env.BASELINE_PORT ?? 3125, log: process.env.BASELINE_READ_LOG };
const cached = { port: process.env.CACHED_PORT ?? 3126, log: process.env.CACHED_READ_LOG };
const origin = server => `http://127.0.0.1:${server.port}`;

function reads(server) {
  const statuses = readFileSync(server.log, "utf8").trim().split(/\s+/).filter(Boolean);
  assert.ok(statuses.every(s => /^2\d\d$/.test(s)), "Supabase read failed");
  return statuses.length;
}

// Mark the first hanzi before paint, even when Next streams it in a hidden subtree.
// Edge reports its actual viewport paint on the document's navigation clock.
function observeWordPaint() {
  new PerformanceObserver(list => {
    for (const entry of list.getEntries()) {
      if (entry.identifier === "first-saved-word" && entry.intersectionRect.height > 0) {
        window.wordPaint ??= { ms: entry.renderTime, hanzi: entry.element.textContent };
      }
    }
  }).observe({ type: "element", buffered: true });
  const observer = new MutationObserver(() => {
    const word = document.querySelector(".word-row strong");
    if (word) {
      word.setAttribute("elementtiming", "first-saved-word");
      observer.disconnect();
    }
  });
  observer.observe(document, { childList: true, subtree: true });
}

async function freshPage(browser) {
  const context = await browser.newContext({ serviceWorkers: "block" });
  // Direct document loads only. Link prefetches would contaminate read counts.
  await context.route(url => url.searchParams.has("_rsc"), route => route.abort());
  return context.newPage();
}

async function bank(browser, server, label) {
  const page = await freshPage(browser);
  try {
    await page.addInitScript(observeWordPaint);
    const before = reads(server);
    await page.goto(origin(server) + "/bank");
    await page.waitForFunction(() => window.wordPaint);
    const paint = await page.evaluate(() => window.wordPaint);
    const rows = await page.locator("li.word-row").evaluateAll(items => items.map(row =>
      Array.from(row.querySelectorAll("strong, span[lang], strong + span + span"), el => el.textContent)));
    assert.equal(rows[0][0], paint.hanzi);
    assert.ok(paint.ms > 0);
    const digest = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
    const result = { label, ms: paint.ms, reads: reads(server) - before, words: rows.length, digest };
    console.log(JSON.stringify(result));
    return { ...result, rows };
  } finally {
    await page.context().close();
  }
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}

async function compare(browser) {
  const initial = await bank(browser, baseline, "baseline warm-up");
  const fill = await bank(browser, cached, "first cache fill");
  assert.equal(fill.digest, initial.digest);
  const expectedReads = 1 + Math.floor(initial.words / 100);
  assert.equal(initial.reads, expectedReads);
  assert.equal(fill.reads, expectedReads, "Start with an empty comparison cache");
  const before = [], after = [];
  for (let i = 1; i <= 10; i++) {
    const a = await bank(browser, baseline, `baseline ${i}`);
    const b = await bank(browser, cached, `warm ${i}`);
    for (const visit of [a, b]) assert.equal(visit.digest, initial.digest);
    assert.equal(a.reads, expectedReads);
    assert.equal(b.reads, 0);
    before.push(a.ms);
    after.push(b.ms);
  }
  const a = median(before), b = median(after);
  console.log({ baselineMedian: a, warmMedian: b, reductionPercent: 100 * (a - b) / a });
}

async function freshness(browser) {
  assert.ok(topic, "Supply a generation topic with a new word to save");
  const old = await bank(browser, cached, "before save");
  assert.equal(old.reads, 0, "Start with a warm cache");
  const page = await freshPage(browser);
  try {
    await page.goto(origin(cached));
    await page.getByLabel("Topic or English words").fill(topic);
    await page.getByRole("button", { name: "Generate words" }).click();
    await page.getByRole("checkbox").first().waitFor({ timeout: 90000 });
    const choices = page.locator("label.word-row");
    const names = await choices.locator("strong").allTextContents();
    const index = names.findIndex(name => !old.rows.some(row => row[0] === name));
    assert.ok(index >= 0, "Choose a topic with a new word");
    await choices.nth(index).getByRole("checkbox").check();
    await page.getByRole("button", { name: "Save selected (1)" }).click();
    await page.getByText("Added 1. Already in bank: 0.", { exact: false }).waitFor();
    const next = await bank(browser, cached, "next bank after save");
    assert.equal(next.rows[0][0], names[index]);
    assert.deepEqual(next.rows.slice(1), old.rows);
    assert.equal(next.reads, 1 + Math.floor(next.words / 100));
    const practice = await freshPage(browser);
    try {
      const before = reads(cached);
      await practice.goto(origin(cached) + "/practice");
      await practice.getByRole("button", { name: "Hear → meaning" }).click();
      for (const [hanzi, pinyin, english] of [...next.rows].reverse()) {
        await practice.getByRole("button", { name: "Reveal", exact: true }).click();
        const card = practice.locator('[aria-live="polite"]').filter({ has: practice.locator("strong.practice-word") });
        assert.equal(await card.locator("strong").innerText(), hanzi);
        assert.equal(await card.locator('[lang="zh-Latn"]').innerText(), pinyin);
        assert.equal(await card.locator("p").last().innerText(), english);
        await practice.getByRole("button", { name: "Got it" }).click();
      }
      await practice.getByRole("heading", { name: "Round complete" }).waitFor();
      assert.equal(reads(cached) - before, 0);
      console.log({ added: next.rows[0], practiceCards: next.words, practiceReads: 0 });
    } finally {
      await practice.context().close();
    }
  } finally {
    await page.context().close();
  }
}

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? "msedge" });
try {
  console.log(`Browser ${browser.version()}, Node ${process.version}`);
  if (mode === "baseline") await bank(browser, baseline, "initial production baseline");
  if (mode === "compare") await compare(browser);
  if (mode === "freshness") await freshness(browser);
} finally {
  await browser.close();
}
