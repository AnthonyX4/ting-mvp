// Preload on each dedicated next start process. Count actual PostgREST responses.
import { subscribe } from "node:diagnostics_channel";
import { appendFileSync } from "node:fs";

const origin = new URL(process.env.SUPABASE_URL).origin;
subscribe("undici:request:headers", ({ request, response }) => {
  if (request.origin !== origin || request.method !== "GET") return;
  const url = new URL(request.path, origin);
  if (url.pathname === "/rest/v1/words"
      && url.searchParams.get("select") === "id,hanzi,pinyin,english,created_at") {
    appendFileSync(process.env.BANK_READ_LOG, response.statusCode + "\n");
  }
});
