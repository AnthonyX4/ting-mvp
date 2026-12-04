import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const [port, ...lists] = process.argv.slice(2);
assert.ok(/^\d+$/.test(port) && lists.length === 2,
  "Usage: node scripts/benchmark-playback.mjs PORT WORD,WORD,... WORD,WORD,...");
const batches = lists.map(list => list.split(",").map(word => word.trim()));
const words = batches.flat();
assert.ok(words.every(Boolean) && new Set(words).size === words.length,
  "Choose distinct, unplayed words for both batches.");
const origin = `http://127.0.0.1:${port}`;

// Runs in the page. Both events belong to the same Word Bank row.
function armTimer(row) {
  const audio = row.querySelector("audio");
  row.querySelector("button").addEventListener("click", () => {
    const started = performance.now();
    audio.addEventListener("playing", () => {
      window.playback = { ms: Math.round(performance.now() - started), url: audio.currentSrc };
    }, { once: true });
    audio.addEventListener("error", () => {
      window.playback = { error: `Media error ${audio.error?.code}`, url: audio.currentSrc };
    }, { once: true });
  }, { once: true, capture: true });
}

async function play(browser, word, expectedSource, coldUrl) {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const result = { word, source: null, ms: null };
  try {
    const page = await context.newPage();
    const session = await context.newCDPSession(page);
    await session.send("Network.enable");
    await session.send("Network.setCacheDisabled", { cacheDisabled: true });
    await page.goto(origin + "/bank", { waitUntil: "networkidle" });
    const row = page.getByRole("listitem").filter({ has: page.getByText(word, { exact: true }) });
    await row.evaluate(armTimer);

    const responses = [];
    page.on("response", response => {
      if (new URL(response.url()).pathname === "/api/word-audio") responses.push(response);
    });
    await row.getByRole("button", { name: "Play", exact: true }).click();
    await page.waitForFunction(() => window.playback, null, { timeout: 90000 });
    const playback = await page.evaluate(() => window.playback);
    result.ms = playback.ms ?? null;
    result.url = playback.url;
    assert.equal(responses.length, 1, "Expected one word-audio response for this click.");
    const [response] = responses;
    result.source = await response.headerValue("x-audio-source");
    assert.equal(response.url(), playback.url, "Response must belong to the measured audio.");
    assert.ok(response.ok(), `Audio HTTP ${response.status()}`);
    if (playback.error) throw new Error(playback.error);
    assert.equal(result.source, expectedSource, `Expected ${expectedSource}, got ${result.source}`);
    if (coldUrl) assert.equal(playback.url, coldUrl, "Repeated click used a different word ID.");
  } catch (error) {
    result.error = error.message;
  } finally {
    await context.close();
  }
  console.log(JSON.stringify({ expectedSource, ...result }));
  return result;
}

function median(times) {
  const sorted = [...times].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}

function summarize(label, pairs) {
  const valid = pairs.filter(({ cold, warm }) => !cold.error && !warm.error);
  console.log(`${label}: ${valid.length}/${pairs.length} verified pairs`);
  if (valid.length < pairs.length) process.exitCode = 1;
  if (!valid.length) return;
  const cold = median(valid.map(pair => pair.cold.ms));
  const warm = median(valid.map(pair => pair.warm.ms));
  console.log(`Cold ${cold} ms, warm ${warm} ms, ${cold - warm} ms sooner, ${(100 * (cold - warm) / cold).toFixed(1)}% reduction`);
}

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? "msedge" });
try {
  console.log(`Browser ${browser.version()}, Node ${process.version}, ${process.platform}`);
  const allPairs = [];
  for (const [index, batch] of batches.entries()) {
    const pairs = [];
    for (const word of batch) {
      const cold = await play(browser, word, "gemini");
      const warm = await play(browser, word, "storage", cold.url);
      pairs.push({ cold, warm });
    }
    summarize(`Batch ${index + 1}`, pairs);
    allPairs.push(...pairs);
  }
  summarize("Pooled", allPairs);
} finally {
  await browser.close();
}
