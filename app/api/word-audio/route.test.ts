import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "./route";

const { download, upload, synthesize } = vi.hoisted(() => ({
  download: vi.fn(),
  upload: vi.fn(),
  synthesize: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("../../../lib/words/store", () => ({
  readPronunciation: async () => ({ hanzi: "茶", pinyin: "chá" }),
}));
vi.mock("../../../lib/supabase", () => ({
  database: () => ({ storage: { from: () => ({ download, upload }) } }),
}));
vi.mock("ai", () => ({ generateSpeech: synthesize }));

beforeEach(() => {
  vi.resetAllMocks();
  const files = new Map<string, Blob>();
  download.mockImplementation(async (path: string) => {
    const audio = files.get(path);
    if (audio) return { data: audio, error: null };
    return { data: null, error: { code: "NoSuchKey" } };
  });
  upload.mockImplementation(async (path: string, audio: Blob) => {
    files.set(path, audio);
    return { error: null };
  });
  synthesize.mockResolvedValue({ audio: { uint8Array: new Uint8Array([1, 2, 3]) } });
});

function playTea() {
  return GET(new Request("http://localhost/api/word-audio?id=1"));
}

it("serves two separate playback requests with one synthesis call", async () => {
  const first = await playTea();
  const second = await playTea();
  expect([first.status, second.status]).toEqual([200, 200]);
  expect(first.headers.get("X-Audio-Source")).toBe("gemini");
  expect(second.headers.get("X-Audio-Source")).toBe("storage");
  expect(await second.arrayBuffer()).toEqual(await first.arrayBuffer());
  expect(download).toHaveBeenCalledTimes(2);
  expect(synthesize).toHaveBeenCalledTimes(1);
  expect(upload).toHaveBeenCalledTimes(1);
});

it("shares synthesis for overlapping plays on this server", async () => {
  const results = await Promise.all([playTea(), playTea()]);
  expect(results.map(response => response.status)).toEqual([200, 200]);
  expect(synthesize).toHaveBeenCalledTimes(1);
});

it("lets the learner retry a storage failure without spending a synthesis call", async () => {
  download.mockResolvedValueOnce({ data: null, error: { code: "AccessDenied" } });
  expect((await playTea()).status).toBe(502);
  expect(synthesize).not.toHaveBeenCalled();
  expect((await playTea()).status).toBe(200);
});
