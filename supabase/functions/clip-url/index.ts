// clip-url: gives a signed-in, approved reviewer a private link to one clip, valid for 1 hour.
// Secrets (Supabase > Edge Functions > Secrets): R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
// (the READ-ONLY R2 key). SUPABASE_URL and SUPABASE_ANON_KEY are provided by Supabase automatically.
import { ids } from "./ids.ts";
import { groups, key, list } from "./inventory.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { AwsClient } from "npm:aws4fetch@1.0.20";

const SITE = "https://hankcsh.github.io";
const cors = {
  "Access-Control-Allow-Origin": SITE,
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new Error(`missing secret ${k}`);
  return v;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "use POST" }, 405);
  try {
    // 1. who is asking? (the reviewer's own sign-in token, checked by Supabase)
    const sb = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      global: {
        headers: { Authorization: req.headers.get("Authorization") ?? "" },
      },
    });
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return json({ error: "Please sign in first." }, 401);
    const { data: ok, error } = await sb.rpc("is_reviewer");
    if (error || !ok) {
      return json({ error: "Your reviewer account is not approved yet." }, 403);
    }

    const { locale, clip, variant } = await req.json();
    const codes = groups.get(locale);
    if (!codes || !(await sb.rpc("can_review", { loc: locale })).data) {
      return json({ error: "Language unavailable" }, 403);
    }
    const allowed = ["orig", ...codes];
    const base = `https://${env("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com/${
      env("R2_BUCKET")
    }`;
    const r2 = new AwsClient({
      accessKeyId: env("R2_ACCESS_KEY_ID"),
      secretAccessKey: env("R2_SECRET_ACCESS_KEY"),
      service: "s3",
      region: "auto",
    });

    if (clip === undefined && variant === undefined) {
      const sets = await Promise.all(
        allowed.map((code) => list(base, code, (u) => r2.fetch(u.href))),
      );
      return json({
        codes,
        available: Object.fromEntries(
          [...ids].map((id) => [
            id,
            allowed.filter((code, i) => sets[i].has(key(id, code))),
          ]),
        ),
      });
    }
    if (!ids.has(clip) || !allowed.includes(variant)) {
      return json({ error: "Unknown media" }, 400);
    }
    const url = new URL(base + "/" + key(clip, variant));
    url.searchParams.set("X-Amz-Expires", "3600");
    const signed = await r2.sign(new Request(url, { method: "GET" }), {
      aws: { signQuery: true },
    });
    return json({ url: signed.url, expires_in: 3600 });
  } catch {
    console.error("clip request failed");
    return json({ error: "Server error, please try again." }, 500);
  }
});
