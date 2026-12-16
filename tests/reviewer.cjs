const { JSDOM } = require("jsdom"),
  fs = require("fs"),
  assert = require("node:assert/strict");
const clips = require("../data/clips.json").clips;
const codes = ["v-it-2", "v-it-5", "v-it-7"];
const tick = () => new Promise((r) => setTimeout(r, 10));
let order;
async function review(files, approved = true) {
  const { window: w } = new JSDOM(fs.readFileSync("clips.html", "utf8"), {
    url: "https://example.org/#E08-c1",
    runScripts: "outside-only",
  });
  const rows = [{ phase: "pilot", locale: "it", clip_id: "E08-c1" }];
  let calls = 0;
  const sb = {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: "abc" } } } }),
      onAuthStateChange() {},
    },
    from: () => sb,
    select: () => sb,
    eq(k, v) {
      this.filter = (r) => r[k] === v;
      return this;
    },
    maybeSingle: async () => ({ data: { approved, locales: ["it"] } }),
    limit: async () => ({ data: rows.filter(sb.filter) }),
    insert: async (r) => {
      rows.push(r);
      return {};
    },
    functions: {
      invoke: async (_, { body }) => {
        calls++;
        return {
          data: body.clip
            ? { url: "https://example.org/x" }
            : { codes, available: { "E08-c1": files } },
        };
      },
    },
  };
  w.fetch = async () => ({ json: () => ({ clips }) });
  w.supabase = { createClient: () => sb };
  w.eval(fs.readFileSync("clips.js", "utf8"));
  await tick();
  const d = w.document, q = (s) => d.querySelector(s);
  assert.equal(d.querySelectorAll("[data-id]").length, 90);
  if (!approved) assert.equal(calls, 0);
  else assert.match(q("#progress").textContent, /^0 of 90/);
  if (approved) {
    const shown = [...d.querySelectorAll("[data-code]")].map(el => el.dataset.code);
    order ??= shown;
    assert.deepEqual(shown, order);
    assert.deepEqual([...d.querySelectorAll("video")].map(v=>v.dataset.v).sort(), [...files].sort());
    assert.equal(d.querySelectorAll(".player.off").length, 4 - files.length);
    assert.equal(calls, 1 + files.length);
    if (files.length < 4) assert(!q(".places"));
  } else assert(!q("video"));
  if (!approved || files.length < 4) assert(!q("#rankform"));
  else {
    const button = q("#rankform button");
    assert(button.disabled);
    for (const v of d.querySelectorAll("video")) {
      Object.defineProperty(v, "readyState", { value: 3 });
      v.dispatchEvent(new w.Event("canplay"));
    }
    assert(!button.disabled);
    const v = q("video");
    Object.defineProperty(v, "error", { value: {}, configurable: true });
    v.dispatchEvent(new w.Event("error"));
    assert(button.disabled);
    q("[data-id]").click();
    await tick();
    for (const video of d.querySelectorAll("video")) {
      Object.defineProperty(video, "readyState", { value: 3 });
      video.dispatchEvent(new w.Event("canplay"));
    }
    for (let i = 0; i < 3; i++) {
      q("[name=p" + i + '][value="' + (i + 1) + '"]').checked = true;
    }
    q("#rankform button").click();
    await tick();
    assert.equal(rows[1].phase, "final");
    assert.match(q("#progress").textContent, /^1 of 90/);
  }
  q("#lang").value = "th";
  let before = calls;
  q("#lang").dispatchEvent(new w.Event("change"));
  await tick();
  assert.equal(calls, before);
  assert(!q("#rankform"));
  w.close();
}
(async () => {
  assert.equal(new Set(clips.map((c) => c.video)).size, 30);
  for (let i = 0; i <= 3; i++) await review(["orig", ...codes.slice(0, i)]);
  await review(codes);
  await review([]);
  await review([codes[2]]);
  await review(["orig",codes[1]]);
  await review([], false);
  console.log("Reviewer scenarios passed");
})();
