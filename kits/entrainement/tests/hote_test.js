// Kit Entraînement LNP · test de la page hôte, sans compte : node tests/hote_test.js [dossier des captures]
// Sert ../hote/ en local, remplace supabase-js par une base en mémoire (tests/faux_supabase.js) et la fonction Edge
// `simulateur` par des réponses fixes, puis vérifie : la connexion, les écrans ouverts selon le rôle, chaque écran dans son
// cadre et branché sur le compte (pas en « hors ligne »), un résultat de Découverte enregistré sur le compte, Mes résultats
// et Entraînement de l'équipe lus par crm_training_dashboard, le « Mode d'emploi », aucune erreur dans la console.
// Prérequis : node 18+, Playwright avec Chromium. Les écrans doivent être assemblés (python3 ecrans/assembler.py).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const HOTE = path.join(__dirname, '..', 'hote'), OUT = process.argv[2] || '/tmp';
const FAUX = fs.readFileSync(path.join(__dirname, 'faux_supabase.js'), 'utf8');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  if (p === '/config.js') { r.writeHead(200, { 'content-type': TYPES['.js'] }); return r.end('window.LNP_WEB_CONFIG = { url: "https://projet-test.supabase.co", anonKey: "cle-publique-de-test" };'); }
  const f = path.join(HOTE, p);
  if (!f.startsWith(HOTE) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});

(async () => {
  await new Promise(r => srv.listen(0, r)); const BASE = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch(); const ok = [], bad = [];
  const check = (n, c, i) => (c ? ok : bad).push(n + (c ? '' : ' → ' + JSON.stringify(i)));
  for (const role of ['admin', 'member']) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|favicon/.test(m.text())) errs.push(m.text()); });
    await p.route('**/supabase-js@*/**', r => r.fulfill({ contentType: 'text/javascript', body: FAUX.replace('__ROLE__', role) }));
    await p.route('**/fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
    await p.route('**/functions/v1/simulateur/**', r => {
      const u = new URL(r.request().url()), route = u.pathname.split('/simulateur/')[1];
      const corps = route === 'moi' ? { id: 'u-1', admin: role === 'admin', config: { claude_model: 'claude-sonnet-5-5', voice_mode_enabled: true }, voix: [], voixElevenLabs: false } : {};
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(corps) });
    });
    await p.goto(BASE);
    await p.waitForSelector('#lnp-gate input[type=email]');
    check(`${role} : écran de connexion`, (await p.textContent('#lnp-gate h1')) === 'Connexion', null);
    await p.fill('#lnp-gate input[type=email]', 'test@exemple.fr'); await p.fill('#lnp-gate input[type=password]', 'motdepasse');
    await p.click('#lnp-gate button[type=submit]'); await p.waitForTimeout(800);
    check(`${role} : connecté, la porte se ferme`, !(await p.$('#lnp-gate')), null);
    const nav = await p.$$eval('[data-ecran]', a => a.filter(x => !x.hidden && getComputedStyle(x).display !== 'none').map(x => x.textContent.trim()));
    const attendu = ['Découverte', 'Maîtrise de l\'offre', 'Simulateur', 'Mes résultats'].concat(role === 'admin' ? ['Entraînement de l’équipe'] : []);
    check(`${role} : la barre latérale montre ${attendu.length} écrans`, JSON.stringify(nav) === JSON.stringify(attendu), nav);
    const cadre = async (titre, sel) => { await p.waitForTimeout(1200); for (const f of p.frames()) { try { if (f !== p.mainFrame() && await f.$(sel)) return f; } catch (e) {} } return null; };
    // Découverte : un coup joué jusqu'au bout est enregistré sur le compte
    await p.click('[data-ecran="entrainement"]');
    const d = await cadre('Découverte', '#view-coup');
    check(`${role} : Découverte dans son cadre`, !!d, null);
    check(`${role} : titre de la page « Découverte »`, (await p.textContent('h1.ph')) === 'Découverte', await p.textContent('h1.ph'));
    if (d) {
      const c0 = await d.evaluate(() => LNP_TRAINING.C.cases[0]);
      await d.click(`[data-geste="${c0.att}"]`); await d.click('[data-do="valider"]'); await d.fill('#qC', c0.ok); await d.click('[data-do="comparer"]');
      await d.click('body'); await d.press('body', 'o'); await d.press('body', 'o'); await d.press('body', 'Enter'); await p.waitForTimeout(800);
      const res = await p.evaluate(() => window.__FAUX.lignes('crm_training_results'));
      check(`${role} : le coup joué est enregistré sur le compte (crm_training_results)`, res.length === 1 && res[0].module === 'coup' && res[0].case_id === String(c0.n), res);
      const sync = await d.evaluate(() => (document.querySelector('.top .sync') || {}).textContent || '');
      check(`${role} : Découverte branchée sur le compte (pas « gardés sur cet appareil »)`, !/sur cet appareil/.test(sync), sync);
      await p.screenshot({ path: path.join(OUT, `kit-${role}-decouverte.png`) });
    }
    await p.click('[data-ecran="academie"]');
    check(`${role} : Maîtrise de l'offre dans son cadre`, !!(await cadre('Maîtrise', '#right')), null);
    await p.click('[data-ecran="simulateur"]');
    const s = await cadre('Simulateur', '#who');
    const who = s ? await s.textContent('#who') : '';
    check(`${role} : Simulateur branché (pas « Aperçu hors ligne »)`, !!s && !/hors ligne/i.test(who), who);
    await p.screenshot({ path: path.join(OUT, `kit-${role}-simulateur.png`) });
    await p.click('[data-ecran="resultats"]'); await p.waitForTimeout(1200);
    const rpc = await p.evaluate(() => window.__FAUX.appels.filter(x => x.startsWith('rpc:crm_training_dashboard')).length);
    check(`${role} : Mes résultats lit crm_training_dashboard`, rpc >= 1, rpc);
    await p.screenshot({ path: path.join(OUT, `kit-${role}-resultats.png`) });
    if (role === 'admin') {
      await p.click('[data-ecran="suivi"]'); await p.waitForTimeout(1200);
      check('admin : Entraînement de l’équipe ouvert', (await p.textContent('h1.ph')) === 'Entraînement de l’équipe', null);
    } else {
      await p.goto(BASE + '#suivi'); await p.waitForTimeout(1500);
      check('member : #suivi ramène à un écran permis', (await p.evaluate(() => location.hash)) !== '#suivi', await p.evaluate(() => location.hash));
    }
    await p.click('[data-ouvrir-info]'); await p.waitForTimeout(150);
    check(`${role} : « Mode d’emploi » de l’écran ouvert`, await p.isVisible('[data-info]:not([hidden]) [role=dialog]'), null);
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    check(`${role} : Échap ferme le « Mode d’emploi »`, !(await p.isVisible('[data-info]:not([hidden]) [role=dialog]')), null);
    check(`${role} : aucune erreur dans la console`, errs.length === 0, errs);
    await ctx.close();
  }
  await b.close(); srv.close();
  console.log(ok.map(x => '  ok  ' + x).join('\n')); if (bad.length) console.log(bad.map(x => '  ÉCHEC  ' + x).join('\n'));
  console.log(`${ok.length} réussis, ${bad.length} échecs`); process.exit(bad.length ? 1 : 0);
})();
