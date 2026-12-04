import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const origin = `http://127.0.0.1:${process.argv[2] ?? 3100}`;
const mode = process.argv[3] ?? "original";
assert.ok(["original", "simple", "compare"].includes(mode), "Use [port] [original|simple|compare].");
const originalTopics = [
  "ordering tea",
  "finding the right train platform",
  "describing the weather on a mountain hike",
  "asking a neighbor to turn down the music",
  "explaining a missed deadline at work",
  "checking into a hotel after midnight",
  "buying fruit at a market",
  "rescheduling a dentist appointment",
  "asking for directions to a museum",
  "returning a jacket to a store",
];
const simpleTopics = ["drinks", "trains", "weather", "pets", "colors", "family", "fruit", "numbers", "places", "clothes"];
const workloads = { original: originalTopics, simple: simpleTopics };
const groups = mode === "compare" ? ["original", "simple"] : [mode];
// Alternate which group goes first in each pair to balance request order.
const trials = originalTopics.flatMap((_, index) => {
  const order = index % 2 === 0 ? groups : [...groups].reverse();
  return order.map(group => ({ group, topic: workloads[group][index] }));
});

// This runs in the browser. Form submission and text paint share a time origin.
function observePreview(form) {
  if (!PerformanceObserver.supportedEntryTypes.includes("element")) {
    throw new Error("This benchmark needs a browser with Element Timing support.");
  }
  form.addEventListener("submit", () => {
    const start = performance.now();
    const paints = new Map();
    const fields = ["hanzi", "pinyin", "english"];
    const timing = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (fields.includes(entry.identifier) && entry.renderTime >= start && entry.intersectionRect.height > 0) {
          paints.set(entry.identifier, entry.renderTime);
        }
      }
      if (paints.size === fields.length) {
        window.previewMs = Math.round(Math.max(...paints.values()) - start);
        timing.disconnect();
      }
    });
    timing.observe({ type: "element", buffered: true });
    const observer = new MutationObserver(() => {
      const row = document.querySelector(".word-row");
      if (!row) return;
      const text = row.querySelectorAll(":scope > strong, :scope > span");
      if (text.length !== fields.length) return;
      fields.forEach((field, index) => text[index].setAttribute("elementtiming", field));
      observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }, { once: true, capture: true });
}

async function measure(browser, topic) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
  try {
    await page.goto(origin);
    await page.getByLabel("Topic or English words").fill(topic);
    await page.locator("form").evaluate(observePreview);
    await page.getByRole("button", { name: "Generate words" }).click();
    await page.waitForFunction(() => Number.isFinite(window.previewMs) || document.querySelector('main p[role="alert"]')?.textContent.trim(),
      null, { timeout: 90000 });
    const alert = page.locator("main").getByRole("alert");
    if (await alert.count()) throw new Error(await alert.innerText());
    const cards = await page.locator(".word-row").count();
    assert.ok(cards >= 1 && cards <= 5, "Expected a preview of one to five cards.");
    return { cards, ms: await page.evaluate(() => window.previewMs) };
  } finally {
    await page.close();
  }
}

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? "msedge" });
try {
  console.log("Warm-up (excluded)", await measure(browser, "introducing yourself to a classmate"));
  const successes = [];
  for (const { group, topic } of trials) {
    try {
      const result = await measure(browser, topic);
      successes.push({ group, ...result });
      console.log(JSON.stringify({ group, topic, ...result }));
    } catch (error) {
      console.error(JSON.stringify({ group, topic, error: error.message }));
    }
  }
  for (const group of groups) {
    const rows = successes.filter(row => row.group === group);
    const times = rows.map(row => row.ms).sort((a, b) => a - b);
    const medianMs = times.length
      ? (times[Math.floor((times.length - 1) / 2)] + times[Math.floor(times.length / 2)]) / 2
      : null;
    const topics = workloads[group].length;
    const cards = rows.reduce((total, row) => total + row.cards, 0);
    console.log({ group, topics, successes: rows.length, failures: topics - rows.length, cards, medianMs });
  }
  if (successes.length < trials.length) process.exitCode = 1;
} finally {
  await browser.close();
}
