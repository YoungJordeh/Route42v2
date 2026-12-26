// Gegevens uit de oorspronkelijke app openen in deze versie: niets mag verdwijnen
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const oldHtml = require('child_process').execFileSync('git', ['show', 'db2b792:index.html'], { cwd: path.join(__dirname, '..'), maxBuffer: 1e7 });
const files = { '/old': oldHtml, '/new': fs.readFileSync(path.join(__dirname, '..', 'index.html')) };
const server = require('http').createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(files[q.url] || ''); });
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const iso = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const KEY = 'route42-multi-state';
// alles uit a moet met dezelfde waarde in b staan; b mag meer bevatten
const missing = (a, b, at = '') => a && typeof a === 'object'
  ? Object.keys(a).flatMap(k => missing(a[k], b?.[k], `${at}.${k}`))
  : a === b ? [] : [`${at}: ${JSON.stringify(a)} -> ${JSON.stringify(b)}`];

const profiles = [
  { name: 'Marathon', km: 42.195, start: -70, race: 56, min: 6, max: 7, volume: 'elite' },
  { name: 'Vijf', km: 5, start: -21, race: 63, min: 3, max: 4, volume: 'low' },
  { name: 'Voorbij', km: 21.1, start: -120, race: -8, min: 3, max: 5, volume: 'med' },
  { name: 'Later', km: 10, start: 14, race: 100, min: 2, max: 3, volume: 'med' },
  { name: 'Kort', km: 5, start: -21, race: 8, min: 3, max: 4, volume: 'med' }, // oude app: 6 weken, nu 5
];

(async () => {
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const base = `http://127.0.0.1:${server.address().port}`;
  const b = await chromium.launch();
  const errors = [];
  const page = async () => { const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'nl-NL', timezoneId: 'Europe/Amsterdam' })).newPage(); p.on('pageerror', e => errors.push(e.message)); return p; };

  const p = await page();
  for (const cfg of profiles) {
    await p.goto(base + '/old');
    await p.evaluate(([cfg, start, race, today]) => {
      currentUsername = cfg.name;
      allData[cfg.name] = defaultUserState();
      state = allData[cfg.name];
      Object.assign(state, { targetDistance: cfg.km, startDate: start, raceDate: race, age: 40, gender: 'vrouw', restHr: 52, maxHrOverride: 188, pastVolume: cfg.volume,
        longestRun: 14, otherSportHours: '1-3', minDays: cfg.min, maxDays: cfg.max, themeColor: '#3b82f6', runnerEmoji: '🏃‍♀️',
        races: [{ id: 'r1', distance: 10, timeSec: 3100, date: start, hr: 165 }, { id: 'r2', distance: 5, timeSec: 1500, date: start }], nextRaceId: 3 });
      let n = 0;
      generatePlan().forEach(w => {
        const date = new Date(w.weekStart).toISOString().slice(0, 10);
        if (date > today) return;
        w.sessions.forEach(s => { state.logs[`w${w.weekNum}-${s.idx}`] = n++ % 7 === 3 ? { distance: 0, timeSec: null, feel: null, hr: null, skipped: true, date } : { distance: s.km, timeSec: Math.round(s.km * 345), feel: ['easy', 'right', 'hard'][n % 3], hr: 140 + n % 20, skipped: false, date }; });
        state.extras[w.weekNum] = [{ id: n, isSport: true, sportName: 'Zwemmen', timeSec: 2700, feel: 'right', hr: 120, date, seriesId: 's1' }, { id: n + 0.5, isSport: false, distance: 6, timeSec: 2100, feel: 'right', hr: 138, date }];
        state.dayPrefs[w.weekNum] = { 2: { status: 'blocked', duration: null }, 4: { status: 'available', duration: 45 } };
      });
      if (cfg.name === 'Kort') state.logs['w6-0'] = { distance: 5, timeSec: 1700, feel: 'right', hr: 150, skipped: false, date: today };
      return save();
    }, [cfg, iso(cfg.start), iso(cfg.race), iso(0)]);
  }
  const before = await p.evaluate(k => localStorage.getItem(k), KEY);
  const old = JSON.parse(before);
  ok(Object.keys(old.allData).length === 5, `oude app: 5 profielen, ${Object.values(old.allData).reduce((a, u) => a + Object.keys(u.logs).length, 0)} logs`);

  await p.goto(base + '/new');
  ok(await p.locator('#profileList .btn:not(.icon-btn)', { hasText: /Marathon|Vijf|Voorbij|Later|Kort/ }).count() === 5, 'alle profielen staan in de lijst');
  ok(await p.evaluate(k => localStorage.getItem(k + '-voor-v2'), KEY) === before, 'kopie van de oude gegevens bewaard');
  for (const cfg of profiles) {
    await p.goto(base + '/new');
    await p.locator('#profileList .btn', { hasText: cfg.name }).first().click();
    await p.waitForSelector('#mainApp:not([hidden])');
    for (const t of ['schema', 'logboek', 'profiel', 'vandaag']) await p.click(`[data-tab="${t}"]`);
    await p.evaluate(() => save());
    const u = old.allData[cfg.name];
    const expected = Object.keys(u.logs).length + Object.values(u.extras).flat().length;
    const rows = await p.locator('#historyWrap li').count();
    ok(rows === expected, `${cfg.name}: logboek toont alles (${rows} van ${expected})`);
  }
  const after = JSON.parse(await p.evaluate(k => localStorage.getItem(k), KEY));
  const lost = missing(old.allData, after.allData);
  ok(!lost.length, `geen enkel gegeven gewijzigd of weg ${lost.slice(0, 5).join('; ')}`);
  ok(await p.evaluate(k => localStorage.getItem(k + '-voor-v2'), KEY) === before, 'kopie blijft ongewijzigd');

  // heel oude opslag zonder profielen
  const q = await page();
  await q.goto(base + '/old');
  await q.evaluate(([k, d]) => localStorage.setItem(k, d), [KEY, JSON.stringify(old.allData.Vijf)]);
  await q.goto(base + '/new');
  await q.locator('#profileList .btn', { hasText: 'Standaard' }).first().click();
  await q.evaluate(() => save());
  const single = JSON.parse(await q.evaluate(k => localStorage.getItem(k), KEY));
  ok(!missing(old.allData.Vijf, single.allData.Standaard).length, 'opslag zonder profielen blijft volledig');
  ok(!errors.length, 'geen JavaScript-fouten ' + errors.join('; '));
  await b.close();
  server.close();
})();
