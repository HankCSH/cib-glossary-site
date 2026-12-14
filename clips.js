// Clip review page: Part C (rate the translated clip) and Part B (blind voice A/B).
// Sign-in is shared with the glossary page (same site). Videos come through the clip-url function as 1-hour private links.
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const KIND = { "term-dense": "Term-dense passage", random: "Random passage", "qa-late": "Later part / Q&A" };
  const LANG = { "zh-HK": "Cantonese", "zh-CN": "Putonghua", th: "Thai", it: "Italian" };
  const CRIT = [
    ["similarity", "Speaker similarity", "Does it sound like the original speaker?"],
    ["naturalness", "Naturalness", "Does it sound like a real person speaking, not a machine?"],
    ["pronunciation", "Pronunciation", "Are words and technical terms pronounced correctly?"],
    ["timing", "Timing", "Does the speech keep pace with the video and slides?"],
    ["audio", "Audio quality", "Is the sound clean, without noise, clicks or distortion?"],
    ["overall", "Overall", "Would you be happy for colleagues to watch this?"],
  ];
  const S = { clips: [], variants: {}, sb: null, user: null, reviewer: null, mine: {}, lang: "zh-HK", current: null, mode: "score" };

  function toast(msg, ms = 3500) {
    const t = $("#toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms);
  }
  const approved = () => !!(S.reviewer && S.reviewer.approved);
  const myLocales = () => (S.reviewer ? (S.reviewer.is_admin ? Object.keys(LANG) : S.reviewer.locales.filter((l) => LANG[l])) : []);
  const cfg = () => S.variants[S.lang] || { score: null, ab: [] };
  const abFor = (clipId) => (cfg().ab || []).find((p) => (p.clips || []).includes(clipId));
  const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

  // ---------- list ----------
  function renderList() {
    const byTalk = new Map();
    S.clips.forEach((c) => { if (!byTalk.has(c.video)) byTalk.set(c.video, []); byTalk.get(c.video).push(c); });
    let done = 0;
    $("#talks").innerHTML = [...byTalk.values()].map((cs) => `<li><div class="talk">${esc(cs[0].title)}</div><ul>` +
      cs.map((c) => {
        const ok = S.mine[`${c.id}|${S.lang}|score`]; if (ok) done++;
        return `<li data-id="${c.id}" class="${c.id === S.current ? "on" : ""}">${ok ? '<span class="tick" title="Rated">✓</span>' : '<span class="tick"></span>'}
          ${esc(KIND[c.kind])}<span class="when">${c.start} · ${c.dur}s</span></li>`;
      }).join("") + `</ul></li>`).join("");
    $("#progress").textContent = approved() ? `${done} of ${S.clips.length} clips rated in ${LANG[S.lang]}` : `${S.clips.length} clips`;
  }

  // ---------- detail ----------
  async function videoUrl(clip, variant) {
    const { data, error } = await S.sb.functions.invoke("clip-url", { body: { clip, variant } });
    if (error || !data || !data.url) throw new Error((data && data.error) || (error && error.message) || "no link");
    return data.url;
  }
  async function attach(video, clip, variant) {
    const box = video.closest(".player");
    try { video.src = await videoUrl(clip, variant); }
    catch (e) { box.classList.add("off"); $(".msg", box).textContent = "Could not load this video: " + e.message; }
  }

  function scoreRows(prefix = "") {
    return CRIT.map(([k, label, help]) => `<div class="crit"><div><b>${label}</b><span>${help}</span></div><div class="scale">` +
      [1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="${prefix}${k}" value="${n}" required><i>${n}</i></label>`).join("") +
      `</div></div>`).join("");
  }

  function openClip(id) {
    S.current = id; renderList();
    if (location.hash.slice(1) !== id) history.replaceState(null, "", "#" + id);
    const c = S.clips.find((x) => x.id === id), ab = abFor(id), conf = cfg();
    if (S.mode === "ab" && !ab) S.mode = "score";
    const head = `<div class="chead"><div class="kind">${esc(KIND[c.kind])} · starts ${c.start} in the talk · ${c.dur} s</div>
      <h2>${esc(c.title)}</h2>${c.terms.length ? `<div class="terms">${c.terms.map((t) => `<span>${esc(t)}</span>`).join("")}</div>` : ""}
      <div class="tabs"><button class="${S.mode === "score" ? "on" : ""}" data-mode="score">Rate the translation</button>
      ${ab ? `<button class="${S.mode === "ab" ? "on" : ""}" data-mode="ab">Compare two voices</button>` : ""}</div></div>`;
    if (!S.user || !approved()) {
      $("#detail").innerHTML = head + `<div class="gate">${!S.user ? `Please <a href="./">sign in on the glossary page</a> first, then come back here.` :
        "Your reviewer account is waiting for approval. The project lead will let you know when it is ready."}</div>`;
      return bindTabs();
    }
    const original = `<div class="player"><div class="plabel">Original (English)</div><video controls playsinline preload="metadata" data-v="orig"></video><div class="msg"></div></div>`;
    if (S.mode === "score") {
      const variant = conf.score;
      $("#detail").innerHTML = head + `<div class="players">${original}
        <div class="player ${variant ? "" : "off"}"><div class="plabel">Translated (${LANG[S.lang]})</div>
        ${variant ? `<video controls playsinline preload="metadata" data-v="${esc(variant)}" id="tv"></video>` : ""}
        <div class="msg">${variant ? "" : "The translated version of this clip is not ready yet."}</div></div></div>
        <form id="rate" class="rate" ${variant ? "" : "inert"}>
          <h3>Your rating <span class="hint">1 = poor, 5 = excellent</span></h3>${scoreRows()}
          <h3>Problems you noticed <span class="hint">pause the translated video at the problem, then add it</span></h3>
          <div id="issues"></div><button type="button" class="ghost" id="addIssue">+ Add a problem at the current time</button>
          <h3>Comment <span class="hint">optional</span></h3><textarea name="comment" maxlength="2000" rows="3"></textarea>
          <div class="actions"><button type="submit">Save rating</button>${S.mine[`${id}|${S.lang}|score`] ? '<span class="saved">You rated this clip before. Saving again adds a new rating; the latest counts.</span>' : ""}</div>
        </form>`;
      bindScore(c, variant);
    } else {
      const flip = (S.user.id + id).split("").reduce((a, ch) => a + ch.charCodeAt(0), 0) % 2 === 1; // stable random order per reviewer and clip
      const [a, b] = flip ? [ab.pair[1], ab.pair[0]] : ab.pair;
      $("#detail").innerHTML = head + `<div class="players three">${original}
        <div class="player"><div class="plabel">Voice A</div><video controls playsinline preload="metadata" data-v="${esc(a)}"></video><div class="msg"></div></div>
        <div class="player"><div class="plabel">Voice B</div><video controls playsinline preload="metadata" data-v="${esc(b)}"></video><div class="msg"></div></div></div>
        <form id="abform" class="rate">
          <h3>Which voice is better overall?</h3>
          <div class="pick">${["A", "B", "same"].map((p) => `<label><input type="radio" name="preferred" value="${p}" required> ${p === "same" ? "About the same" : "Voice " + p}</label>`).join("")}</div>
          <h3>How close is each voice to the original speaker? <span class="hint">1 = not at all, 5 = very close</span></h3>
          ${["A", "B"].map((p) => `<div class="crit"><div><b>Voice ${p}</b></div><div class="scale">${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="sim${p}" value="${n}" required><i>${n}</i></label>`).join("")}</div></div>`).join("")}
          <h3>Why? <span class="hint">optional</span></h3><textarea name="comment" maxlength="2000" rows="3"></textarea>
          <div class="actions"><button type="submit">Save choice</button></div>
        </form>`;
      $("#abform").onsubmit = async (e) => {
        e.preventDefault(); const f = new FormData(e.target);
        await save({ clip_id: id, locale: S.lang, mode: "ab", variant: `${a}-${b}`, preferred: f.get("preferred"),
          scores: { similarity_A: +f.get("simA"), similarity_B: +f.get("simB") }, comment: f.get("comment") || "" }, "ab");
      };
    }
    document.querySelectorAll("#detail video").forEach((v) => attach(v, id, v.dataset.v));
    bindTabs();
  }

  function bindTabs() {
    document.querySelectorAll(".tabs button").forEach((b) => (b.onclick = () => { S.mode = b.dataset.mode; openClip(S.current); }));
  }

  function bindScore(c, variant) {
    const issues = $("#issues");
    $("#addIssue").onclick = () => {
      const tv = $("#tv"); const t = tv ? tv.currentTime : 0;
      const row = document.createElement("div"); row.className = "issue"; row.dataset.t = t.toFixed(1);
      row.innerHTML = `<span class="at">${fmt(t)}</span><input name="what" placeholder="What is wrong?" maxlength="300" required>
        <input name="fix" placeholder="Suggested fix (optional)" maxlength="300">
        <select name="sev"><option value="minor">Minor</option><option value="major">Major</option><option value="critical">Critical</option></select>
        <button type="button" class="link">Remove</button>`;
      $("button", row).onclick = () => row.remove();
      issues.appendChild(row); $("input", row).focus();
    };
    $("#rate").onsubmit = async (e) => {
      e.preventDefault(); const f = new FormData(e.target);
      const scores = Object.fromEntries(CRIT.map(([k]) => [k, +f.get(k)]));
      const list = [...issues.querySelectorAll(".issue")].map((r) => ({ t: +r.dataset.t, issue: $("[name=what]", r).value.trim(),
        fix: $("[name=fix]", r).value.trim(), severity: $("[name=sev]", r).value }));
      await save({ clip_id: c.id, locale: S.lang, mode: "score", variant, scores, issues: list, comment: f.get("comment") || "" }, "score");
    };
  }

  async function save(row, mode) {
    const { error } = await S.sb.from("clip_ratings").insert(row);
    if (error) return toast("Could not save: " + error.message, 6000);
    S.mine[`${row.clip_id}|${row.locale}|${mode}`] = true; toast("Saved. Thank you!");
    const i = S.clips.findIndex((x) => x.id === row.clip_id);
    if (i >= 0 && i + 1 < S.clips.length) openClip(S.clips[i + 1].id); else renderList();
  }

  // ---------- sign-in state (shared with the glossary page) ----------
  function renderAuth() {
    const el = $("#auth");
    if (!S.user) { el.innerHTML = `<a href="./">Sign in on the glossary page</a>`; return; }
    el.innerHTML = `<span>${esc(S.user.email || "")}</span><button id="signout" class="ghost">Sign out</button>`;
    $("#signout").onclick = () => S.sb.auth.signOut();
  }
  async function loadMe() {
    S.reviewer = null; S.mine = {};
    if (!S.user) return;
    const { data } = await S.sb.from("reviewers").select("*").eq("user_id", S.user.id).maybeSingle();
    S.reviewer = data || null;
    if (approved()) {
      const { data: rows } = await S.sb.from("clip_ratings").select("clip_id,locale,mode").limit(5000);
      (rows || []).forEach((r) => (S.mine[`${r.clip_id}|${r.locale}|${r.mode}`] = true));
      const mine = myLocales();
      if (mine.length && !mine.includes(S.lang)) S.lang = mine[0];
      $("#lang").value = S.lang;
    }
  }

  async function main() {
    const [cj, vj] = await Promise.all([fetch("data/clips.json").then((r) => r.json()), fetch("data/clip_variants.json").then((r) => r.json())]);
    S.clips = cj.clips; S.variants = vj;
    $("#lang").onchange = (e) => { S.lang = e.target.value; renderList(); if (S.current) openClip(S.current); };
    $("#talks").onclick = (e) => { const li = e.target.closest("li[data-id]"); if (li) openClip(li.dataset.id); };
    window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if (h !== S.current && S.clips.some((x) => x.id === h)) openClip(h); });
    const c = window.CIB_CONFIG || {};
    S.sb = window.supabase.createClient(c.supabaseUrl, c.supabaseAnonKey);
    const { data } = await S.sb.auth.getSession();
    S.user = data.session ? data.session.user : null;
    await loadMe();
    S.sb.auth.onAuthStateChange(async (_e, session) => {
      const u = session ? session.user : null; if ((u && u.id) === (S.user && S.user.id)) return;
      S.user = u; await loadMe(); renderAuth(); renderList(); if (S.current) openClip(S.current);
    });
    renderAuth(); renderList();
    const h = location.hash.slice(1); if (S.clips.some((x) => x.id === h)) openClip(h);
  }
  main().catch((e) => { console.error(e); toast("Could not load the clip list."); });
})();
