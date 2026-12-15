import { groups, key, list } from "../supabase/functions/clip-url/inventory.ts";
import { ids } from "../supabase/functions/clip-url/ids.ts";
Deno.test("dataset, language isolation and paginated prefix inventory", async () => {
  const clips = JSON.parse(await Deno.readTextFile("data/clips.json")).clips;
  if (ids.size !== 90 || clips.some((c: { id: string }) => !ids.has(c.id))) {
    throw Error("dataset");
  }
  if (groups.size !== 4 || new Set([...groups.values()].flat()).size !== 12) {
    throw Error("codes");
  }
  let calls = 0;
  const get = (url: URL) => {
    calls++;
    if (url.searchParams.get("prefix") !== "orig/") throw Error("prefix");
    const more = url.searchParams.has("continuation-token");
    return Promise.resolve(
      new Response(
        more
          ? "<Contents><Key>orig/E08-c1_orig.mp4</Key><Size>10</Size></Contents>"
          : "<Contents><Key>orig/</Key><Size>0</Size></Contents><IsTruncated>true</IsTruncated><NextContinuationToken>token</NextContinuationToken>",
      ),
    );
  };
  const load = () => list("https://example.org/bucket", "orig", get);
  const [a, b] = await Promise.all([load(), load()]);
  if (a !== b || a.size !== 1 || !a.has(key("E08-c1", "orig")) || calls !== 2) {
    throw Error("inventory");
  }
});
