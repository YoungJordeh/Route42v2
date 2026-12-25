// Streeftijd in de browser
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
  const data = { currentUsername: 'Test', allData: { Test: { targetDistance: 42.195, startDate: iso(0), raceDate: iso(112), age: 35, gender: 'man',
    pastVolume: 'med', longestRun: 12, minDays: 3, maxDays: 4, races: [{ id: 'r1', distance: 10, timeSec: 3000, date: iso(-10) }], nextRaceId: 2, logs: {}, extras: {}, dayPrefs: {} } } };
  await ctx.addInitScript(d => { if (!localStorage.getItem('route42-multi-state')) localStorage.setItem('route42-multi-state', d); }, JSON.stringify(data));
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const open = async () => { await p.goto(URL); await p.click('#profileList .btn'); await p.waitForSelector('#mainApp:not([hidden])'); };
  const shot = async n => { await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/${n}.png` }); };
  const axe = async name => { await p.waitForTimeout(700); await p.addScriptTag({ content: axeSrc }); const r = await p.evaluate(async () => (await axe.run(document, { resultTypes: ['violations'] })).violations.map(v => `${v.id} x${v.nodes.length}: ${v.nodes[0].target}`)); ok(!r.length, `toegankelijkheid ${name} ${r.join('; ')}`); };
  const sheet = async () => { await p.click('#goalCard button'); await p.waitForSelector('#goalOverlay[open]'); };
  const closed = () => p.waitForSelector('#goalOverlay:not([open])', { state: 'attached', timeout: 2000 }).then(() => true, () => false);
  const sideways = () => p.evaluate(() => { const d = document.querySelector('#goalOverlay'); return d.scrollWidth > d.clientWidth + 1; });

  await open();
  await sheet();
  ok(await p.isDisabled('#goalChooseBtn'), 'zonder tijd niets te kiezen');
  await p.fill('#goalTime', '3:45');
  ok(/Bedoel je 3:45:00/.test(await p.textContent('#goalResult')), 'tikfout wordt uitgelegd');
  await p.fill('#goalTime', '3:30:00');
  ok(await p.locator('#goalResult .compare').count() === 1, 'vergelijking van beide schema\'s');
  ok(await p.locator('#goalRealisticBtn').count() === 1, 'te scherp doel: realistischer voorstel');
  ok(!await sideways(), 'venster scrolt niet zijwaarts');
  await shot('6-streeftijd'); await axe('streeftijdvenster');
  await p.locator('#goalOverlay').evaluate(d => d.scrollTop = d.scrollHeight);
  await shot('7-streeftijd-onder');
  await p.click('#goalRealisticBtn');
  ok(await p.inputValue('#goalTime') !== '3:30:00' && !await p.isDisabled('#goalChooseBtn'), 'voorstel ingevuld');
  await p.fill('#goalTime', '3:50:00');
  await p.click('#goalChooseBtn'); ok(await closed(), 'venster sluit na kiezen');
  ok(await p.evaluate(() => state.goal.mode === 'goal' && state.goal.timeSec === 13800), 'keuze opgeslagen');
  ok(/gericht vanaf week/.test(await p.textContent('#goalCard')), 'kaart toont dat het schema is aangepast');
  await p.locator('#goalCard').scrollIntoViewIfNeeded(); await shot('8-streeftijd-kaart'); await axe('vandaag met streeftijd');
  await p.click('[data-tab="schema"]');
  ok(/gericht op je streeftijd/.test(await p.textContent('#weekPhase')), 'week is gemarkeerd');
  await p.click('[data-tab="vandaag"]');
  await open();
  ok(await p.evaluate(() => state.goal.mode) === 'goal', 'na herladen bewaard');
  await sheet(); ok(await p.inputValue('#goalTime') === '3:50:00', 'tijd staat klaar bij wijzigen');
  await p.click('#goalKeepBtn'); await closed();
  ok(/voorgestelde schema/.test(await p.textContent('#goalCard')) && await p.evaluate(() => state.goal.mode) === 'plan', 'toch het voorgestelde schema');
  await p.click('#toastUndo'); ok(await p.evaluate(() => state.goal.mode) === 'goal', 'ongedaan maken werkt');
  await sheet(); await p.click('#goalRemoveBtn'); await closed();
  ok(await p.evaluate(() => state.goal) === null, 'streeftijd verwijderd');
  await p.emulateMedia({ colorScheme: 'dark' });
  await sheet(); await p.fill('#goalTime', '3:50:00'); await shot('9-streeftijd-donker'); await axe('streeftijdvenster donker');
  ok(!errors.length, 'geen JavaScript-fouten ' + errors.join('; '));
  await b.close();
  server.close();
})();
