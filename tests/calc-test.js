// Controleert de rekenregels zonder browser
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const part = (a, b) => html.slice(html.indexOf(a), html.indexOf(b));
const src = 'const DAY=86400000; let state;'
  + part('function defaultUserState', '// ---------- THEME & COLOR LOGIC')
  + part('function parseDate', 'const svg =')
  + 'const $=()=>null;'
  + part('// ---------- UTILS ----------', '// ---------- DAGVOORKEUREN ----------')
    .replace(/function renderGoalResult[\s\S]*$/, '')
  + 'return {set:s=>(state=Object.assign(defaultUserState(),s)),calcPaces,generatePlan,computeDayPlan,assessGoal,readGoalTime,secToTime,secToPace,addDays,parseDate,isoDate};';
const f = new Function(src)();
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

const today = new Date(); today.setHours(0, 0, 0, 0);
const day = n => f.isoDate(f.addDays(today, n));
const base = over => ({ startDate: day(0), raceDate: day(111), age: 35, gender: 'man', pastVolume: 'med', longestRun: 8,
  targetDistance: 42.195, races: [{ id: 'r1', distance: 10, timeSec: 3000, date: day(-10) }], ...over });
const set = over => f.set(base(over));

// tempo's en voorspelling
for (const d of [5, 10, 21.1, 42.195]) {
  set({ targetDistance: d }); const p = f.calcPaces();
  ok(p.currentRaceSec >= p.eliteRaceSec, `${d} km: verwacht is niet sneller dan topvorm`);
}
set({ targetDistance: 5 });
let p = f.calcPaces();
ok(p.easyLow > p.currentRaceSec / 5 + 45, `5 km: duurloop (${f.secToPace(p.easyLow)}) duidelijk rustiger dan wedstrijdtempo`);
ok(Math.abs(p.thresholdPace - 305) < 8, `drempeltempo past bij 10 km in 50:00 (${f.secToPace(p.thresholdPace)})`);
set({}); ok(f.calcPaces().currentRaceSec > 4 * 3600, 'marathon uit 10 km 50:00 met extra verval');

// volume en hartslag
set({});
const lrs = () => f.generatePlan().map(w => w.lr);
const empty = lrs();
const logs = {};
f.generatePlan().slice(0, 6).forEach(w => w.sessions.forEach(s => { logs[`w${w.weekNum}-${s.idx}`] = { distance: s.km, feel: 'right' }; }));
set({ logs });
ok(JSON.stringify(lrs()) === JSON.stringify(empty), 'volgens plan loggen verhoogt het volume niet');
let built = [8], fine = true;
f.generatePlan().slice(0, -1).forEach(w => { if (w.isTaper) return; if (w.lr > Math.max(...built.slice(-4)) * 1.1 + 1.5) fine = false; if (!w.isCutback) built.push(w.lr); });
ok(fine, 'lange duurloop groeit geleidelijk');
set({ restHr: 55 }); const before = f.calcPaces().thresholdPace;
set({ restHr: 55, logs: { 'w2-1': { distance: 6, timeSec: 2000, feel: 'right', hr: 130 } } });
ok(Math.abs(f.calcPaces().thresholdPace - before) < 0.5, 'hartslag bij interval verandert de tempo\'s niet');

// wedstrijddatum
for (const n of [14, 17, 70, 111]) {
  set({ raceDate: day(n) });
  const plan = f.generatePlan(), last = plan.at(-1), dp = f.computeDayPlan(last);
  ok(f.isoDate(dp.days[dp.assignment[0]].date) === day(n), `wedstrijd over ${n} dagen staat op de juiste dag`);
  ok(Object.entries(dp.assignment).every(([i, d]) => i === '0' || d < dp.assignment[0]), `na de wedstrijd niets gepland (${n})`);
}

// gelogde training blijft bestaan
set({ logs: { 'w1-4': { distance: 7, feel: 'right' } } });
ok(f.generatePlan()[0].sessions.some(s => s.idx === 4), 'gelogde training buiten het schema blijft zichtbaar');

// streeftijd
set({});
const now = f.calcPaces().currentRaceSec;
const easyGoal = f.assessGoal(now + 600, false), hardGoal = f.assessGoal(now * 0.9, false), wild = f.assessGoal(now * 0.7, false);
ok(easyGoal.verdict === 'ruim' && easyGoal.shortLongRun, 'ruime tijd blijft ruim, met aparte waarschuwing over de duurloop');
ok(['zwaar', 'onrealistisch'].includes(hardGoal.verdict), `10% sneller: ${hardGoal.verdict}`);
ok(wild.verdict === 'onrealistisch', '30% sneller is niet realistisch');
ok(hardGoal.target.days > hardGoal.proposed.days && hardGoal.target.peakKm > hardGoal.proposed.peakKm, 'streeftijd geeft meer dagen en kilometers');
ok(hardGoal.target.days <= 6, 'nooit meer dan 6 loopdagen');
ok(hardGoal.riskTarget.level !== 'Gewoon', `blessurerisico stijgt: ${hardGoal.riskTarget.level}`);
const hurt = f.assessGoal(now * 0.9, true);
ok(hurt.goal.settings.extraDays === 0 && hurt.goal.settings.growth === 'normal', 'na blessure geen extra dag of snellere opbouw');
set({ goal: { ...hardGoal.goal, mode: 'plan' } });
ok(JSON.stringify(f.generatePlan()) === JSON.stringify(f.generatePlan(null)), 'voorgesteld plan houden verandert niets');
set({ goal: hardGoal.goal });
const goalPlan = f.generatePlan();
ok(goalPlan.some(w => w.sessions.some(s => s.meta.racePaceKm)), 'stukken op streeftempo in het schema');
ok(f.calcPaces(12).thresholdPace < f.calcPaces(1).thresholdPace, 'drempeltempo loopt geleidelijk op');
ok(f.calcPaces(30).thresholdPace > before * 0.93 - 1, 'tempoverhoging is begrensd');
set({ goal: hardGoal.goal, targetDistance: 10 });
ok(!f.generatePlan().some(w => w.sessions.some(s => s.meta.racePaceKm)), 'streeftijd geldt niet voor een andere afstand');

// invoer
set({});
ok(f.readGoalTime('3:45:00').sec === 13500, 'u:mm:ss gelezen');
ok(/Bedoel je 3:45:00/.test(f.readGoalTime('3:45').error), '"3:45" bij een marathon geeft een vraag');
ok(!!f.readGoalTime('abc').error && !!f.readGoalTime('1:00:00').error, 'onzin en onmogelijke tijd geweigerd');
