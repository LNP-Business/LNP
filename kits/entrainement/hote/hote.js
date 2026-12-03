/* Kit Entraînement LNP · la page hôte des cinq écrans d'entraînement (Découverte, Maîtrise de l'offre, Simulateur, Mes
   résultats, Entraînement de l'équipe).

   Elle fait pour ces écrans ce que font, dans LNP, web/public/lnp-web.js (connexion, rôle, écrans ouverts, interface
   window.claude.use(...)) et app/lnp.html (barre latérale, cadres des écrans, « Mode d'emploi », voile des fenêtres) :
   - la connexion Supabase (e-mail et mot de passe ; lien d'invitation ou de réinitialisation : choix du mot de passe) ;
   - le rôle de la personne (table members : admin, member, viewer) et les écrans qu'elle peut ouvrir (app_metadata.screens,
     mêmes règles que web/api/_screens.js ; « Entraînement de l'équipe » est réservé aux administrateurs) ;
   - window.claude = { web: true, use("user" | "crm" | "simulateur") } : les mêmes objets que lnp-web.js, recopiés à
     l'identique, que chaque écran lit depuis son cadre par window.parent.claude ;
   - chaque écran dans son propre cadre (iframe srcdoc, comme LNP), créé à la première ouverture puis gardé : une séance en
     cours survit au changement d'écran ;
   - le message { lnp: "scrim", on } d'un écran qui ouvre une fenêtre assombrit la barre latérale, comme dans LNP.
   Réglages : config.js (adresse du projet Supabase et clé publique). Aucune autre dépendance que supabase-js. */
