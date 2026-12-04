import assert from "node:assert/strict";
import { chromium } from "playwright-core";

// Run against the real local app. The bank may have grown since the two-word demo.
const benchmark = process.argv[2] === "--benchmark";
const port = process.argv[benchmark ? 3 : 2] ?? "3100";
const bankQuestion = "Can you use this with another word from my bank?";
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? "msedge" });

// Runs inside the page. Both timestamps use the browser's monotonic clock.
function armReplyTimer(section) {
  section.querySelector("form").addEventListener("submit", () => {
    const submitted = performance.now();
    function checkFrame() {
      const reply = section.querySelector(".tutor-message + .tutor-message p");
      if (reply?.previousElementSibling.textContent === "Tutor" && reply.innerText.trim()
          && reply.checkVisibility({ visibilityProperty: true, opacityProperty: true })) {
        const bounds = reply.getBoundingClientRect();
        if (bounds.top >= 0 && bounds.top < innerHeight && bounds.width > 0 && bounds.height > 0) {
          window.firstReplyMs = Math.round(performance.now() - submitted);
          return;
        }
      }
      requestAnimationFrame(checkFrame);
    }
    requestAnimationFrame(checkFrame);
  }, { capture: true, once: true });
}

async function runCheck(page) {
  const button = name => page.getByRole("button", { name, exact: true });
  const question = page.getByLabel("Your question");
  const requests = [];
  const origin = `http://127.0.0.1:${port}`;
  page.on("request", request => {
    if (new URL(request.url()).pathname === "/api/tutor") requests.push(request.postDataJSON());
  });

  async function ask(text) {
    await question.fill(text);
    await button("Ask").click();
    await page.getByText(/^(Reply complete\.|The tutor couldn’t finish this reply\.)$/)
      .waitFor({ timeout: 90000 });
    assert.equal(await page.locator(".tutor").getByRole("alert").count(), 0, "The tutor reported a request error.");
    const reply = await page.locator(".tutor-message p").last().textContent();
    assert.ok(reply.trim());
    return reply;
  }

  if (benchmark) {
    // Keep the first line of the reply in view when submitting the form.
    await page.setViewportSize({ width: 1280, height: 1200 });
    const times = [];
    let workload;
    let wordId;
    console.log("Question:", bankQuestion);
    for (let trial = 0; trial <= 10; trial++) {
      const label = trial === 0 ? "Warm-up (excluded)" : `Trial ${trial}`;
      try {
        // The bank lists newest first. Practice starts on the oldest saved card.
        await page.goto(origin + "/bank");
        await page.getByRole("heading", { name: "Saved words" }).waitFor();
        const rows = await page.locator(".word-row").evaluateAll(rows => rows.map(row =>
          Array.from(row.querySelectorAll(":scope > strong, :scope > span:not(.play-word)"), el => el.innerText)));
        const context = { active: rows.at(-1), recent: rows.slice(0, -1).slice(0, 5) };
        workload ??= context;
        assert.deepEqual(context, workload, "The saved tutor vocabulary changed.");
        if (trial === 0) console.log("Vocabulary:", JSON.stringify(context));

        await page.goto(origin + "/practice");
        await button("Hear → meaning").click();
        await button("Reveal").click();
        assert.equal(await page.locator(".practice-word").innerText(), workload.active[0]);
        assert.equal(await page.locator(".tutor-message").count(), 0);
        await page.locator(".tutor").evaluate(armReplyTimer);
        const requestCount = requests.length;
        await ask(bankQuestion);
        assert.equal(requests.length, requestCount + 1);
        wordId ??= requests.at(-1).wordId;
        assert.deepEqual(requests.at(-1), { wordId, messages: [{ role: "user", content: bankQuestion }] });
        await page.waitForFunction(() => Number.isFinite(window.firstReplyMs), null, { timeout: 2000 });
        const ms = await page.evaluate(() => window.firstReplyMs);
        console.log(`${label}: ${ms} ms`);
        if (trial > 0) times.push(ms);
      } catch (error) {
        console.error(`${label} failed: ${error.message}`);
        if (trial === 0) throw error;
      }
    }
    times.sort((a, b) => a - b);
    const middle = Math.floor(times.length / 2);
    const median = times.length % 2 ? times[middle] : (times[middle - 1] + times[middle]) / 2;
    console.log(`${times.length}/10 successes. Median time to first visible reply text:`,
      times.length ? `${median} ms` : "pending");
    if (times.length < 10) process.exitCode = 1;
    return;
  }

  await page.goto(origin + "/bank");
  await page.getByRole("heading", { name: "Saved words" }).waitFor();
  const bank = await page.locator(".word-row strong").allTextContents();
  const otherWords = bank.filter(word => word !== "茶").slice(0, 5);
  for (const direction of ["Hear → meaning", "English → say it"]) {
    await page.goto(origin + "/practice");
    await button(direction).click();
    const reveal = button(direction === "Hear → meaning" ? "Reveal" : "Reveal and play");
    assert.equal(await question.count(), 0);
    await reveal.click();
    await page.getByText("茶", { exact: true }).waitFor();

    // Record the text actually rendered in the card as the first reply grows.
    await page.locator(".tutor").evaluate(section => {
      window.tutorSnapshots = [];
      const observer = new MutationObserver(() => {
        const message = section.querySelectorAll(".tutor-message")[1];
        const text = message?.querySelector("p")?.textContent;
        if (text && text !== window.tutorSnapshots.at(-1)) window.tutorSnapshots.push(text);
      });
      observer.observe(section, { childList: true, characterData: true, subtree: true });
    });

    const answer = await ask(bankQuestion);
    const first = requests.at(-1);
    assert.equal(first.messages.length, 1);
    assert.ok(answer.includes("茶") && otherWords.some(word => answer.includes(word)), answer);
    const rendered = await page.evaluate(() => window.tutorSnapshots);
    const partials = rendered.filter(text => text.length < answer.length && answer.startsWith(text));
    assert.ok(partials.length > 0, "Expected to see part of the answer before the whole reply.");
    console.log(direction, "— first visible text:", partials[0], "— final reply:", answer);
    console.log("Distinct partial replies rendered:", partials.length);

    if (direction === "Hear → meaning") {
      const followUp = "Can you explain the word order in that sentence?";
      await ask(followUp);
      assert.deepEqual(requests.at(-1), {
        wordId: first.wordId,
        messages: [...first.messages, { role: "assistant", content: answer }, { role: "user", content: followUp }],
      });
      console.log("The follow-up carried the first question and its complete answer.");
    }

    await button("Got it").click();
    assert.equal(await question.count(), 0);
    await reveal.click();
    await page.getByText("菜单", { exact: true }).waitFor();
    assert.equal(await page.locator(".tutor-message").count(), 0);
    assert.equal(await question.inputValue(), "");
    console.log("Revealed 菜单 with zero messages and an empty question field.");

    if (direction === "Hear → meaning") {
      await ask("How do I pronounce this word?");
      const menuRequest = requests.at(-1);
      assert.notEqual(menuRequest.wordId, first.wordId);
      assert.equal(menuRequest.messages.length, 1);
      console.log("The first 菜单 request contained only its own question.");
    }
  }
}

try {
  await runCheck(await browser.newPage());
} finally {
  await browser.close();
}
