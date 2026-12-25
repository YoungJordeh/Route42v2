// Vrije periodes in de browser
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
// Via een lokale webserver: vanaf file:// bewaart Chromium de opslag niet betrouwbaar na herladen
const server = require('http').createServer((req, res) => { res.setHeader('content-type', 'text/html'); res.end(fs.readFileSync(path.join(__dirname, '..', 'index.html'))); });
let URL;
const OUT = path.join(__dirname, 'screenshots');
fs.mkdirSync(OUT, { recursive: true });
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const iso = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

(async () => {
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  URL = `http://127.0.0.1:${server.address().port}/`;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'nl-NL', timezoneId: 'Europe/Amsterdam' });
  // zonder 'breaks', zoals gegevens van vóór deze versie
  const data = { currentUsername: 'Test', allData: { Test: { targetDistance: 21.1, startDate: iso(0), raceDate: iso(112), age: 35, gender: 'man',
    pastVolume: 'med', longestRun: 12, minDays: 3, maxDays: 4, races: [{ id: 'r1', distance: 10, timeSec: 3000, date: iso(-10) }], nextRaceId: 2, logs: {}, extras: {}, dayPrefs: {} } } };
  await ctx.addInitScript(d => { if (!localStorage.getItem('route42-multi-state')) localStorage.setItem('route42-multi-state', d); }, JSON.stringify(data));
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const open = async () => { await p.goto(URL); await p.click('#profileList .btn'); await p.waitForSelector('#mainApp:not([hidden])'); };
  const shot = async n => { await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/${n}.png` }); };
  const axe = async name => { await p.waitForTimeout(700); await p.addScriptTag({ content: axeSrc }); const r = await p.evaluate(async () => (await axe.run(document, { resultTypes: ['violations'] })).violations.map(v => `${v.id} x${v.nodes.length}: ${v.nodes[0].target}`)); ok(!r.length, `toegankelijkheid ${name} ${r.join('; ')}`); };
  const closed = () => p.waitForSelector('#breakOverlay:not([open])', { state: 'attached', timeout: 2000 }).then(() => true, () => false);
  const save = async () => { await p.click('#saveBreakBtn'); return closed(); };

  await open();
  await p.click('[data-tab="schema"]');
  await p.click('#addBreakBtn');
  await p.fill('#breakFrom', iso(10)); await p.fill('#breakTo', iso(5)); await p.click('#saveBreakBtn');
  ok(await p.locator('#breakToError').count() === 1, 'einddatum vóór begin geweigerd');
  await p.fill('#breakTo', iso(120));
  ok(/wedstrijd/.test(await p.textContent('#breakToError')), 'periode over de wedstrijd geweigerd');
  await p.fill('#breakTo', iso(30)); await p.fill('#breakNote', 'Vakantie');
  const preview = await p.textContent('#breakPreview');
  ok(/21 dagen vrij/.test(preview) && /vervallen/.test(preview) && /75%/.test(preview) && /verwachte eindtijd gaat van/.test(preview), 'gevolgen vooraf zichtbaar, ook de eindtijd');
  ok(await p.locator('#tab-schema [data-days]').textContent() === '112' && /20\d\d/.test(await p.locator('#tab-schema [data-racedate]').textContent()), 'schema toont dagen en wedstrijddatum');
  ok(await p.evaluate(() => (state.breaks || []).length) === 0, 'voorbeeld slaat niets op');
  await shot('10-periode'); await axe('periodevenster');
  ok(await save(), 'venster sluit na opslaan');
  ok(await p.evaluate(() => state.breaks.length) === 1 && /Vakantie/.test(await p.textContent('#breaksList')), 'periode staat in de lijst');
  ok(/door je vrije periode/.test(await p.textContent('#topPredictionWrap')), 'eindtijd noemt de vrije periode');
  ok(await p.locator('#timeline .post.away').count() >= 2, 'vrije weken zichtbaar in de route');
  await p.locator('#timeline .post.away').first().click();
  ok(/Vrije periode/.test(await p.textContent('#weekPhase')) && /Geen trainingen/.test(await p.textContent('#sessions')), 'vrije week zonder trainingen');
  await p.locator('details.accordion').filter({ hasText: 'Beschikbaarheid' }).locator('summary').click();
  ok(await p.locator('#dayPrefs .dp-status:disabled').evaluateAll(a => a.length === 7 && a.every(x => x.selectedOptions[0].text === 'Vrij gepland')), 'dagen staan vast als vrij');
  await shot('11-vrije-week'); await axe('vrije week');
  await open(); await p.click('[data-tab="schema"]');
  ok(await p.evaluate(() => state.breaks.length) === 1, 'na herladen bewaard');
  await p.click('#breaksList .edit-break');
  ok(await p.inputValue('#breakNote') === 'Vakantie', 'bewerken toont de periode');
  await p.fill('#breakFrom', iso(0)); await p.fill('#breakTo', iso(8)); await save();
  ok(await p.evaluate(() => state.breaks.length === 1), 'bewerken maakt geen tweede periode');
  await p.click('[data-tab="vandaag"]');
  ok(/Je hebt vrij tot en met/.test(await p.textContent('#todayCard')) && /Volgende training/.test(await p.textContent('#todayCard')), 'vandaag toont vrij en de volgende training');
  await shot('12-vandaag-vrij'); await axe('vandaag tijdens vakantie');
  await p.click('[data-tab="schema"]');
  await p.click('#breaksList .del-break');
  ok(await p.evaluate(() => state.breaks.length) === 0, 'periode verwijderd');
  await p.click('#toastUndo'); ok(await p.evaluate(() => state.breaks.length) === 1, 'ongedaan maken werkt');
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.click('#addBreakBtn'); await shot('13-periode-donker'); await axe('periodevenster donker');
  ok(!errors.length, 'geen JavaScript-fouten ' + errors.join('; '));
  await b.close();
  server.close();
})();
