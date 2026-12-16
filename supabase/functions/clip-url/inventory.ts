export const groups = new Map(Object.entries({
  "zh-HK": ["v-hk-7", "v-hk-2", "v-hk-5"],
  "zh-CN": ["v-cn-5", "v-cn-7", "v-cn-2"],
  it: ["v-it-2", "v-it-5", "v-it-7"],
  th: ["v-th-7", "v-th-5", "v-th-2"],
}));
export const key = (id: string, code: string) =>
  code + "/" + id + "_" + code + ".mp4";

const cache = new Map<string, Promise<Set<string>>>();
export function list(
  base: string,
  code: string,
  get: (url: URL) => Promise<Response>,
) {
  const prior = cache.get(code);
  if (prior) return prior;
  const job = (async () => {
    const keys = new Set<string>();
    const url = new URL(base);
    url.searchParams.set("list-type", "2");
    url.searchParams.set("prefix", code + "/");
    for (;;) {
      const response = await get(url);
      if (!response.ok) throw Error("inventory");
      const xml = await response.text();
      for (const [item] of xml.matchAll(/<Contents>[\s\S]*?<\/Contents>/g)) {
        const name = item.match(/<Key>([^<]+)<\/Key>/)?.[1];
        if (name && Number(item.match(/<Size>(\d+)/)?.[1]) > 0) keys.add(name);
      }
      if (!xml.includes("<IsTruncated>true")) return keys;
      const token = xml.match(/<NextContinuationToken>([^<]+)/)?.[1];
      if (!token) throw Error("pagination");
      url.searchParams.set(
        "continuation-token",
        token.replaceAll("&amp;", "&"),
      );
    }
  })();
  cache.set(code, job);
  const expire = () => cache.delete(code);
  job.then(() => setTimeout(expire, 3000), expire);
  return job;
}
