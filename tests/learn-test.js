// Lopen toevoegen en importeren in de browser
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
  const data = { currentUsername: 'Test', allData: { Test: { targetDistance: 21.1, startDate: iso(0), raceDate: iso(112), age: 35, gender: 'man', restHr: 55,
    pastVolume: 'med', longestRun: 8, minDays: 3, maxDays: 4, races: [{ id: 'r1', distance: 10, timeSec: 3000, date: iso(-30) }], nextRaceId: 2, logs: {}, extras: {}, dayPrefs: {} } } };
  await ctx.addInitScript(d => { if (!localStorage.getItem('route42-multi-state')) localStorage.setItem('route42-multi-state', d); }, JSON.stringify(data));
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const shot = async n => { await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/${n}.png` }); };
  const axe = async name => { await p.waitForTimeout(700); await p.addScriptTag({ content: axeSrc }); const r = await p.evaluate(async () => (await axe.run(document, { resultTypes: ['violations'] })).violations.map(v => `${v.id} x${v.nodes.length}: ${v.nodes[0].target}`)); ok(!r.length, `toegankelijkheid ${name} ${r.join('; ')}`); };

  await p.goto(URL); await p.click('#profileList .btn'); await p.waitForSelector('#mainApp:not([hidden])');
  ok(/Kloppen je zones/.test(await p.textContent('#learnCard')) && /ontbreken nog/.test(await p.textContent('#learnCard')), 'vraagt vanaf het begin om recente lopen');
  await shot('17-zone2-vraag'); await axe('vandaag met vraag');
  const logo = await p.evaluate(() => { const n = document.querySelector('.brand-name'), s = getComputedStyle(n, '::after'); return { w: parseFloat(s.width), h: parseFloat(s.height), name: n.getBoundingClientRect().width }; });
  ok(logo.h === 4 && logo.w > logo.name - 8 && logo.w <= logo.name, `streep loopt onder Route42 (${logo.w.toFixed(1)} van ${logo.name.toFixed(1)} px)`);
  await p.screenshot({ path: `${OUT}/20-logo.png`, clip: { x: 0, y: 0, width: 390, height: 66 } });
  await p.click('#headerSwitchBtn'); await p.waitForSelector('#profileList .btn');
  ok(await p.isVisible('#profileSelector'), 'knop bovenin wisselt van profiel');
  await p.click('#profileList .btn'); await p.waitForSelector('#mainApp:not([hidden])');
  const before = await p.evaluate(() => calcPaces().easyLow);
  await p.click('#learnAddBtn');
  await p.waitForTimeout(700);
  const boxes = () => p.evaluate(() => [...document.querySelectorAll('#historyForm input:not([type=radio]):not([type=file]):not([type=hidden])')].filter(e => e.offsetParent).map(e => `${e.offsetLeft},${e.offsetTop},${e.offsetWidth}`).join(' '));
  const centred = await p.evaluate(() => { const d = $('historyForm').getBoundingClientRect(), h = $('historyTitle').getBoundingClientRect(); return Math.abs((h.left + h.right)/2 - (d.left + d.right)/2); });
  ok(centred < 1.5, `titel staat in het midden (${centred.toFixed(1)} px)`);
  ok(await p.isVisible('#historyForm [data-close][aria-label="Sluiten"] svg'), 'sluiten is een kruisje');
  const stil = await boxes();
  await p.click('#histSubmit');
  ok(/afstand/.test(await p.textContent('#histErrors')), 'lege invoer geweigerd');
  ok(await boxes() === stil, 'velden verschuiven niet bij een foutmelding');
  await shot('21-fout'); await axe('foutmelding');

  // uren, minuten, seconden
  await p.fill('#histDate', iso(-20)); await p.fill('#histDistance', '20'); await p.fill('#histH', '1'); await p.fill('#histM', '52'); await p.fill('#histS', '30'); await p.fill('#histHr', '150');
  await p.click('#histSubmit');
  ok(await p.evaluate(() => state.history[0].timeSec) === 6750, 'loop langer dan een uur ingevoerd');
  ok(await p.locator('#historyAdded .del-run').count() === 1, 'toegevoegde loop staat meteen in het venster');
  // bewerken, met tempo in plaats van tijd
  await p.click('#historyAdded .edit-run');
  ok(await p.inputValue('#histH') === '1' && await p.inputValue('#histM') === '52', 'bewerken vult de velden');
  await p.check('input[name="histMode"][value="pace"]', { force: true });
  await p.fill('#histPaceM', '6'); await p.fill('#histPaceS', '0');
  await p.click('#histSubmit');
  ok(await p.evaluate(() => state.history.length === 1 && state.history[0].timeSec === 7200), 'gemiddeld tempo wordt omgerekend');
  await shot('22-toegevoegd');
  await p.click('#historyAdded .del-run');
  ok(await p.evaluate(() => state.history.length) === 0 && /verwijderd/.test(await p.textContent('#historyStatus')), 'loop verwijderen');
  await p.click('#historyUndo');
  ok(await p.evaluate(() => state.history.length) === 1, 'verwijderen ongedaan maken');
  // een snelle loop geeft bij toevoegen een waarschuwing, bij verwijderen niet
  await p.fill('#histDate', iso(-2)); await p.fill('#histDistance', '10'); await p.fill('#histM', '40');
  await p.click('#histSubmit');
  ok(/grote sprong/.test(await p.textContent('#historyStatus')), 'waarschuwt bij een grote sprong door toevoegen');
  await p.locator('#historyAdded .row-line', { hasText: '10 km' }).locator('.del-run').click();
  const after = await p.textContent('#historyStatus');
  ok(/eindtijd gaat van/.test(after) && !/grote sprong/.test(after), 'geen waarschuwing bij verwijderen');
  await p.click('#historyAdded .del-run');

  await p.fill('#histDate', iso(-3)); await p.fill('#histDistance', '8'); await p.fill('#histM', '44'); await p.fill('#histHr', '140');
  await p.click('#histSubmit');
  ok(/Toegevoegd/.test(await p.textContent('#historyStatus')), 'loop met de hand toegevoegd');
  await shot('18-lopen-toevoegen'); await axe('lopen toevoegen');
  const points = Array.from({ length: 361 }, (_, i) => `<trkpt lat="${52 + i * 5 * 3.0303 / 111195}" lon="5"><time>${new Date(Date.now() - 5 * 864e5 + i * 5000).toISOString()}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>141</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`).join('');
  await p.setInputFiles('#histFile', { name: 'loop.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(`<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><trk><type>running</type><trkseg>${points}</trkseg></trk></gpx>`) });
  await p.waitForFunction(() => state.history.length === 2, null, { timeout: 3000 }).catch(() => {});
  const gpx = await p.evaluate(() => state.history.find(r => r.source === 'gpx'));
  ok(gpx && Math.abs(gpx.distance - 5.45) < 0.1 && gpx.timeSec === 1800 && gpx.hr === 141, `GPX gelezen (${gpx && gpx.distance} km, ${gpx && gpx.timeSec} s)`);
  ok(/Alleen lopen vanaf \d+ \w+\.? tellen mee/.test(await p.textContent('#historyForm')), 'venster noemt tot hoe ver terug lopen meetellen');
  await p.locator('#histFileBtn').scrollIntoViewIfNeeded(); await shot('23-bestanden');
  const gpxFile = (name, day) => ({ name, mimeType: 'application/gpx+xml', buffer: Buffer.from(`<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><type>running</type><trkseg>${Array.from({ length: 121 }, (_, i) => `<trkpt lat="${52 + i * 15 * 3 / 111195}" lon="5"><time>${new Date(Date.now() - day * 864e5 + i * 15000).toISOString()}</time></trkpt>`).join('')}</trkseg></trk></gpx>`) });
  await p.setInputFiles('#histFile', [gpxFile('a.gpx', 30), gpxFile('b.gpx', 40)]);
  await p.waitForFunction(() => state.history.length === 4, null, { timeout: 3000 }).catch(() => {});
  ok(await p.evaluate(() => state.history.length) === 4 && /2 lopen toegevoegd uit 2 bestanden/.test(await p.textContent('#historyStatus')), 'meerdere bestanden tegelijk');
  await p.click('#historyUndo');
  ok(await p.evaluate(() => state.history.length) === 2, 'import ongedaan maken');
  await p.click('[data-close="historyOverlay"]');
  ok(await p.evaluate(() => calcPaces().easyLow) < before - 10, 'duurlooptempo direct aangepast');
  ok(await p.locator('#learnCard').isHidden(), 'vraag verdwijnt');
  await p.click('[data-tab="schema"]');
  await p.locator('#sessions details.accordion summary').first().click();
  await p.locator('#sessions .log-btn').first().click(); await p.click('#skipBtn');
  await p.waitForTimeout(4700);
  ok(await p.locator('#toast').isHidden(), 'melding verdwijnt binnen enkele seconden');
  ok(/zone 2-tempo komt uit je eigen lopen/.test(await p.textContent('#weekNotes')), 'uitleg bij het schema');
  await p.click('[data-tab="logboek"]');
  ok(await p.locator('#historyWrap .edit-run').count() === 2, 'toegevoegde lopen staan in het logboek');
  await p.click('[data-tab="profiel"]');
  await p.locator('summary', { hasText: 'Referentietijden en recente lopen' }).click();
  ok(await p.locator('#historyRuns .del-run').count() === 2 && await p.locator('#historyRuns .edit-run').count() === 2, 'lopen staan bij de referentietijden');
  await p.locator('#historyRuns').scrollIntoViewIfNeeded(); await shot('24-profiel-lopen');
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
  // oude referentietijd
  ok(await p.locator('#oldRefWarning').isHidden(), 'geen waarschuwing bij een recente referentietijd');
  const recentDate = await p.evaluate(() => state.races[0].date);
  await p.evaluate(d => { state.races[0].date = d; save(); render(); }, iso(-900));
  ok(/ouder dan een half jaar/.test(await p.textContent('#oldRefWarning')), 'waarschuwt bij alleen een oude referentietijd');
  await p.click('[data-tab="vandaag"]'); await p.locator('#oldRefWarning').scrollIntoViewIfNeeded(); await shot('25-oude-tijd'); await axe('oude referentietijd');
  await p.evaluate(d => { state.races[0].date = d; save(); render(); }, recentDate);
  ok(await p.locator('#oldRefWarning').isHidden(), 'waarschuwing verdwijnt met een recente tijd');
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
  server.close();
})();
