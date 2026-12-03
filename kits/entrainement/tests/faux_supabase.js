// Kit Entraînement LNP · une fausse supabase-js, en mémoire, pour tests/hote_test.js (jamais servie en vrai).
// window.supabase.createClient(url, clé) → { auth, from, rpc, channel, removeChannel } : ce dont se servent hote.js et les
// écrans. Les écritures sont gardées dans window.__FAUX (lignes(table), appels).
(function () {
  var ROLE = "__ROLE__";
  var U = { id: "u-1", email: "test@exemple.fr", app_metadata: {} };
  var OFFRE = "b1a7c0de-0000-4000-8000-000000000057";
  var T = {
    members: [{ user_id: "u-1", email: U.email, role: ROLE }],
    crm_members: [{ id: "u-1", member_key: "test", full_name: "Compte de test", email: U.email, role: ROLE === "admin" ? "admin" : "sales", active: true, timezone: "Europe/Paris" }],
    crm_training_results: [], crm_academy_progress: [],
    crm_sim_config: [{ id: 1, claude_model: "claude-sonnet-5-5", voice_mode_enabled: true, daily_analysis_limit: 10 }],
    crm_sim_offers: [{ id: OFFRE, name: "Offre de test", description: "Accompagnement", price: 3000, sector: "Formation", data: {}, sources: [], status: "ready", archived: false, created_at: "2026-11-11T00:00:00Z" }],
    crm_sim_personas: [
      { id: "p-1", offer_id: OFFRE, first_name: "Camille", age: 38, city: "Lyon", profession: "Professeure des écoles", situation: "", difficulty: "moyen", consciousness_level: 2, pcm_type: "empathique", voice_id: null, full_persona_data: {}, position: 1, active: true },
      { id: "p-2", offer_id: OFFRE, first_name: "Marc", age: 45, city: "Nantes", profession: "Professeur de mathématiques", situation: "", difficulty: "difficile", consciousness_level: 2, pcm_type: "travaillomane", voice_id: null, full_persona_data: {}, position: 2, active: true }],
    crm_sim_simulations: [], crm_sim_messages: [], crm_sim_analyses: [], crm_sim_feedback: []
  };
  var appels = [], session = null, ecoute = [];
  window.__FAUX = { lignes: function (t) { return JSON.parse(JSON.stringify(T[t] || [])); }, appels: appels };
  var personne = function (id, nom, me) {
    return { id: id, name: nom, role: "sales", active: true, me: me, score: 40, parts: { coup: 50, lettre: 30, academie: 40 },
      academie: { validated: 3, tried: 5 }, period: { n: 12, time_s: 3600, modules: { coup: { n: 10, time_s: 3000, ok: 60 } }, last_at: "2026-12-01T10:00:00Z" },
      total: { n: 20, time_s: 7200, first_at: "2026-11-10T10:00:00Z", last_at: "2026-12-01T10:00:00Z" },
      sales: { calls: 0, r1_held: 0, won: 0, signed: 0, collected: 0, cash: 0 } };
  };
  function Q(table) {
    var f = [], op = "select", payload = null, one = false, lim = null;
    var q = {
      select: function () { return q; }, eq: function (k, v) { f.push(function (r) { return r[k] === v; }); return q; },
      neq: function (k, v) { f.push(function (r) { return r[k] !== v; }); return q; }, in: function (k, v) { f.push(function (r) { return v.indexOf(r[k]) >= 0; }); return q; },
      is: function (k, v) { f.push(function (r) { return (r[k] == null) === (v == null); }); return q; },
      gte: function () { return q; }, lte: function () { return q; }, gt: function () { return q; }, lt: function () { return q; }, or: function () { return q; },
      order: function () { return q; }, range: function () { return q; }, limit: function (n) { lim = n; return q; },
      maybeSingle: function () { one = true; return q; }, single: function () { one = true; return q; },
      insert: function (rows) { op = "insert"; payload = rows; return q; }, upsert: function (rows) { op = "upsert"; payload = rows; return q; },
      update: function (p) { op = "update"; payload = p; return q; }, delete: function () { op = "delete"; return q; },
      then: function (ok, ko) { return Promise.resolve(run()).then(ok, ko); }
    };
    function run() {
      appels.push(op + ":" + table);
      T[table] = T[table] || [];
      if (op === "insert" || op === "upsert") {
        var rows = Array.isArray(payload) ? payload : [payload];
        rows.forEach(function (r) { r = Object.assign({ id: String(T[table].length + 1), user_id: "u-1", created_at: new Date().toISOString() }, r); T[table].push(r); });
        return { data: rows, error: null };
      }
      var rows2 = T[table].filter(function (r) { return f.every(function (g) { return g(r); }); });
      if (op === "update") { rows2.forEach(function (r) { Object.assign(r, payload); }); }
      if (op === "delete") { T[table] = T[table].filter(function (r) { return rows2.indexOf(r) < 0; }); }
      if (lim != null) rows2 = rows2.slice(0, lim);
      return { data: one ? (rows2[0] || null) : JSON.parse(JSON.stringify(rows2)), error: null };
    }
    return q;
  }
  window.supabase = {
    createClient: function () {
      return {
        auth: {
          getSession: async function () { return { data: { session: session } }; },
          signInWithPassword: async function (c) { session = { access_token: "jeton-de-test", user: Object.assign({}, U, { email: c.email }) }; ecoute.forEach(function (fn) { fn("SIGNED_IN", session); }); return { data: { session: session }, error: null }; },
          signOut: async function () { session = null; return { error: null }; },
          updateUser: async function () { return { data: {}, error: null }; },
          onAuthStateChange: function (fn) { ecoute.push(fn); return { data: { subscription: { unsubscribe: function () {} } } }; }
        },
        from: Q,
        rpc: async function (fn, args) {
          appels.push("rpc:" + fn + ":" + JSON.stringify(args || {}));
          if (fn === "crm_training_dashboard") return { data: { generated_at: new Date().toISOString(), days: (args || {}).p_days || 30, admin: ROLE === "admin",
            people: ROLE === "admin" ? [personne("u-1", "Compte de test", true), personne("u-2", "Autre commercial", false)] : [personne("u-1", "Compte de test", true)] }, error: null };
          if (fn === "crm_sim_history") return { data: [], error: null };
          return { data: null, error: null };
        },
        channel: function () { var c = { on: function () { return c; }, subscribe: function () { return c; } }; return c; },
        removeChannel: function () {}
      };
    }
  };
})();
