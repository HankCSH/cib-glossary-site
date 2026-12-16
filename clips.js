// Clip review page: reviewers rank 3 translated voice versions of each clip (blind), against the original.
// Sign-in is shared with the glossary page (same site). Videos come through the clip-url function as 1-hour private links.
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const KIND = { "term-dense": "Term-dense passage", random: "Random passage", "qa-late": "Later part / Q&A" };
  const LANG = { "zh-HK": "Cantonese", "zh-CN": "Putonghua", th: "Thai", it: "Italian" };
  const LETTERS = ["A", "B", "C", "D"];
  const PLACES = [[1, "1st"], [2, "2nd"], [3, "3rd"]];
  const S = { clips: [], variants: {}, sb: null, user: null, reviewer: null, done: {}, lang: "zh-HK", current: null };

  function toast(msg, ms = 3500) {
    const t = $("#toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms);
  }
  const approved = () => !!(S.reviewer && S.reviewer.approved);
  const myLocales = () => (S.reviewer ? (S.reviewer.is_admin ? Object.keys(LANG) : (S.reviewer.locales || []).filter((l) => LANG[l])) : []);

  // stable pseudo-random numbers from a string (same reviewer + clip -> same order on every visit)
  function seeded(str) {
    let h = 2166136261;
    for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; };
  }

  // which voice versions this clip shows, in which order (Voice A, B, C)
  function versionsFor(clipId) {
    const cfg = S.variants[S.lang];
    if (!cfg || cfg.codes.length !== 3 || new Set(cfg.codes).size !== 3) return null;
    const vs = cfg.codes.slice();
    const rnd = seeded((S.user ? S.user.id : "anon") + clipId + S.lang);
    for (let i = vs.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [vs[i], vs[j]] = [vs[j], vs[i]]; }
    return vs;
  }

  function complete(id) {
    const cfg = S.variants[S.lang];
    const files = cfg?.available[id];
    return !!files && !!versionsFor(id) && ["orig", ...cfg.codes].every(code => files.includes(code));
  }

  // ---------- list ----------
  function renderList() {
    const byTalk = new Map();
    S.clips.forEach((c) => { if (!byTalk.has(c.video)) byTalk.set(c.video, []); byTalk.get(c.video).push(c); });
    let done = 0, ready = 0;
    $("#talks").innerHTML = [...byTalk.values()].map((cs) => `<li><div class="talk">${esc(cs[0].title)}</div><ul>` +
      cs.map((c) => {
        const ok = S.done[`${c.id}|${S.lang}`], has = complete(c.id);
        if (ok) done++; if (has) ready++;
        return `<li data-id="${c.id}" class="${c.id === S.current ? "on" : ""} ${has ? "" : "notready"}">` +
          `<span class="tick" title="${ok ? "Ranked" : ""}">${ok ? "✓" : ""}</span>${esc(KIND[c.kind])}` +
          `<span class="when">${c.start} · ${c.dur}s ${approved() && !has ? status(c.id) : ""}</span></li>`;
      }).join("") + `</ul></li>`).join("");
    $("#progress").textContent = approved()
      ? `${done} of ${S.clips.length} ranked · ${ready} complete uploads`
      : `${S.clips.length} clips`;
  }

  // ---------- detail ----------
  function status(id) {
    if (!myLocales().includes(S.lang)) return "Language unavailable";
    const files = S.variants[S.lang]?.available[id];
    if (!files) return S.failure || "Checking uploads…";
    return (files.includes("orig") ? "" : "Missing original · ") +
      files.filter(v => v !== "orig").length + "/3 voices";
  }

  async function videoUrl(clip, variant) {
    const { data, error } = await S.sb.functions.invoke("clip-url", { body: { locale: S.lang, clip, variant } });
    if (error || !data || !data.url) throw new Error((data && data.error) || (error && error.message) || "no link");
    return data.url;
  }
  async function attach(video, clip, variant) {
    const box = video.closest(".player");
    video.onerror = () => {
      box.classList.add("off");
      $(".msg", box).textContent = "Playback failed. Refresh to retry.";
    };
    try { video.src = await videoUrl(clip, variant); }
    catch (e) { box.classList.add("off"); $(".msg", box).textContent = "Could not load this video: " + e.message; }
  }

  function openClip(id) {
    S.current = id; renderList();
    if (location.hash.slice(1) !== id) history.replaceState(null, "", "#" + id);
    const c = S.clips.find((x) => x.id === id);
    const head = `<div class="chead"><div class="kind">${esc(KIND[c.kind])} · starts ${c.start} in the talk · ${c.dur} s</div>
      <h2>${esc(c.title)}</h2>${c.terms.length ? `<div class="terms">${c.terms.map((t) => `<span>${esc(t)}</span>`).join("")}</div>` : ""}</div>`;
    if (!S.user || !approved()) {
      $("#detail").innerHTML = head + `<div class="gate">${!S.user ? `Please <a href="./">sign in on the glossary page</a> first, then come back here.` :
        "Your reviewer account is waiting for approval. The project lead will let you know when it is ready."}</div>`;
      return;
    }
    const vs = versionsFor(id);
    const files = S.variants[S.lang]?.available[id];
    if (!vs || !files || !myLocales().includes(S.lang)) {
      $("#detail").innerHTML = head + `<div class="gate">${status(id)}</div>`;
      return;
    }
    const ready = complete(id);
    function player(code, label, places = "") {
      const original = code === "orig";
      const present = files.includes(code);
      const media = present
        ? `<video controls playsinline preload="auto" aria-label="${label}" data-v="${esc(code)}"></video>`
        : "";
      return `<div class="player${original ? " orig" : ""}${present ? "" : " off"}"
        ${original ? "" : `data-code="${esc(code)}"`}>
        <div class="plabel">${label}</div>${media}
        <div class="msg" role="status">${present ? "" : "Awaiting upload"}</div>
        ${ready ? places : ""}</div>`;
    }
    const players = player("orig", "Original (English)") + vs.map((v,k) =>
      player(v, "Voice " + LETTERS[k], `<div class="places" role="radiogroup" aria-label="Place for Voice ${LETTERS[k]}">` +
        PLACES.map(([n, t]) =>
          `<label><input type="radio" name="p${k}" value="${n}" required><i>${t}</i></label>`).join("") +
        "</div>")).join("");
    const grid = `<div class="players rank">${players}</div>`;
    if (!ready) {
      $("#detail").innerHTML = head +
        `<p class="howto">${LANG[S.lang]} · ${status(id)}. Play any available video.
        Ranking opens when all four videos can play. Refresh to check for uploads.</p>` + grid;
      document.querySelectorAll("#detail video").forEach(v => attach(v, id, v.dataset.v));
      return;
    }
    const again = S.done[`${id}|${S.lang}`];
    $("#detail").innerHTML = head + `
      <p class="howto">Watch the original, then the ${vs.length} ${LANG[S.lang]} versions. Rank them from best (1st) to worst.
      If two sound the same to you, give them the same place.</p>
      ${grid}
      <form id="rankform" class="rate">
        <h3>Why is your 1st choice better? <span class="hint">optional, tick any</span></h3>
        <div class="pick"><label><input type="checkbox" name="r" value="similar"> Sounds more like the speaker</label>
          <label><input type="checkbox" name="r" value="clear"> Clearer / pronounced better</label></div>
        <h3>Comment <span class="hint">optional: anything wrong, e.g. a mispronounced term and when</span></h3>
        <textarea name="comment" maxlength="2000" rows="3"></textarea>
        <div class="actions"><button type="submit">Save ranking</button>
          ${again ? '<span class="saved">You ranked this clip before. Saving again adds a new ranking; the latest counts.</span>' : ""}</div>
      </form>`;
    const form = $("#rankform");
    const videos = [...document.querySelectorAll("#detail video")];
    const controls = document.querySelectorAll("#detail input, #detail textarea, #detail button");
    const playable = () => videos.length === 4 && videos.every(v => !v.error && v.readyState >= 3);
    function update() {
      const off = !playable();
      controls.forEach(el => el.disabled = off);
      $("button", form).textContent = off ? "Waiting for playable videos" : "Save ranking";
    }
    update();
    videos.forEach(v => {
      for (const event of ["canplay","error","waiting","emptied","playing"]) v.addEventListener(event, update);
      attach(v, id, v.dataset.v);
    });
    $("#rankform").onsubmit = async (e) => {
      e.preventDefault();
      if (!playable() || form.dataset.busy) return;
      const ranks = {};
      for (let k = 0; k < vs.length; k++) {
        const r = document.querySelector(`input[name=p${k}]:checked`);
        if (!r) return toast(`Please give Voice ${LETTERS[k]} a place.`);
        ranks[vs[k]] = +r.value;
      }
      if (!Object.values(ranks).includes(1)) return toast("Please choose at least one voice as 1st.");
      const f = new FormData(e.target);
      const row = { phase: "final", clip_id: id, locale: S.lang, shown: vs, ranks, reasons: f.getAll("r"), comment: f.get("comment") || "" };
      form.dataset.busy = "1";
      const { error } = await S.sb.from("clip_rankings").insert(row);
      delete form.dataset.busy;
      if (!form.isConnected) return;
      if (error) return toast("Could not save: " + error.message, 6000);
      S.done[`${id}|${S.lang}`] = true; toast("Saved. Thank you!");
      const next = S.clips.slice(S.clips.findIndex((x) => x.id === id) + 1).find((x) => complete(x.id) && !S.done[`${x.id}|${S.lang}`]);
      if (next) openClip(next.id); else renderList();
    };
  }

  // ---------- sign-in state (shared with the glossary page) ----------
  function renderAuth() {
    const el = $("#auth");
    if (!S.user) { el.innerHTML = `<a href="./">Sign in on the glossary page</a>`; return; }
    el.innerHTML = `<span>${esc(S.user.email || "")}</span><button id="signout" class="ghost">Sign out</button>`;
    $("#signout").onclick = () => S.sb.auth.signOut();
  }
  let epoch = 0;
  async function discover() {
    const ticket = ++epoch;
    const locale = S.lang;
    S.failure = "";
    if (!approved() || !myLocales().includes(locale)) return;
    delete S.variants[locale];
    const {data, error} = await S.sb.functions.invoke("clip-url", {body:{locale}});
    if (ticket !== epoch) return;
    if (error || !data?.available) S.failure = "Inventory unavailable";
    else S.variants[locale] = data;
    renderList();
    if (S.current) openClip(S.current);
  }
  async function loadMe() {
    const ticket = ++epoch;
    S.variants = {};
    $("#detail").replaceChildren();
    S.reviewer = null; S.done = {};
    if (!S.user) return;
    const { data } = await S.sb.from("reviewers").select("*").eq("user_id", S.user.id).maybeSingle();
    if (ticket !== epoch) return;
    S.reviewer = data || null;
    if (approved()) {
      const { data: rows } = await S.sb.from("clip_rankings").select("clip_id,locale").eq("phase","final").limit(5000);
      if (ticket !== epoch) return;
      (rows || []).forEach((r) => (S.done[`${r.clip_id}|${r.locale}`] = true));
      const mine = myLocales();
      if (mine.length && !mine.includes(S.lang)) S.lang = mine[0];
      for (const option of $("#lang").options) option.disabled = !mine.includes(option.value);
      $("#lang").value = S.lang;
      discover();
    }
  }

  async function main() {
    S.clips = (await (await fetch("data/clips.json")).json()).clips;
    $("#lang").onchange = (e) => { if (!approved()) return; S.lang = e.target.value; discover(); renderList(); if (S.current) openClip(S.current); };
    $("#talks").onclick = (e) => { const li = e.target.closest("li[data-id]"); if (li) openClip(li.dataset.id); };
    window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if (h !== S.current && S.clips.some((x) => x.id === h)) openClip(h); });
    const c = window.CIB_CONFIG || {};
    S.sb = window.supabase.createClient(c.supabaseUrl, c.supabaseAnonKey);
    const { data } = await S.sb.auth.getSession();
    S.user = data.session ? data.session.user : null;
    await loadMe();
    S.sb.auth.onAuthStateChange(async (_e, session) => {
      const u = session ? session.user : null; if ((u && u.id) === (S.user && S.user.id)) return;
      S.user = u; setTimeout(async () => { await loadMe(); renderAuth(); renderList(); if (S.current) openClip(S.current); }, 0);
    });
    renderAuth(); renderList();
    const h = location.hash.slice(1); if (S.clips.some((x) => x.id === h)) openClip(h);
  }
  main().catch((e) => { console.error(e); toast("Could not load the clip list."); });
})();
