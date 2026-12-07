/* ============================================================
   DUOX Tools Pro — resolver.js
   Tool 1: URL-DUOX resolver. Normalisasi → rantai hop (via
   redirect-checker + proxy CORS berlapis) → risiko → bersih →
   pratinjau → riwayat. Skor mengikuti tabel heuristik spec 8.4.
   ============================================================ */
"use strict";

(function (D) {
  const $ = D.$, $$ = D.$$;

  /* ---------- skor risiko heuristik (spec 8.4) ---------- */
  const SUSPICIOUS_TLDS = ["zip", "mov", "top", "xyz", "click", "country", "gq", "tk", "ml", "cf"];
  const BRANDS = ["paypal", "google", "apple", "microsoft", "facebook", "instagram",
    "bank", "bca", "mandiri", "bri", "shopee", "tokopedia", "gopay", "dana"];

  function assessRisk(hops, finalUrl) {
    const reasons = [];
    const add = (code, message, weight) => reasons.push({ code, message, weight });
    if (hops.length > 5) add("TOO_MANY_HOPS", "Rantai redirect panjang", 10);

    const domains = new Set();
    for (const h of hops) {
      try {
        const hu = new URL(h.url);
        domains.add(D.registeredDomain(hu.hostname));
        if (h.tls_ok === false) add("TLS_INVALID", "Sertifikat tidak valid pada salah satu hop", 25);
      } catch {}
      if (h.location && /^(data|javascript):/i.test(h.location)) {
        add("DATA_OR_JS_SCHEME", "Redirect mencoba lompat ke skema berbahaya (data:/javascript:)", 50);
      }
    }
    if (domains.size >= 3) add("CROSS_TLD_CHAIN", "Rantai melewati banyak domain berbeda", 10);

    if (finalUrl) {
      if (finalUrl.protocol === "http:") add("NO_TLS_FINAL", "Tujuan akhir tidak memakai HTTPS", 15);
      const hasTrack = [...finalUrl.searchParams.keys()].some((k) => D.TRACKING.includes(k));
      if (hasTrack) add("TRACKING_PARAMS", "Ada parameter pelacakan", 5);
      const h = finalUrl.hostname.toLowerCase();
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(":")) add("IP_LITERAL", "Host berupa alamat IP", 25);
      if (h.split(".").some((l) => l.startsWith("xn--"))) add("PUNYCODE_HOST", "Host memakai karakter internasional (punycode)", 15);
      const tld = h.split(".").pop();
      if (SUSPICIOUS_TLDS.includes(tld)) add("SUSPICIOUS_TLD", "TLD sering disalahgunakan", 10);
      if (h.split(".").length >= 5) add("LONG_SUBDOMAIN", "Subdomain sangat panjang", 15);
      const reg = D.registeredDomain(h);
      const before = h.slice(0, h.length - reg.length);
      const path = finalUrl.pathname.toLowerCase();
      for (const b of BRANDS) {
        if (!reg.includes(b) && (before.includes(b) || path.includes(b))) {
          add("BRAND_MISMATCH", "Nama merek muncul tetapi domain berbeda", 20);
          break;
        }
      }
    }

    const seen = new Set();
    const uniq = reasons.filter((r) => (seen.has(r.code) ? false : seen.add(r.code)));
    let score = Math.min(100, uniq.reduce((a, r) => a + r.weight, 0));
    const level = score <= 29 ? "low" : score <= 59 ? "medium" : "high";
    return { score, level, reasons: uniq };
  }

  /* ---------- ambil rantai hop: redirect-checker lewat proxy CORS ---------- */
  function rcUrl(u) {
    return "https://api.redirect-checker.net/?url=" + encodeURIComponent(u) + "&format=json";
  }

  function hopsFromRC(rc) {
    const data = rc && Array.isArray(rc.data) ? rc.data : [];
    const hops = [];
    for (const e of data) {
      const ri = (e.request && e.request.info) || {};
      const rs = (e.response && e.response.info) || {};
      const rh = (e.response && e.response.headers && e.response.headers.parsed) || {};
      if (!ri.url) continue;
      const code = Number(rs.http_code) || 0;
      const is3xx = code >= 300 && code < 400 && !!rs.redirect_url;
      hops.push({
        index: hops.length,
        url: ri.url,
        status: code,
        kind: is3xx ? "http3xx" : "final",
        elapsed_ms: Math.round((Number(rs.total_time) || 0) * 1000),
        server: rh.server || null,
        tls_ok: rs.scheme === "HTTPS" ? Number(rs.ssl_verify_result) === 0 : null,
        location: rs.redirect_url || null,
      });
    }
    return hops;
  }

  async function chainViaAllOrigins(u) {
    const r = await D.fetchTimeout("https://api.allorigins.win/get?url=" + encodeURIComponent(rcUrl(u)), 14000);
    if (!r.ok) throw new Error("allorigins " + r.status);
    const j = await r.json();
    const rc = typeof j.contents === "string" ? JSON.parse(j.contents) : j.contents;
    const hops = hopsFromRC(rc);
    if (!hops.length) throw new Error("rantai kosong");
    return { hops, via: "allorigins+redirect-checker" };
  }

  async function chainViaCodeTabs(u) {
    const r = await D.fetchTimeout("https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(rcUrl(u)), 14000);
    if (!r.ok) throw new Error("codetabs " + r.status);
    const hops = hopsFromRC(await r.json());
    if (!hops.length) throw new Error("rantai kosong");
    return { hops, via: "codetabs+redirect-checker" };
  }

  async function chainViaDirect(u) {
    const r = await D.fetchTimeout("https://api.allorigins.win/get?url=" + encodeURIComponent(u), 14000);
    if (!r.ok) throw new Error("allorigins " + r.status);
    const j = await r.json();
    const st = j.status || {};
    const finalUrl = st.url || u;
    const same = finalUrl.replace(/\/$/, "") === u.replace(/\/$/, "");
    const hops = [{
      index: 0, url: u,
      status: Number(st.http_code) || 0,
      kind: same ? "final" : "http3xx",
      elapsed_ms: Math.round((Number(st.response_time) || 0) * 1000),
      server: null, tls_ok: null,
      location: same ? null : finalUrl,
    }];
    if (!same) hops.push({ index: 1, url: finalUrl, status: 200, kind: "final", elapsed_ms: 0, server: null, tls_ok: null, location: null });
    return { hops, via: "allorigins (langsung)", contents: typeof j.contents === "string" ? j.contents : "" };
  }

  async function fetchChain(u) {
    const errs = [];
    for (const strat of [chainViaAllOrigins, chainViaCodeTabs, chainViaDirect]) {
      try { return await strat(u); } catch (e) { errs.push(e.message); }
    }
    throw new Error("Semua jalur pemeriksaan gagal (" + errs.join(" • ") + "). Layanan publik sedang sibuk — coba lagi sebentar.");
  }

  /* ---------- pratinjau aman ---------- */
  async function fetchPreview(u, preloadedContents) {
    const parseHtml = (html) => {
      try {
        const doc = new DOMParser().parseFromString(html, "text/html");
        const grab = (sel, attr) => {
          const el = doc.querySelector(sel);
          return el && el.getAttribute(attr) ? el.getAttribute(attr).trim() : null;
        };
        const title = (doc.querySelector("title") && doc.querySelector("title").textContent.trim()) || grab('meta[property="og:title"]', "content");
        return {
          title: title || null,
          description: grab('meta[name="description"]', "content") || grab('meta[property="og:description"]', "content"),
          site_name: grab('meta[property="og:site_name"]', "content"),
          language: doc.documentElement && doc.documentElement.getAttribute("lang"),
        };
      } catch { return null; }
    };
    if (preloadedContents) return parseHtml(preloadedContents);
    try {
      const r = await D.fetchTimeout("https://api.allorigins.win/get?url=" + encodeURIComponent(u), 12000);
      if (!r.ok) return null;
      const j = await r.json();
      return parseHtml(typeof j.contents === "string" ? j.contents : "");
    } catch { return null; }
  }

  D.assessRisk = assessRisk;   /* diuji otomatis */
  D.hopsFromRC = hopsFromRC;   /* diuji otomatis */

  /* ---------- render ---------- */
  const KIND_LABEL = { http3xx: "Redirect HTTP", meta_refresh: "Meta refresh", js_static: "Redirect JS statis", final: "Tujuan" };

  function drawChainSegment(svg, fromY, toY) {
    const x = 15;
    const steps = 6;
    let d = "M " + x + " " + fromY.toFixed(1);
    for (let i = 1; i <= steps; i++) {
      const y = fromY + ((toY - fromY) * i) / steps;
      const jx = x + Math.sin(i * 2.7 + toY) * 3.2;
      const cy = y - (toY - fromY) / (steps * 2);
      d += " Q " + jx.toFixed(1) + " " + cy.toFixed(1) + " " + x + " " + y.toFixed(1);
    }
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "2.5");
    path.setAttribute("stroke-linecap", "round");
    svg.appendChild(path);

    const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    dot.setAttribute("cx", x);
    dot.setAttribute("cy", toY);
    dot.setAttribute("r", 7);
    dot.setAttribute("fill", "#ffe66d");
    dot.setAttribute("stroke", "#1d1b19");
    dot.setAttribute("stroke-width", "2");
    svg.appendChild(dot);

    if (D.REDUCE) return;
    const len = path.getTotalLength();
    path.style.strokeDasharray = len;
    path.style.strokeDashoffset = len;
    path.style.transition = "stroke-dashoffset .6s cubic-bezier(.3,1,.3,1)";
    requestAnimationFrame(() => requestAnimationFrame(() => { path.style.strokeDashoffset = "0"; }));
    dot.style.transformOrigin = x + "px " + toY + "px";
    dot.animate([{ transform: "scale(0)" }, { transform: "scale(1)" }], { duration: 350, easing: "cubic-bezier(.34,1.8,.5,1)" });
  }

  function renderResolve(result) {
    const out = $("#resolveStatus");
    out.innerHTML =
      '<article class="card">' +
      '  <h3>Rantai redirect</h3>' +
      '  <p class="meta">Sumber: ' + D.esc(result.via) + " • total " + result.hops.length + " hop • " + result.total_ms + " ms</p>" +
      '  <div class="chain">' +
      '    <svg class="chain-line" xmlns="http://www.w3.org/2000/svg" style="color:var(--ink)"></svg>' +
      '    <div class="hops"></div>' +
      "  </div>" +
      '  <div class="preview"></div>' +
      '  <div class="summary"></div>' +
      "</article>";

    const chainBox = out.querySelector(".hops");
    const svg = out.querySelector("svg.chain-line");
    let lastY = 10;

    result.hops.forEach((h, i) => {
      const el = document.createElement("div");
      el.className = "hop";
      el.innerHTML =
        "<div>" +
        '  <span class="badge">' + D.esc(KIND_LABEL[h.kind] || h.kind) + "</span>" +
        '  <span class="badge ' + (h.status >= 400 ? "red" : h.status >= 300 ? "" : "green") + '">' + D.esc(String(h.status || "?")) + "</span>" +
        "  <span class=\"meta\">" + D.esc(String(h.elapsed_ms || 0)) + " ms" + (h.server ? " • " + D.esc(h.server) : "") + (h.tls_ok === false ? " • ⚠ TLS" : "") + "</span>" +
        "</div>" +
        '<div class="url">' + D.esc(h.url) + "</div>";
      chainBox.appendChild(el);
      setTimeout(() => {
        const top = el.offsetTop + el.offsetHeight / 2;
        svg.setAttribute("viewBox", "0 0 30 " + (chainBox.scrollHeight + 20));
        svg.setAttribute("height", chainBox.scrollHeight + 20);
        drawChainSegment(svg, i === 0 ? 10 : lastY, top);
        lastY = top;
      }, D.REDUCE ? 0 : i * 160);
    });

    const pv = result.preview;
    const pvBox = out.querySelector(".preview");
    if (pv && (pv.title || pv.description)) {
      pvBox.innerHTML =
        "<h3>Pratinjau aman</h3>" +
        "<p><strong>" + D.esc(pv.title || "(tanpa judul)") + "</strong></p>" +
        (pv.description ? "<p>" + D.esc(pv.description) + "</p>" : "") +
        (pv.site_name ? '<p class="meta">' + D.esc(pv.site_name) + "</p>" : "");
    }

    const box = out.querySelector(".summary");
    const level = result.risk ? result.risk.level : "low";
    const score = result.risk ? result.risk.score : 0;
    const reasons = (result.risk ? result.risk.reasons : [])
      .map((r) => "<li>" + D.esc(r.message) + " <small>(+" + r.weight + ")</small></li>").join("");
    const needHuman = result.outcome === "NEEDS_HUMAN"
      ? '<p class="badge red">Halaman ini butuh interaksi manusia (captcha/gerbang). URL-DUOX berhenti di sini.</p>' : "";

    box.innerHTML =
      needHuman +
      "<h3>Hasil</h3>" +
      "<p>Tujuan akhir:<br><span class=\"url\" style=\"word-break:break-all\">" + D.esc(result.final_url || "—") + "</span></p>" +
      (result.clean_url && result.clean_url !== result.final_url
        ? "<p>Link bersih:<br><span class=\"url\" style=\"word-break:break-all\">" + D.esc(result.clean_url) + "</span></p>" : "") +
      "<p>Skor risiko: <strong>" + score + "/100</strong> (" + level + ")</p>" +
      '<div class="risk-meter ' + level + '"><i></i></div>' +
      (reasons ? "<ul>" + reasons + "</ul>" : "") +
      '<p class="meta">Skor adalah heuristik, bukan vonis keamanan.</p>' +
      '<div class="form-row">' +
      '  <button class="btn small" data-copy>Salin link bersih</button>' +
      '  <button class="btn small ghost" data-qr>QR</button>' +
      '  <a class="btn small ghost" href="' + D.esc(result.final_url || "#") + '" target="_blank" rel="noopener noreferrer nofollow">Buka tujuan ↗</a>' +
      "</div>";

    requestAnimationFrame(() => {
      const bar = box.querySelector(".risk-meter > i");
      if (bar) bar.style.width = score + "%";
    });

    const target = result.clean_url || result.final_url || "";
    box.querySelector("[data-copy]").addEventListener("click", async (ev) => {
      if (await D.copyText(target)) { ev.currentTarget.textContent = "Tersalin!"; D.toast("Link bersih tersalin ✏️"); }
    });
    box.querySelector("[data-qr]").addEventListener("click", () => D.goQR(target));
  }

  function renderResolveError(msg) {
    $("#resolveStatus").innerHTML = '<div class="card"><p class="note err">⚠ ' + D.esc(msg) + "</p></div>";
  }

  function renderHistory() {
    const el = $("#history-section");
    const list = D.loadHistory();
    if (!list.length) { el.innerHTML = ""; return; }
    el.innerHTML =
      '<div class="card">' +
      "  <div class=\"card-head\"><h3>Riwayat pemeriksaan</h3>" +
      '  <button class="btn ghost small" data-clear>Hapus</button></div>' +
      '  <div class="table-wrap"><table>' +
      "    <thead><tr><th>Input</th><th>Tujuan</th><th>Risiko</th></tr></thead>" +
      "    <tbody>" +
      list.map((r) =>
        '  <tr data-url="' + D.esc(r.input) + '" title="Klik untuk cek ulang">' +
        "    <td>" + D.esc(r.input) + "</td>" +
        "    <td>" + D.esc(String(r.clean_url || r.final_url || r.outcome || "—").slice(0, 60)) + "</td>" +
        "    <td>" + (r.risk ? r.risk.score : "-") + "</td>" +
        "    </tr>").join("") +
      "    </tbody>" +
      "  </table></div>" +
      "</div>";
    $$("#history-section tbody tr").forEach((tr) =>
      tr.addEventListener("click", () => {
        $("#resolveInput").value = tr.dataset.url;
        runResolve(tr.dataset.url);
      }));
    $("#history-section [data-clear]").addEventListener("click", () => { D.clearHistory(); renderHistory(); });
  }

  /* ---------- alur utama ---------- */
  let resolveRunning = false;
  async function runResolve(raw) {
    if (resolveRunning) { D.toast("Sabar, masih ngecek yang sebelumnya…"); return; }
    const norm = D.normalizeInput(raw);
    if (norm.err) { renderResolveError(norm.err); return; }
    const u = norm.url;
    resolveRunning = true;
    D.startPencil();
    $("#resolveStatus").innerHTML =
      '<div class="skeleton"><div class="sk line w80"></div><div class="sk line w60"></div><div class="sk box"></div><div class="sk line w60"></div><div class="sk box"></div></div>';
    const t0 = performance.now();
    try {
      const { hops, via, contents } = await fetchChain(u.href);

      let outcome = "RESOLVED";
      const seen = new Set();
      for (const h of hops) {
        if (seen.has(h.url)) { outcome = "LOOP"; break; }
        seen.add(h.url);
        if (h.location && /^(data|javascript):/i.test(h.location)) { outcome = "BLOCKED"; break; }
      }
      if (outcome === "RESOLVED" && hops.length > 15) outcome = "TOO_MANY_HOPS";

      const finalHop = [...hops].reverse().find((h) => h.kind === "final") || hops[hops.length - 1];
      const finalUrlStr = outcome === "RESOLVED" || outcome === "TOO_MANY_HOPS" ? (finalHop ? finalHop.url : null) : null;
      let finalUrlObj = null;
      if (finalUrlStr) { try { finalUrlObj = new URL(finalUrlStr); } catch {} }
      const cleaned = finalUrlObj ? D.cleanUrlOf(finalUrlObj) : null;

      const preview = finalUrlObj ? await fetchPreview(finalUrlObj.href, contents) : null;
      const risk = assessRisk(hops, finalUrlObj);

      const result = {
        input: u.href, final_url: finalUrlStr,
        clean_url: cleaned ? cleaned.clean.href : null,
        outcome, hops, preview, risk,
        total_ms: Math.round(performance.now() - t0), via,
      };
      renderResolve(result);
      D.pushHistory(result);
      renderHistory();
      D.bumpStat("resolve");
      D.renderStats();
      D.pushActivity("🔗", "Cek link", u.href + " → " + (finalUrlStr || outcome), "resolver");
      D.renderActivity();

      if (finalUrlObj && D.isTikTokHost(finalUrlObj.hostname) && /\/(video|photo|v)\//.test(finalUrlObj.pathname)) {
        const hint = document.createElement("p");
        hint.className = "meta";
        hint.innerHTML = 'Ini link video TikTok — mau unduh videonya? <button class="btn small green" id="goTtBtn" type="button">Buka TikTok DL 🎵</button>';
        $("#resolveStatus .summary").appendChild(hint);
        $("#goTtBtn").addEventListener("click", () => {
          $("#ttInput").value = finalUrlObj.href;
          D.go("tiktok");
          runTikTok(finalUrlObj.href);
        });
      }
    } catch (e) {
      renderResolveError(e.message || "Gagal memeriksa link.");
    } finally {
      D.stopPencil();
      resolveRunning = false;
    }
  }

  /* ---------- pasang ---------- */
  D.mountResolver = function () {
    $("#resolveForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const v = $("#resolveInput").value.trim();
      if (v) runResolve(v);
    });
    $$("#view-resolver .chip[data-fill]").forEach((b) =>
      b.addEventListener("click", () => {
        $("#resolveInput").value = b.dataset.fill;
        runResolve(b.dataset.fill);
      }));
    renderHistory();
  };
})(window.DUOX);
