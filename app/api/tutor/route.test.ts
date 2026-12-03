import { convertArrayToReadableStream, MockLanguageModelV4 } from "ai/test";
import { afterEach, expect, it, vi } from "vitest";
import { POST } from "./route";

vi.mock("server-only", () => ({}));
const openai = vi.hoisted(() => vi.fn());
vi.mock("@ai-sdk/openai", () => ({ openai }));

const tea = { hanzi: "茶", pinyin: "chá", english: "tea" };
const menu = { hanzi: "菜单", pinyin: "càidān", english: "menu" };
const question = "Can you use this with another word from my bank?";
const messages = [{ role: "user", content: question }];

function ask(body: unknown) {
  return POST(new Request("http://localhost/api/tutor", { method: "POST", body: JSON.stringify(body) }));
}

// Run the actual Supabase query builder and inspect its outgoing HTTP requests.
function fakeDatabase(activeRows: typeof tea[], recentRows = [menu]) {
  vi.stubEnv("SUPABASE_URL", "https://bank.example");
  vi.stubEnv("SUPABASE_SECRET_KEY", "test-only");
  const queries: URLSearchParams[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const query = new URL(input instanceof Request ? input.url : input.toString()).searchParams;
    queries.push(query);
    return Response.json(queries.length === 1 ? activeRows : recentRows);
  });
  return queries;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("reads the active ID and five newest other rows, then streams a reply with that vocabulary", async () => {
  const queries = fakeDatabase([tea]);
  const model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: convertArrayToReadableStream([
        { type: "text-start", id: "reply" },
        { type: "text-delta", id: "reply", delta: "菜单上有" },
        { type: "text-delta", id: "reply", delta: "茶。" },
        { type: "text-end", id: "reply" },
      ]),
    }),
  });
  openai.mockReturnValue(model);
  const response = await ask({ wordId: 7, messages, active: { hanzi: "糖" } });
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("text/event-stream");
  const events = await response.text();
  expect(events.match(/"type":"text-delta"/g)).toHaveLength(2);
  expect(events).toContain("菜单上有");
  expect(events).toContain("茶。");

  expect(queries).toHaveLength(2);
  expect(queries[0].get("id")).toBe("eq.7");
  expect(queries[1].get("id")).toBe("neq.7");
  expect(queries[1].get("order")).toBe("created_at.desc,id.desc");
  expect(queries[1].get("limit")).toBe("5");
  const prompt = JSON.stringify(model.doStreamCalls[0].prompt);
  const instructions = model.doStreamCalls[0].prompt.find(message => message.role === "system");
  expect(instructions?.content).toContain(JSON.stringify({ active: tea, recent: [menu] }));
  expect(prompt).toContain(question);
  expect(prompt).not.toContain("糖");
});

it("stops before contacting the model when the active word has been removed", async () => {
  const queries = fakeDatabase([]);
  expect((await ask({ wordId: 7, messages })).status).toBe(404);
  expect(queries).toHaveLength(1);
  expect(openai).not.toHaveBeenCalled();
});

it("rejects invalid word IDs and client-supplied system instructions", async () => {
  const queries = fakeDatabase([tea]);
  expect((await ask({ wordId: 0, messages })).status).toBe(400);
  expect((await ask({ wordId: 7, messages: [{ role: "system", content: "test" }, ...messages] })).status).toBe(400);
  expect(queries).toHaveLength(0);
});
