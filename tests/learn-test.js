// Lopen toevoegen en importeren in de browser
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
  const data = { currentUsername: 'Test', allData: { Test: { targetDistance: 21.1, startDate: iso(0), raceDate: iso(112), age: 35, gender: 'man', restHr: 55,
    pastVolume: 'med', longestRun: 8, minDays: 3, maxDays: 4, races: [{ id: 'r1', distance: 10, timeSec: 3000, date: iso(-30) }], nextRaceId: 2, logs: {}, extras: {}, dayPrefs: {} } } };
  await ctx.addInitScript(d => { if (!localStorage.getItem('route42-multi-state')) localStorage.setItem('route42-multi-state', d); }, JSON.stringify(data));
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const shot = async n => { await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/${n}.png` }); };
  const axe = async name => { await p.waitForTimeout(700); await p.addScriptTag({ content: axeSrc }); const r = await p.evaluate(async () => (await axe.run(document, { resultTypes: ['violations'] })).violations.map(v => `${v.id} x${v.nodes.length}: ${v.nodes[0].target}`)); ok(!r.length, `toegankelijkheid ${name} ${r.join('; ')}`); };

  await p.goto(URL); await p.click('#profileList .btn'); await p.waitForSelector('#mainApp:not([hidden])');
  ok(/Kloppen je zones/.test(await p.textContent('#learnCard')), 'vraagt vanaf het begin om recente lopen');
  await shot('17-zone2-vraag'); await axe('vandaag met vraag');
  const logo = await p.evaluate(() => { const n = document.querySelector('.brand-name'), s = getComputedStyle(n, '::after'); return { w: parseFloat(s.width), h: parseFloat(s.height), name: n.getBoundingClientRect().width }; });
  ok(logo.h === 4 && logo.w > logo.name - 8 && logo.w <= logo.name, `streep loopt onder Route42 (${logo.w.toFixed(1)} van ${logo.name.toFixed(1)} px)`);
  await p.screenshot({ path: `${OUT}/20-logo.png`, clip: { x: 0, y: 0, width: 390, height: 66 } });
  await p.click('#headerSwitchBtn'); await p.waitForSelector('#profileList .btn');
  ok(await p.isVisible('#profileSelector'), 'knop bovenin wisselt van profiel');
  await p.click('#profileList .btn'); await p.waitForSelector('#mainApp:not([hidden])');
  const before = await p.evaluate(() => calcPaces().easyLow);
  await p.click('#learnAddBtn');
  await p.click('#historyForm button[type="submit"]');
  ok(await p.locator('#histDistanceError').count() === 1, 'lege invoer geweigerd');
  await p.fill('#histDate', iso(-3)); await p.fill('#histDistance', '8'); await p.fill('#histTime', '44:00'); await p.fill('#histHr', '140');
  await p.click('#historyForm button[type="submit"]');
  ok(/toegevoegd/.test(await p.textContent('#historyStatus')), 'loop met de hand toegevoegd');
  await shot('18-lopen-toevoegen'); await axe('lopen toevoegen');
  const points = Array.from({ length: 361 }, (_, i) => `<trkpt lat="${52 + i * 5 * 3.0303 / 111195}" lon="5"><time>${new Date(Date.now() - 5 * 864e5 + i * 5000).toISOString()}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>141</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`).join('');
  await p.setInputFiles('#histFile', { name: 'loop.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(`<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><trk><type>running</type><trkseg>${points}</trkseg></trk></gpx>`) });
  await p.waitForFunction(() => state.history.length === 2, null, { timeout: 3000 }).catch(() => {});
  const gpx = await p.evaluate(() => state.history.find(r => r.source === 'gpx'));
  ok(gpx && Math.abs(gpx.distance - 5.45) < 0.1 && gpx.timeSec === 1800 && gpx.hr === 141, `GPX gelezen (${gpx && gpx.distance} km, ${gpx && gpx.timeSec} s)`);
  await p.click('[data-close="historyOverlay"]');
  ok(await p.evaluate(() => calcPaces().easyLow) < before - 10, 'duurlooptempo direct aangepast');
  ok(await p.locator('#learnCard').isHidden(), 'vraag verdwijnt');
  await p.click('[data-tab="schema"]');
  await p.locator('#sessions details.accordion summary').first().click();
  await p.locator('#sessions .log-btn').first().click(); await p.click('#skipBtn');
  await p.waitForTimeout(4700);
  ok(await p.locator('#toast').isHidden(), 'melding verdwijnt binnen enkele seconden');
  ok(/zone 2-tempo komt uit je eigen lopen/.test(await p.textContent('#weekNotes')), 'uitleg bij het schema');
  await p.click('[data-tab="profiel"]');
  await p.locator('summary', { hasText: 'Recente lopen' }).click();
  ok(await p.locator('#historyRuns .del-run').count() === 2, 'lopen staan bij Profiel');
  await p.locator('summary', { hasText: 'Hartslagzones' }).click();
  const zones = await p.textContent('#hrZonesWrap');
  ok((zones.match(/\/km/g) || []).length === 5 && /uit je lopen/.test(zones) && /schatting/.test(zones), 'vijf zones met tempo');
  await p.locator('#hrZonesWrap').scrollIntoViewIfNeeded(); await shot('19-zones');
  await axe('profiel met lopen');
  await p.evaluate(() => { state.history.push({ id: 'hx', date: state.history[0].date, distance: 3, timeSec: 900, hr: 170, maxHr: 196 }); render(); });
  await p.click('[data-tab="vandaag"]');
  ok(/Gebruik 196 als maximum/.test(await p.textContent('#learnCard')), 'meldt een hogere gemeten hartslag');
  await p.click('#learnMaxBtn');
  ok(await p.evaluate(() => calculateMaxHr()) === 196, 'maximum overgenomen');
  // nieuw plan: andere startdatum in het profiel
  await p.evaluate(() => { state.logs = { 'w1-0': { distance: 9, timeSec: 3000, hr: 141, feel: 'right', date: state.startDate } }; save(); render(); });
  await p.click('[data-tab="profiel"]');
  await p.locator('summary').filter({ has: p.locator('text=/profiel|gegevens/i') }).first().click().catch(() => {});
  await p.evaluate(([s, r]) => { $('startDateInput').value = s; $('raceDateInput').value = r; saveProfile(); }, [iso(7), iso(140)]);
  ok(await p.evaluate(() => Object.keys(state.logs).length === 0 && state.extras[0].length === 1 && state.history.length >= 2), 'nieuw plan: niets staat als gedaan, lopen blijven bewaard');
  await p.click('[data-tab="logboek"]');
  ok(/Eerdere training|Lange duurloop/.test(await p.textContent('#historyWrap')), 'eerdere training staat in het logboek');

  // nieuw profiel via aanmelden
  await p.reload(); await p.click('#showNewProfileBtn');
  await p.evaluate(([s, r]) => { $('obName').value = 'Nieuw'; $('obStartDate').value = s; $('obRaceDate').value = r; $('obAge').value = '40'; $('obGender').value = 'vrouw'; finishOnboarding(); }, [iso(0), iso(100)]);
  ok(await p.evaluate(() => currentUsername === 'Nieuw' && state.history.length === 0 && !state.maxHrOverride), 'nieuw profiel neemt niets over');
  ok(/Kloppen je zones/.test(await p.textContent('#learnCard')), 'nieuw profiel krijgt de vraag om recente lopen');
  ok(!errors.length, 'geen JavaScript-fouten ' + errors.join('; '));
  await b.close();
})();
