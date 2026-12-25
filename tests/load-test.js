// Andere sport loggen en aanpassingen in de browser
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const URL = require('url').pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const OUT = path.join(__dirname, 'screenshots');
fs.mkdirSync(OUT, { recursive: true });
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const iso = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'nl-NL', timezoneId: 'Europe/Amsterdam' });
  // een oude sportlog zonder soort en duur, zoals gegevens van vóór deze versie
  const data = { currentUsername: 'Test', allData: { Test: { targetDistance: 21.1, startDate: iso(-21), raceDate: iso(90), age: 35, gender: 'man',
    pastVolume: 'med', longestRun: 12, minDays: 3, maxDays: 4, races: [{ id: 'r1', distance: 10, timeSec: 3000, date: iso(-30) }], nextRaceId: 2, logs: {},
    extras: { 3: [{ id: 1, isSport: true, sportName: 'Tennis', feel: 'right', date: iso(-4), distance: null }] }, dayPrefs: {} } } };
  await ctx.addInitScript(d => { if (!localStorage.getItem('route42-multi-state')) localStorage.setItem('route42-multi-state', d); }, JSON.stringify(data));
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const shot = async n => { await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/${n}.png` }); };
  const axe = async name => { await p.waitForTimeout(700); await p.addScriptTag({ content: axeSrc }); const r = await p.evaluate(async () => (await axe.run(document, { resultTypes: ['violations'] })).violations.map(v => `${v.id} x${v.nodes.length}: ${v.nodes[0].target}`)); ok(!r.length, `toegankelijkheid ${name} ${r.join('; ')}`); };

  await p.goto(URL); await p.click('#profileList .btn'); await p.waitForSelector('#mainApp:not([hidden])');
  await p.click('[data-tab="schema"]');
  await p.click('#addExtraSportBtn');
  ok(await p.isVisible('#logSportMinutes') && !(await p.isVisible('#logTime')), 'sport vraagt duur in minuten');
  ok((await p.textContent('#feelLegend')) === 'Hoe zwaar was het?', 'vraagt hoe zwaar het was');
  await p.fill('#logSportName', 'Wielrennen');
  ok(await p.inputValue('#logSportType') === 'aerobic', 'soort volgt uit de naam');
  await p.fill('#logSportMinutes', ''); await p.click('#saveLogBtn');
  ok(await p.locator('#logSportMinutesError').count() === 1, 'duur verplicht');
  await p.fill('#logSportMinutes', '75');
  await shot('14-sport-loggen'); await axe('sport loggen');
  await p.click('#saveLogBtn');
  const saved = await p.evaluate(() => Object.values(state.extras).flat().find(x => x.sportName === 'Wielrennen'));
  ok(saved && saved.timeSec === 4500 && saved.sportType === 'aerobic', 'soort en duur opgeslagen');
  ok(/mag vervallen/.test(await p.textContent('#weekNotes')), 'aanpassing wordt uitgelegd');
  await p.click('#addExtraSportBtn');
  await p.fill('#logSportName', 'Hyrox'); await p.selectOption('#logSportType', 'strength'); await p.fill('#logSportName', 'Hyrox zwaar');
  ok(await p.inputValue('#logSportType') === 'strength', 'eigen keuze blijft staan');
  await p.click('#saveLogBtn');
  await p.locator('#weekNotes').scrollIntoViewIfNeeded(); await shot('15-aangepast'); await axe('week met aanpassingen');
  await p.locator('summary', { hasText: 'Hoe past je schema' }).click();
  await p.locator('.why').scrollIntoViewIfNeeded(); await shot('16-onderbouwing'); await axe('onderbouwing');
  await p.click('[data-tab="logboek"]');
  ok(/Tennis/.test(await p.textContent('#historyWrap')) && /Gemiddeld/.test(await p.textContent('#historyWrap')), 'oude sportlog blijft leesbaar');
  ok(!errors.length, 'geen JavaScript-fouten ' + errors.join('; '));
  await b.close();
})();
