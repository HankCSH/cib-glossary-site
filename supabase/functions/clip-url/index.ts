// clip-url: gives a signed-in, approved reviewer a private link to one clip, valid for 1 hour.
// Secrets (Supabase > Edge Functions > Secrets): R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
// (the READ-ONLY R2 key). SUPABASE_URL and SUPABASE_ANON_KEY are provided by Supabase automatically.
// Request:  POST {"clip": "E08-c1", "variant": "orig"}   ->  file  <variant>/<clip>_<variant>.mp4
// Response: {"url": "...", "expires_in": 3600}
import { createClient } from "npm:@supabase/supabase-js@2";
import { AwsClient } from "npm:aws4fetch@1.0.20";

const SITE = "https://hankcsh.github.io";
const cors = {
  "Access-Control-Allow-Origin": SITE,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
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
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return json({ error: "Please sign in first." }, 401);
    const { data: ok, error } = await sb.rpc("is_reviewer");
    if (error || !ok) return json({ error: "Your reviewer account is not approved yet." }, 403);

    // 2. which clip? strict patterns, so nothing else in the bucket can be reached
    const { clip, variant = "orig" } = await req.json().catch(() => ({}));
    if (typeof clip !== "string" || !/^[EP][0-9]{2}-c[1-3]$/.test(clip) ||
        typeof variant !== "string" || !/^[a-z0-9-]{1,40}$/.test(variant)) {
      return json({ error: "Unknown clip." }, 400);
    }

    // 3. sign a short-lived link (read-only key; the bucket itself stays private)
    const r2 = new AwsClient({
      accessKeyId: env("R2_ACCESS_KEY_ID"), secretAccessKey: env("R2_SECRET_ACCESS_KEY"),
      service: "s3", region: "auto",
    });
    const url = new URL(`https://${env("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com/${env("R2_BUCKET")}/${variant}/${clip}_${variant}.mp4`);
    url.searchParams.set("X-Amz-Expires", "3600");
    const signed = await r2.sign(new Request(url, { method: "GET" }), { aws: { signQuery: true } });
    return json({ url: signed.url, expires_in: 3600 });
  } catch (e) {
    console.error(e);
    return json({ error: "Server error, please try again." }, 500);
  }
});
