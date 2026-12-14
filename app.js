/* CIB glossary review site. Plain JS, no build step. Data: data/index.json + data/tg/<TG>.json (exported from the
   private data repo). Decisions: Supabase table `reviews` (append-only), synced back into the data repo daily. */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const LOCALES = ["zh-HK-written", "zh-HK-spoken", "zh-CN-written", "zh-CN-spoken", "th-written", "th-spoken", "it-written", "it-spoken"];
  const STATUS_LETTER = { draft: "d", approved: "a", edited: "e", rejected: "r", unsure: "u" };
  const DECISION_STATUS = { approve: "approved", edit: "edited", reject: "rejected", unsure: "unsure" };
  const PAGE = 60;

  const S = {
    index: [], meta: null, tgCache: {}, tg: "", lang: localStorage.getItem("cib.lang") || "zh-HK",
    q: "", scope: "core", status: "", limit: PAGE, current: null,
    sb: null, user: null, reviewer: null, mine: {}, // mine[conceptId|locale] = latest decision of the signed-in reviewer
  };
  try { S.lang = localStorage.getItem("cib.lang") || S.lang; } catch (e) {}

  const toast = (msg, ms = 2600) => { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), ms); };

  // ---------- data ----------
  async function loadIndex() {
    const r = await fetch("data/index.json", { cache: "no-cache" });
    const d = await r.json();
    S.meta = d.meta; S.index = d.concepts;
    $("#meta").textContent = `${d.meta.concepts.toLocaleString()} concepts · data exported ${d.meta.exported.slice(0, 10)}`;
  }
  async function loadTg(tg) {
    if (!S.tgCache[tg]) {
      const r = await fetch(`data/tg/${tg}.json`, { cache: "no-cache" });
      const rows = await r.json();
      S.tgCache[tg] = Object.fromEntries(rows.map((c) => [c.id, c]));
    }
    return S.tgCache[tg];
  }
  const tgName = (id) => (S.meta.topic_groups.find((t) => t.id === id) || {}).name || id;
  const langIdx = () => LOCALES.indexOf(S.lang + "-written");

  // review state of a concept in the chosen language: my own decisions override the exported status
  function letters(c) {
    const i = langIdx(); let w = c.ts[i], s = c.ts[i + 1];
    const mw = S.mine[c.id + "|" + S.lang + "-written"], ms = S.mine[c.id + "|" + S.lang + "-spoken"];
    if (mw) w = STATUS_LETTER[DECISION_STATUS[mw]]; if (ms) s = STATUS_LETTER[DECISION_STATUS[ms]];
    return [w, s];
  }

  // ---------- filters & list ----------
  function inScope(c) {
    if (S.scope === "core") return c.set === "core";
    if (S.scope === "top30") return c.set === "core" || c.set === "top30";
    if (S.scope === "A") return c.tier === "A";
    return true;
  }
  function filtered() {
    const q = S.q.trim().toLowerCase();
    return S.index.filter((c) => {
      if (S.tg && c.tg !== S.tg) return false;
      if (!inScope(c)) return false;
      if (q && !(c.head.toLowerCase().includes(q) || c.id.toLowerCase() === q)) return false;
      if (S.status) {
        const [w, s] = letters(c); const done = w !== "d" && s !== "d";
        if (S.status === "todo" && done) return false;
        if (S.status === "done" && !done) return false;
      }
      return true;
    }).sort((a, b) => b.df - a.df || a.head.localeCompare(b.head));
  }
  function renderTopics() {
    const base = S.index.filter(inScope);
    const n = {}; base.forEach((c) => (n[c.tg] = (n[c.tg] || 0) + 1));
    const li = (id, name, count) => `<li data-tg="${esc(id)}" class="${S.tg === id ? "on" : ""}"><span>${esc(name)}</span><span class="n">${count}</span></li>`;
    $("#topics").innerHTML = li("", "All topics", base.length) +
      S.meta.topic_groups.filter((t) => n[t.id]).map((t) => li(t.id, t.name, n[t.id])).join("");
  }
  function renderList() {
    if (S.status === "low") return applyLowFilter();
    drawList(filtered());
  }
  function drawList(rows) {
    $("#count").textContent = `${rows.length.toLocaleString()} concepts`;
    $("#concepts").innerHTML = rows.slice(0, S.limit).map((c) => {
      const [w, s] = letters(c);
      return `<li data-id="${c.id}" class="${S.current === c.id ? "on" : ""}">
        <div class="h">${esc(c.head)}${c.sense ? ` <span class="s">· ${esc(c.sense)}</span>` : ""}</div>
        <div class="d" title="written · spoken"><span class="dot ${w}"></span><span class="dot ${s}"></span>
        <span class="s" style="font-size:12px">${c.df} talk${c.df === 1 ? "" : "s"}</span></div></li>`;
    }).join("");
    $("#more").hidden = rows.length <= S.limit;
  }
  async function applyLowFilter() {
    // "Low AI confidence" needs translation detail: load the topic files in view, then filter
    if (S.status !== "low") return drawList(filtered());
    const tgs = S.tg ? [S.tg] : S.meta.topic_groups.map((t) => t.id);
    $("#count").textContent = "Loading…";
    await Promise.all(tgs.map(loadTg));
    const low = new Set();
    for (const tg of tgs) for (const c of Object.values(S.tgCache[tg] || {}))
      for (const k of ["written", "spoken"]) if ((c.tr[`${S.lang}-${k}`] || {}).conf === "low") low.add(c.id);
    const st = S.status; S.status = "";
    const rows = filtered().filter((c) => low.has(c.id));
    S.status = st; drawList(rows);
  }

  // ---------- detail ----------
  function highlight(text, forms) {
    let h = esc(text);
    const fs = [...new Set(forms.filter((f) => f && f.length > 1))].sort((a, b) => b.length - a.length).slice(0, 8);
    for (const f of fs) {
      const re = new RegExp(`(${esc(f).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
      h = h.replace(re, "<mark>$1</mark>");
    }
    return h;
  }
  async function openConcept(id, push = true) {
    const row = S.index.find((c) => c.id === id); if (!row) return;
    S.current = id; if (push) history.replaceState(null, "", "#" + id);
    document.querySelectorAll("#concepts li").forEach((li) => li.classList.toggle("on", li.dataset.id === id));
    const c = (await loadTg(row.tg))[id];
    const forms = [c.head, ...c.variants];
    const rels = c.rel.map(([r, cid, term]) => `<a data-go="${esc(cid)}">${esc(term)}</a> <span>(${esc(r.replace(/_/g, " "))})</span>`).join(" · ");
    const cards = ["written", "spoken"].map((k) => transCard(c, `${S.lang}-${k}`)).join("");
    $("#detail").innerHTML = `
      <div class="chead"><h2>${esc(c.head)}${c.sense ? ` <span class="sense">· ${esc(c.sense)}</span>` : ""}</h2>
        <div class="tags"><span class="tag">${esc(c.id)}</span><span class="tag">${esc(tgName(c.tg))}</span>
        ${c.tg2 ? `<span class="tag">${esc(tgName(c.tg2))}</span>` : ""}<span class="tag">Tier ${esc(c.tier)}</span>
        <span class="tag">${c.df} talk${c.df === 1 ? "" : "s"}</span>${c.type ? `<span class="tag">${esc(c.type)}</span>` : ""}</div></div>
      <p class="def">${esc(c.def)}</p>
      ${c.expansion ? `<p class="variants">Stands for: ${esc(c.expansion)}</p>` : ""}
      ${c.variants.length ? `<p class="variants">Also heard as: ${c.variants.map(esc).join(", ")}</p>` : ""}
      ${rels ? `<p class="rels">Related: ${rels}</p>` : ""}
      ${conceptGate(c)}
      <section class="block"><h3>In the talks</h3><ul class="ctx">${c.ctx.map((x) =>
        `<li><span class="src">${esc(x.talk)} · ${esc(x.t)}</span>${highlight(x.text, forms)}</li>`).join("") || "<li>No context lines.</li>"}</ul></section>
      <section class="block"><h3>${esc($("#lang").selectedOptions[0].text)}</h3>${tnote(c)}${cards}</section>`;
    $("#detail").scrollTop = 0;
    loadHistory(c);
  }
  function tnote(c) {
    const n = Object.values(c.tr).map((t) => t.note).find((x) => x);
    return n ? `<p class="note"><b>AI translator note (may refer to any language):</b> ${esc(n)}</p>` : "";
  }
  function transCard(c, loc) {
    const t = c.tr[loc]; if (!t) return "";
    const kind = loc.endsWith("written") ? "Written · subtitles" : "Spoken · narration";
    const cs = t.cs === "yes" ? `<p class="note">Code-switched: the speaker keeps the English form on purpose.</p>` : "";
    const can = canReview(loc);
    return `<div class="card" data-loc="${loc}">
      <h4><span>${kind}</span><span class="conf ${esc(t.conf)}">AI confidence: ${esc(t.conf || "?")}</span></h4>
      <div class="term">${esc(t.term)}</div>
      ${t.term !== t.draft ? `<p class="note">AI draft: ${esc(t.draft)}</p>` : ""}
      ${cs}${t.region && loc.startsWith("zh") ? `<p class="note">Regional note: ${esc(t.region)}</p>` : ""}
      ${can ? `<div class="actions">
          <button class="approve" data-dec="approve">Approve</button>
          <button class="ghost" data-dec="edit-open">Edit</button>
          <button class="reject" data-dec="reject">Reject</button>
          <button class="unsure" data-dec="unsure">Unsure</button></div>
        <div class="edit"><input class="newterm" value="${esc(t.term)}" aria-label="Corrected term">
          ${loc.endsWith("spoken") ? `<label class="note"><input type="checkbox" class="cs" ${t.cs === "yes" ? "checked" : ""}> keep English form (code-switched)</label>` : ""}
          <div><button data-dec="edit">Save edit</button></div></div>
        <textarea class="comment" placeholder="Comment (optional): why, or what to check"></textarea>`
      : `<p class="signin-hint">${S.reviewer ? "You are not set up to review this language." : "Sign in to approve or correct this term."}</p>`}
      <div class="history" hidden></div></div>`;
  }
  function conceptGate(c) {
    if (!canReview(null)) return "";
    return `<div class="card" data-gate="A"><h4><span>Concept (domain expert)</span></h4>
      <div class="actions"><button class="approve" data-adec="accept">Term and definition OK</button>
      <button class="ghost" data-adec="edit-open">Edit definition</button><button class="reject" data-adec="reject">Not a term</button></div>
      <div class="edit"><textarea class="newdef" rows="3">${esc(c.def)}</textarea><div><button data-adec="edit">Save edit</button></div></div>
      <textarea class="comment" placeholder="Comment (optional)"></textarea><div class="history" hidden></div></div>`;
  }

  // ---------- auth & reviews ----------
  const ready = () => !!S.sb;
  function canReview(loc) {
    const r = S.reviewer; if (!r || !r.approved) return false;
    if (r.is_admin) return true;
    if (loc === null) return r.locales.includes("en");
    return r.locales.includes(loc.replace(/-(written|spoken)$/, ""));
  }
  function renderAuth() {
    const el = $("#auth");
    if (!ready()) { el.innerHTML = `<span title="Supabase not configured yet">Read-only preview</span>`; return; }
    if (!S.user) { el.innerHTML = `<button id="signin">Sign in</button>`; return; }
    const r = S.reviewer;
    const state = !r ? `<button id="join" class="ghost">Ask to join</button>` : !r.approved ? `<span>Request sent, waiting for approval</span>` :
      `<span>Reviewing: ${esc(r.locales.join(", ") || "-")}</span>`;
    el.innerHTML = `${state}<span>${esc(S.user.email || "")}</span><button id="signout" class="ghost">Sign out</button>`;
  }
  async function loadReviewer() {
    S.reviewer = null; S.mine = {};
    if (!S.user) return;
    const { data } = await S.sb.from("reviewers").select("*").eq("user_id", S.user.id).maybeSingle();
    S.reviewer = data || null;
    if (S.reviewer && S.reviewer.approved) {
      for (let from = 0; ; from += 1000) { // my own decisions, latest wins
        const { data: rows, error } = await S.sb.from("reviews").select("concept_id,locale,gate,decision,created_at")
          .eq("user_id", S.user.id).order("created_at").range(from, from + 999);
        if (error || !rows || !rows.length) break;
        rows.forEach((x) => { if (x.gate === "B") S.mine[x.concept_id + "|" + x.locale] = x.decision; });
        if (rows.length < 1000) break;
      }
    }
  }
  async function loadHistory(c) {
    if (!ready() || !S.reviewer || !S.reviewer.approved) return;
    const { data } = await S.sb.from("reviews").select("gate,locale,decision,value,comment,created_at,reviewers(name,code)")
      .eq("concept_id", c.id).order("created_at", { ascending: false }).limit(200);
    if (!data || S.current !== c.id) return;
    document.querySelectorAll("#detail .card").forEach((card) => {
      const loc = card.dataset.loc, gateA = card.dataset.gate === "A";
      const rows = data.filter((x) => (gateA ? x.gate === "A" : x.locale === loc));
      const h = $(".history", card); if (!rows.length) return;
      h.hidden = false;
      h.innerHTML = rows.slice(0, 8).map((x) => `<div><span class="who">${esc((x.reviewers || {}).name || "Reviewer")}</span>
        ${esc(x.decision)}${x.value && (x.value.localized_term || x.value.definition_en) ? ` → <b>${esc(x.value.localized_term || x.value.definition_en)}</b>` : ""}
        ${x.comment ? ` · “${esc(x.comment)}”` : ""} <span class="note">${esc(x.created_at.slice(0, 10))}</span></div>`).join("");
    });
  }
  async function submit(card, gate, decision) {
    const c = S.tgCache[S.index.find((x) => x.id === S.current).tg][S.current];
    const comment = ($(".comment", card) || {}).value || "";
    let rec;
    if (gate === "B") {
      const loc = card.dataset.loc, t = c.tr[loc], value = {};
      if (decision === "edit") {
        const nt = $(".newterm", card).value.trim(); if (!nt) return toast("Type the corrected term first.");
        value.localized_term = nt; const cs = $(".cs", card); if (cs) value.is_code_switched = cs.checked ? "yes" : "no";
        if (nt === t.term && (!cs || value.is_code_switched === t.cs)) return toast("No change: use Approve instead.");
      }
      rec = { gate, concept_id: c.id, locale: loc, decision, value, seen: { localized_term: t.term }, comment };
    } else {
      const value = {};
      if (decision === "edit") { const d = $(".newdef", card).value.trim(); if (!d || d === c.def) return toast("No change to the definition."); value.definition_en = d; }
      rec = { gate, concept_id: c.id, decision, value, seen: { head_term: c.head, definition_en: c.def }, comment };
    }
    card.querySelectorAll("button").forEach((b) => (b.disabled = true));
    const { error } = await S.sb.from("reviews").insert(rec);
    card.querySelectorAll("button").forEach((b) => (b.disabled = false));
    if (error) return toast("Not saved: " + error.message, 5000);
    if (gate === "B") S.mine[c.id + "|" + rec.locale] = decision;
    toast("Saved"); $(".comment", card).value = ""; const ed = $(".edit", card); if (ed) ed.classList.remove("open");
    renderList(); loadHistory(c);
  }

  // ---------- wiring ----------
  function bind() {
    $("#lang").value = S.lang;
    $("#lang").onchange = (e) => { S.lang = e.target.value; try { localStorage.setItem("cib.lang", S.lang); } catch (x) {} renderList(); if (S.current) openConcept(S.current, false); };
    $("#q").oninput = (e) => { S.q = e.target.value; S.limit = PAGE; renderList(); };
    $("#scope").onchange = (e) => { S.scope = e.target.value; S.limit = PAGE; renderTopics(); renderList(); };
    $("#status").onchange = (e) => { S.status = e.target.value; S.limit = PAGE; renderList(); };
    $("#topics").onclick = (e) => { const li = e.target.closest("li"); if (!li) return; S.tg = li.dataset.tg; S.limit = PAGE; renderTopics(); renderList(); };
    $("#concepts").onclick = (e) => { const li = e.target.closest("li"); if (li) openConcept(li.dataset.id); };
    $("#more").onclick = () => { S.limit += PAGE; renderList(); };
    $("#detail").onclick = (e) => {
      const go = e.target.closest("[data-go]"); if (go) return openConcept(go.dataset.go);
      const b = e.target.closest("button"); if (!b) return;
      const card = b.closest(".card");
      if (b.dataset.dec === "edit-open" || b.dataset.adec === "edit-open") return $(".edit", card).classList.toggle("open");
      if (b.dataset.dec) return submit(card, "B", b.dataset.dec);
      if (b.dataset.adec) return submit(card, "A", b.dataset.adec);
    };
    $("#auth").onclick = async (e) => {
      if (e.target.id === "signin") $("#loginDlg").showModal();
      if (e.target.id === "signout") { await S.sb.auth.signOut(); }
      if (e.target.id === "join") $("#joinDlg").showModal();
    };
    $("#loginForm").onsubmit = async (e) => {
      if (e.submitter && e.submitter.value === "cancel") return;
      e.preventDefault();
      const email = new FormData(e.target).get("email");
      const { error } = await S.sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
      $("#loginDlg").close();
      toast(error ? "Could not send: " + error.message : "Check your email for the sign-in link.", 6000);
    };
    $("#ghWrap").hidden = !(window.CIB_CONFIG || {}).githubLogin;
    $("#ghLogin").onclick = () => S.sb.auth.signInWithOAuth({ provider: "github", options: { redirectTo: location.origin + location.pathname } });
    $("#joinForm").onsubmit = async (e) => {
      if (e.submitter && e.submitter.value === "cancel") return;
      e.preventDefault();
      const f = new FormData(e.target);
      const { error } = await S.sb.from("reviewers").insert({ name: f.get("name"), affiliation: f.get("affiliation"), email: S.user.email, asked_locales: f.getAll("loc") });
      $("#joinDlg").close();
      toast(error ? "Could not send: " + error.message : "Request sent. You can review once the project lead approves it.", 6000);
      await loadReviewer(); renderAuth();
    };
  }

  async function main() {
    bind();
    await loadIndex();
    renderTopics(); renderList();
    const cfg = window.CIB_CONFIG || {};
    if (cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase) {
      S.sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
      const { data } = await S.sb.auth.getSession();
      S.user = data.session ? data.session.user : null;
      await loadReviewer();
      S.sb.auth.onAuthStateChange(async (_ev, session) => {
        const u = session ? session.user : null;
        if ((u && u.id) === (S.user && S.user.id)) return;
        S.user = u; await loadReviewer(); renderAuth(); renderList(); if (S.current) openConcept(S.current, false);
      });
    }
    renderAuth(); renderList();
    const h = location.hash.slice(1); if (/^C\d{5}$/.test(h)) openConcept(h, false);
  }
  main().catch((e) => { console.error(e); toast("Could not load the glossary data."); });
})();
