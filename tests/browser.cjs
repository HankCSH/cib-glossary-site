// Run with four local MP4 paths (original, A/B/C fixtures). No remote requests.
const { chromium } = require("playwright-core");
const fs = require("node:fs"), assert = require("node:assert/strict");
(async () => {
  const files = process.argv.slice(2).map((path) => fs.readFileSync(path));
  assert.equal(files.length, 4);
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    const codes = ["orig", "v-it-2", "v-it-5", "v-it-7"];
    await page.route("**/*", async (route) => {
      const req = route.request(), path = new URL(req.url()).pathname.slice(1);
      if (
        ["clips.html", "clips.css", "clips.js", "data/clips.json"].includes(
          path,
        )
      ) {
        return route.fulfill({ path });
      }
      const index = codes.indexOf(path);
      if (index < 0) {
        return route.fulfill({
          body: "",
          contentType: "application/javascript",
        });
      }
      const body = files[index];
      const range = req.headers().range;
      if (!range) return route.fulfill({ body, contentType: "video/mp4" });
      const [start, end] = range.slice(6).split("-");
      const last = Math.min(Number(end || body.length - 1), body.length - 1);
      return route.fulfill({
        body: body.subarray(+start, last + 1),
        contentType: "video/mp4",
        status: 206,
        headers: {
          "Accept-Ranges": "bytes",
          "Content-Range": "bytes " + start + "-" + last + "/" + body.length,
        },
      });
    });
    await page.addInitScript((codes) => {
      const sb = {
        auth: {
          getSession: async () => ({
            data: { session: { user: { id: "test" } } },
          }),
          onAuthStateChange() {},
        },
        from: () => sb,
        select: () => sb,
        eq: () => sb,
        maybeSingle: async () => ({
          data: { approved: true, locales: ["it"] },
        }),
        limit: async () => ({ data: JSON.parse(localStorage.rows || "[]") }),
        insert: async (row) => {
          localStorage.rows = JSON.stringify([row]);
          return {};
        },
        functions: {
          invoke: async (_, { body }) => ({
            data: body.clip
              ? { url: "/" + body.variant }
              : { codes: codes.slice(1), available: { "E08-c1": codes } },
          }),
        },
      };
      window.supabase = { createClient: () => sb };
    }, codes);
    await page.goto("https://test.invalid/clips.html#E08-c1");
    await page.waitForSelector("#rankform button:enabled");
    const videos = page.locator("video");
    assert.equal(await videos.count(), 4);
    for (const video of await videos.all()) {
      await video.evaluate((v) => {
        v.muted = true;
        return v.play();
      });
      await page.waitForFunction(
        (v) => v.currentTime > 0.4 && v.videoWidth > 0 && !v.error,
        await video.elementHandle(),
      );
      await video.evaluate((v) => v.pause());
    }
    for (let i = 0; i < 3; i++) {
      await page.locator(".places").nth(i).locator("label").nth(i).click();
    }
    await page.click("#rankform button");
    await page.waitForFunction(() =>
      document.querySelector("#progress").textContent.startsWith("1 of 90")
    );
    const [row] = await page.evaluate(() => JSON.parse(localStorage.rows));
    assert.equal(row.phase, "final");
    assert.deepEqual(row.shown.map((k) => row.ranks[k]), [1, 2, 3]);
    await page.reload();
    await page.waitForSelector("#rankform button:enabled");
    assert.match(await page.textContent("#progress"), /^1 of 90/);
    assert.deepEqual(
      await page.locator("[data-code]").evaluateAll((nodes) =>
        nodes.map((n) => n.dataset.code)
      ),
      row.shown,
    );
    console.log(
      browser.version(),
      "Four videos played, ranking saved and restored",
    );
  } finally {
    await browser.close();
  }
})();