(function () {
  "use strict";
  var cfg = window.LNP_WEB_CONFIG || {};
  var ECRANS = null, STY = null;
  var hash = location.hash || "";
  var linkType = /type=(invite|recovery)/.exec(hash);
  linkType = linkType ? linkType[1] : null;
  var linkError = /error_description=([^&]+)/.exec(hash);

  document.documentElement.classList.add("lnp-locked");
  var sb = null, ctx = null, settle;
  var ready = new Promise(function (r) { settle = r; });
  window.claude = { web: true, use: function (name) { return ready.then(function () { return name === "user" ? USER : name === "crm" ? CRM : name === "simulateur" ? SIM : null; }); } };

  // ---- l'interface des écrans : recopiée de web/public/lnp-web.js (mêmes noms, même comportement) ----
  var CRM = {
    from: function (table) { if (!/^crm_[a-z_]+$/.test(table)) throw new Error("Not a CRM table"); return sb.from(table); },
    rpc: async function (fn, args) {
      if (!/^crm_[a-z_]+$/.test(fn)) throw new Error("Not a CRM function");
      var r = await sb.rpc(fn, args || {});
      if (r.error) { var e = new Error(r.error.message); e.code = r.error.code; throw e; }
      return r.data;
    },
    me: async function () { var r = await sb.from("crm_members").select("*").eq("id", ctx.user.id).maybeSingle(); return r.data || null; },
    subscribe: function (tables, fn) {
      var ch = sb.channel("crm-" + Math.random().toString(36).slice(2));
      tables.forEach(function (t) { ch.on("postgres_changes", { event: "*", schema: "public", table: t }, function (p) { fn(t, p); }); });
      ch.subscribe();
      return function () { sb.removeChannel(ch); };
    }
  };
  var SIM = {
    url: (cfg.url || "").replace(/\/$/, "") + "/functions/v1/simulateur",
    token: async function () { var s = await sb.auth.getSession(); return s.data && s.data.session ? s.data.session.access_token : ""; },
    fetch: async function (path, init) {
      init = init || {};
      var t = await SIM.token();
      var h = Object.assign({ apikey: cfg.anonKey || "", Authorization: "Bearer " + t }, init.body && typeof init.body === "string" ? { "Content-Type": "application/json" } : {}, init.headers || {});
      return fetch(SIM.url + "/" + String(path || "").replace(/^\//, ""), Object.assign({}, init, { headers: h }));
    }
  };
  var USER = {
    id: async function () { return ctx.user.id; },
    me: async function () { return { id: ctx.user.id, name: ctx.user.email, email: ctx.user.email }; },
    isOwner: function () { return ctx.role === "admin"; },
    canEdit: function () { return ctx.role === "admin"; },
    can: async function (what) { return what === "data.write" ? ctx.role === "admin" || ctx.role === "member" : null; },
    profiles: async function (ids) { var o = {}; ids.forEach(function (id) { o[id] = { id: id, name: id === ctx.user.id ? ctx.user.email : "" }; }); return o; }
  };

  // ---- les écrans qu'une personne peut ouvrir : règles de web/api/_screens.js et web/api/me.js, pour l'Entraînement ----
  var MARK = "v2026-11-06", SIM_MARK = "v2026-11-11";
  function accessOf(user, role) {
    var a = user && user.app_metadata && user.app_metadata.screens, l;
    if (!Array.isArray(a)) l = ["entrainement", "academie", "simulateur"];   // tout le monde ouvre tout (Romain, 2026-10-25)
    else {
      l = a.map(String);
      if (l.indexOf(MARK) < 0) {
        if (l.indexOf("crm") >= 0) l.push("salesday");
        if (l.indexOf("crm") >= 0 || l.indexOf("salesday") >= 0) l.push("entrainement");
        if (l.indexOf("entrainement") >= 0) l.push("academie");
      }
      if (l.indexOf(SIM_MARK) < 0 && (l.indexOf("entrainement") >= 0 || l.indexOf("academie") >= 0)) l.push("simulateur");
    }
    l = l.filter(function (x) { return ["entrainement", "academie", "simulateur"].indexOf(x) >= 0; });
    if (l.length) l.push("resultats");                 // « Mes résultats » s'ouvre avec n'importe quel entraînement
    if (role === "admin") l.push("suivi");            // « Entraînement de l'équipe » : administrateurs seulement
    return l.filter(function (x, i) { return l.indexOf(x) === i; });
  }

  // ---- connexion (mêmes écrans et mêmes textes que lnp-web.js) ----
  var CSS = ''
    + '#lnp-gate{position:fixed;inset:0;z-index:2147483000;background:#F7F8FB;display:flex;align-items:center;justify-content:center;padding:24px;font-family:"Poppins",system-ui,sans-serif;color:#1E2A5E}'
    + '#lnp-gate .card{width:min(420px,100%);background:#fff;border:1px solid #E3ECFB;border-radius:14px;padding:32px;display:flex;flex-direction:column;gap:16px;box-sizing:border-box}'
    + '#lnp-gate .logo{font-family:Poppins,Arial,sans-serif;font-size:32px;font-weight:600}#lnp-gate .logo span{color:#5B8DF7}'
    + '#lnp-gate h1{margin:0;font-family:Poppins,Arial,sans-serif;font-weight:500;font-size:22px}'
    + '#lnp-gate p{margin:0;font-size:15px;line-height:1.55;color:#5A6478}'
    + '#lnp-gate label{display:flex;flex-direction:column;gap:6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#5A6478;font-weight:600}'
    + '#lnp-gate input{font:inherit;font-size:15px;letter-spacing:0;text-transform:none;font-weight:400;color:#1E2A5E;padding:11px 12px;border:1px solid #7A849E;border-radius:10px;background:#fff;outline:none}'
    + '#lnp-gate input:focus{border-color:#1E2A5E}'
    + '#lnp-gate .btn{border:0;background:#1E2A5E;color:#FFFFFF;font:inherit;font-size:15px;font-weight:600;border-radius:10px;padding:12px 16px;cursor:pointer}'
    + '#lnp-gate .btn[disabled]{opacity:.6;cursor:default}'
    + '#lnp-gate .err{font-size:13px;color:#9B1C12;background:#FDECEA;border-radius:8px;padding:8px 10px}'
    + '#lnp-gate .ok{font-size:13px;color:#1E5E38;background:#E6F2EA;border-radius:8px;padding:8px 10px}';

  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") e.textContent = attrs[k];
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  var gate = null;
  function showGate(view, msg) {
    if (!gate) { gate = h("div", { id: "lnp-gate", role: "dialog", "aria-modal": "true", "aria-label": "Connexion à LNP" }); document.body.appendChild(gate); }
    gate.textContent = "";
    var card = h("div", { "class": "card" }, [h("div", { "class": "logo" }, ["LNP ", h("span", { text: "Entraînement" })])]);
    var note = msg ? h("div", { "class": msg.ok ? "ok" : "err", role: msg.ok ? "status" : "alert", text: msg.text }) : null;
    document.title = view === "signin" || !view ? "LNP · Connexion" : "LNP · Entraînement";
    if (view === "config") {
      card.appendChild(h("h1", { text: "Pas encore configuré" }));
      card.appendChild(h("p", { text: "La connexion à la base de données manque. Renseignez l’adresse du projet Supabase et sa clé publique dans config.js, puis rechargez la page." }));
    } else if (view === "loading") {
      card.appendChild(h("p", { text: "Connexion en cours…" }));
    } else if (view === "denied") {
      card.appendChild(h("h1", { text: "Pas encore d’accès" }));
      card.appendChild(h("p", { text: "Vous êtes connecté avec " + (ctx && ctx.user ? ctx.user.email : "") + ", mais ce compte ne fait pas partie de l’équipe LNP. Demandez à un administrateur de vous inviter." }));
      card.appendChild(h("button", { "class": "btn", type: "button", text: "Se déconnecter", onclick: signOut }));
    } else if (view === "noscreens") {
      card.appendChild(h("h1", { text: "Aucun écran ouvert pour l’instant" }));
      card.appendChild(h("p", { text: "Vous faites partie de l’équipe LNP, mais aucun entraînement ne vous est encore ouvert. Demandez à un administrateur de vous en ouvrir." }));
      card.appendChild(h("button", { "class": "btn", type: "button", text: "Se déconnecter", onclick: signOut }));
    } else if (view === "setpw") {
      var p1 = h("input", { type: "password", autocomplete: "new-password", minlength: "8", required: "" });
      var p2 = h("input", { type: "password", autocomplete: "new-password", minlength: "8", required: "" });
      var go = h("button", { "class": "btn", type: "submit", text: "Enregistrer mon mot de passe" });
      card.appendChild(h("h1", { text: linkType === "recovery" ? "Choisissez un nouveau mot de passe" : "Bienvenue sur LNP" }));
      card.appendChild(h("p", { text: "Choisissez le mot de passe qui vous servira à vous connecter" + (ctx && ctx.user ? " avec " + ctx.user.email : "") + ". 8 caractères au moins." }));
      if (note) card.appendChild(note);
      var f = h("form", { style: "display:flex;flex-direction:column;gap:14px" }, [
        h("label", {}, ["Mot de passe", p1]), h("label", {}, ["Répétez le mot de passe", p2]), go]);
      f.addEventListener("submit", async function (e) {
        e.preventDefault();
        if (p1.value.length < 8) return showGate("setpw", { text: "Utilisez au moins 8 caractères." });
        if (p1.value !== p2.value) return showGate("setpw", { text: "Les deux mots de passe ne sont pas identiques." });
        go.disabled = true;
        var r = await sb.auth.updateUser({ password: p1.value });
        if (r.error) return showGate("setpw", { text: authFr(r.error.message) });
        linkType = null;
        history.replaceState(null, "", location.pathname);
        enter();
      });
      card.appendChild(f);
      setTimeout(function () { p1.focus(); }, 0);
    } else {
      var em = h("input", { type: "email", autocomplete: "username", required: "", placeholder: "vous@exemple.fr" });
      if (msg && msg.email) em.value = msg.email;
      var pw = h("input", { type: "password", autocomplete: "current-password", required: "" });
      var btn = h("button", { "class": "btn", type: "submit", text: "Se connecter" });
      card.appendChild(h("h1", { text: "Connexion" }));
      card.appendChild(h("p", { text: "LNP est réservé à l’équipe LNP. Utilisez l’adresse e-mail avec laquelle vous avez été invité." }));
      if (note) card.appendChild(note);
      var form = h("form", { style: "display:flex;flex-direction:column;gap:14px" }, [
        h("label", {}, ["E-mail", em]), h("label", {}, ["Mot de passe", pw]), btn]);
      form.addEventListener("submit", async function (e) {
        e.preventDefault();
        btn.disabled = true; btn.textContent = "Connexion…";
        var r = await sb.auth.signInWithPassword({ email: em.value.trim(), password: pw.value });
        if (r.error) return showGate("signin", { email: em.value.trim(), text: /invalid/i.test(r.error.message) ? "E-mail ou mot de passe incorrect." : authFr(r.error.message) });
        enter();
      });
      card.appendChild(form);
      card.appendChild(h("p", { style: "font-size:13px", text: "Mot de passe oublié ? Demandez un lien de réinitialisation à un administrateur." }));
      setTimeout(function () { (em.value ? pw : em).focus(); }, 0);
    }
    gate.appendChild(card);
  }
  function authFr(m) {
    m = String(m || "");
    if (/should be different/i.test(m)) return "Le nouveau mot de passe doit être différent de l’ancien.";
    if (/at least \d+ characters|password should be/i.test(m)) return "Ce mot de passe est trop court ou trop simple.";
    if (/weak|pwned|leaked|compromised/i.test(m)) return "Ce mot de passe est trop facile à deviner : choisissez-en un autre.";
    if (/not confirmed/i.test(m)) return "Cette adresse n’est pas encore confirmée : utilisez le lien d’invitation reçu.";
    if (/rate limit|too many|security purposes/i.test(m)) return "Trop de tentatives : patientez un instant, puis réessayez.";
    if (/expired|invalid.*(token|link|otp)|otp.*(expired|invalid)/i.test(m)) return "Ce lien a déjà servi ou a expiré. Demandez-en un nouveau à un administrateur.";
    if (/network|fetch/i.test(m)) return "Connexion au serveur impossible : vérifiez votre réseau, puis réessayez.";
    return "La connexion a échoué. Réessayez, ou demandez de l’aide à un administrateur.";
  }
  function hideGate() { if (gate) { gate.remove(); gate = null; } }
  async function signOut() { try { await sb.auth.signOut(); } catch (e) {} location.replace(location.pathname); }

  async function enter() {
    showGate("loading");
    var s = await sb.auth.getSession();
    var session = s.data && s.data.session;
    if (!session) return showGate("signin");
    if (linkType === "invite" || linkType === "recovery") { ctx = { user: session.user, role: null }; return showGate("setpw"); }
    var row = await sb.from("members").select("role").eq("user_id", session.user.id).maybeSingle();
    var role = row && row.data ? row.data.role : null;
    ctx = { user: session.user, role: role, access: role ? accessOf(session.user, role) : [] };
    if (!ctx.role) return showGate("denied");
    if (!ctx.access.length) return showGate("noscreens");
    if (ctx.role === "admin") document.documentElement.classList.add("lnp-admin");
    hideGate();
    document.documentElement.classList.remove("lnp-locked");
    settle(ctx);
    route();
  }

  // ---- navigation et cadres ----
  var frames = {}, docs = {}, current = null, scrim = null;
  function slot(key) { return document.querySelector('[data-cadre="' + key + '"]'); }
  function doc(key) {
    if (!docs[key]) docs[key] = fetch("ecrans/" + ECRANS[key].fichier, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("ecrans/" + ECRANS[key].fichier + " : " + r.status);
      return r.text();
    });
    return docs[key];
  }
  function size() {
    if (!current) return;
    var s = slot(current); if (!s) return;
    var top = s.getBoundingClientRect().top + window.scrollY;
    s.style.height = Math.max(480, Math.floor(window.innerHeight - top) - 24) + "px";   // comme placeOne(…, true) de LNP
  }
  function show(key) {
    current = key;
    var e = ECRANS[key];
    document.querySelector("[data-titre]").textContent = e.titre;
    document.title = "LNP · " + e.titre;
    Object.keys(ECRANS).forEach(function (k) { var s = slot(k); if (s) s.hidden = k !== key; });
    document.querySelectorAll("[data-ecran]").forEach(function (a) {
      var on = a.getAttribute("data-ecran") === key;
      a.setAttribute("style", on ? STY.on : STY.off);
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
      a.hidden = ctx.access.indexOf(a.getAttribute("data-ecran")) < 0;
    });
    size();
    if (!frames[key]) {
      var f = document.createElement("iframe");
      f.title = e.titre;
      f.style.cssText = "display: block; width: 100%; height: 100%; border: 0; border-radius: 14px; background: #F7F8FB";
      frames[key] = f;
      slot(key).appendChild(f);
      doc(key).then(function (d) { f.setAttribute("srcdoc", d); }).catch(function (err) {
        slot(key).textContent = "Impossible de charger l’écran : " + err.message;
      });
    }
  }
  function route() {
    var key = (location.hash || "").replace(/^#/, "");
    if (!ECRANS[key] || ctx.access.indexOf(key) < 0) key = ctx.access[0];
    if (("#" + key) !== location.hash) history.replaceState(null, "", "#" + key);
    show(key);
  }

  // « Mode d'emploi » de l'écran ouvert (le bouton « i ») ; Échap ou « Compris » le ferment, le focus revient au bouton
  function info(on) {
    document.querySelectorAll("[data-info]").forEach(function (d) { d.hidden = !on || d.getAttribute("data-info") !== current; });
    if (on) { var b = document.querySelector('[data-info="' + current + '"] [data-fermer]'); if (b) b.focus(); }
    else { var o = document.querySelector("[data-ouvrir-info]"); if (o) o.focus(); }
  }

  document.addEventListener("DOMContentLoaded", function () {
    ECRANS = window.LNP_KIT_ECRANS; STY = window.LNP_KIT_STYLES;
    var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    scrim = document.createElement("div");
    scrim.style.cssText = "position: fixed; inset: 0; z-index: 1; background: rgba(30,42,94,.45); display: none";
    document.body.appendChild(scrim);
    document.querySelector("[data-ouvrir-info]").addEventListener("click", function () { info(true); });
    document.querySelectorAll("[data-fermer]").forEach(function (b) { b.addEventListener("click", function () { info(false); }); });
    document.querySelectorAll("[data-info]").forEach(function (d) { d.addEventListener("click", function (e) { if (e.target === d) info(false); }); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && document.querySelector("[data-info]:not([hidden])")) info(false); });
    document.querySelector("[data-deconnexion]").addEventListener("click", signOut);
    var grp = document.querySelector("[data-navgrp]"), items = document.querySelector("[data-navitems]");
    if (grp && items) grp.addEventListener("click", function () {
      var open = grp.getAttribute("aria-expanded") !== "false";
      grp.setAttribute("aria-expanded", open ? "false" : "true"); items.style.display = open ? "none" : "flex";
    });
    window.addEventListener("hashchange", function () { if (ctx) route(); });
    window.addEventListener("resize", size);
    window.addEventListener("message", function (e) {
      var d = e.data || {};
      if (d.lnp === "scrim") scrim.style.display = d.on ? "block" : "none";
    });

    if (!cfg.url || !cfg.anonKey || !window.supabase) return showGate("config");
    sb = window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    if (linkError) return showGate("signin", { text: authFr(decodeURIComponent(linkError[1].replace(/\+/g, " "))) });
    sb.auth.onAuthStateChange(function (ev) { if (ev === "SIGNED_OUT") location.replace(location.pathname); });
    setTimeout(enter, 0);
  });
})();
