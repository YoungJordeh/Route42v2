// Controleert de rekenregels zonder browser
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const part = (a, b) => html.slice(html.indexOf(a), html.indexOf(b));
const src = 'const DAY=86400000; let state;'
  + part('function defaultUserState', '// ---------- THEME & COLOR LOGIC')
  + part('function parseDate', 'const svg =')
  + 'const $=()=>null; const km=n=>n+" km";'
  + part('// ---------- UTILS ----------', '// ---------- DAGVOORKEUREN ----------')
    .replace(/function renderGoalResult[\s\S]*$/, '')
  + 'return {set:s=>(state=Object.assign(defaultUserState(),s)),calcPaces,generatePlan,computeDayPlan,assessGoal,parseStravaCsv,addHistory,learnedZone2,zonePaces,rebaseLogs,state:()=>state,readGoalTime,secToTime,secToPace,addDays,parseDate,isoDate};';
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

// vrije periodes
const period = (a, b, id = 'b1') => ({ id, from: day(a), to: day(b) });
const planned = () => f.generatePlan();
const onDates = plan => plan.flatMap(w => { const dp = f.computeDayPlan(w); return Object.entries(dp.assignment).map(([i, d]) => ({ i, date: f.isoDate(dp.days[d].date), w })); });
set({ longestRun: 16 });
const normal = planned(), easyPace = f.calcPaces(8).easyLow;
set({ longestRun: 16, breaks: [period(35, 55)] });          // weken 6 t/m 8 helemaal vrij
let plan = planned();
ok([5, 6, 7].every(i => plan[i].sessions.length === 0 && plan[i].lr === 0 && plan[i].away === 7), 'geen trainingen in vrije weken');
ok(plan[8].comeback && plan[8].lr <= normal[4].lr * 0.75 + 0.01, `herstart met kortere duurloop (${plan[8].lr} km na ${plan[4].lr} km)`);
ok(!plan[8].sessions.some(s => s.type === 'quality'), 'geen tempo of interval in de eerste week terug');
ok(plan[9].lr <= plan[8].lr + Math.max(1.5, plan[8].lr * 0.1), 'daarna weer geleidelijk');
ok(f.calcPaces(9).easyLow > easyPace + 5 && f.calcPaces(12).easyLow === easyPace, 'tempo tijdelijk rustiger, daarna weer gewoon');
ok(onDates(plan).every(x => x.date < day(35) || x.date > day(55)), 'niets ingepland op vrije dagen');
set({ longestRun: 16, breaks: [period(1, 3)] });
plan = planned();
ok(plan[0].away === 3 && plan[0].sessions.length >= 1 && plan[0].sessions.length <= 3 && !plan[1].comeback, 'een paar dagen vrij: minder trainingen, geen herstart');
ok(onDates(plan).every(x => x.date < day(1) || x.date > day(3)), 'niets ingepland in het lange weekend');
set({ longestRun: 16, breaks: [period(14, 24), period(25, 29, 'b2')] });
ok(planned()[4].comeback && planned()[4].sessions.every(s => s.type !== 'quality'), 'aansluitende periodes tellen als één pauze');
set({ raceDate: day(70), breaks: [period(60, 69)] });
plan = planned();
ok(f.isoDate(f.computeDayPlan(plan.at(-1)).days[f.computeDayPlan(plan.at(-1)).assignment[0]].date) === day(70), 'wedstrijd blijft staan na een pauze vlak ervoor');
set({ longestRun: 16, breaks: [period(14, 20)], logs: { 'w3-0': { distance: 9, feel: 'right' } } });
ok(planned()[2].sessions.some(s => s.idx === 0), 'al gelogde training in een vrije week blijft zichtbaar');
set({ longestRun: 16 }); const free0 = f.assessGoal(f.calcPaces().currentRaceSec * 0.97, false);
set({ longestRun: 16, breaks: [period(30, 60)] }); const free1 = f.assessGoal(f.calcPaces().currentRaceSec * 0.97, false);
ok(free1.possible < free0.possible && free1.loss === 0.04 && free1.verdict !== 'haalbaar', `streeftijd houdt rekening met de pauze (${free0.verdict} → ${free1.verdict})`);

// aanpassen aan wat je echt deed
const ago = n => f.isoDate(f.addDays(today, -n));
const past = over => set({ startDate: ago(21), raceDate: day(90), longestRun: 14, ...over });   // vandaag begint week 4
const run = (km, d, feel = 'right') => ({ distance: km, feel, date: ago(d) });
const sport = (sportName, minutes, d, feel = 'right') => ({ isSport: true, sportName, timeSec: minutes * 60, feel, date: ago(d) });
const week4 = () => f.generatePlan()[3];
const total = w => w.sessions.reduce((a, s) => a + s.km, 0);
past({}); const plain = week4(), plain6 = f.generatePlan()[5];
past({ extras: { 3: [run(22, 3)] } });
ok(f.generatePlan()[5].lr > plain6.lr && f.generatePlan()[4].notes.some(n => /verder dan gepland/.test(n)), `verder gelopen dan gepland telt mee (${plain6.lr} → ${f.generatePlan()[5].lr} km)`);
past({ extras: { 1: [run(9, 19)], 2: [run(9, 12)], 3: [run(9, 5)] }, logs: { 'w1-0': run(7, 20), 'w2-0': run(7, 13), 'w3-0': run(7, 6) } });
ok(f.generatePlan()[5].lr < plain6.lr && f.generatePlan().slice(3, 6).some(w => w.notes.some(n => /korter dan gepland/.test(n))), `korter gelopen remt de opbouw (${plain6.lr} → ${f.generatePlan()[5].lr} km)`);
past({ extras: { 3: [sport('Hyrox', 120, 5, 'hard'), sport('Voetbal', 120, 3, 'hard')] } });
let w4 = week4();
ok(total(w4) < total(plain) && w4.lr <= plain.lr && !w4.sessions.some(s => s.type === 'quality'), `zware sportweek: minder lopen en geen tempo (${total(plain)} → ${total(w4)} km)`);
ok(w4.notes.some(n => /hoger dan gepland/.test(n)), 'uitleg waarom het schema is aangepast');
past({ extras: { 1: [sport('Tennis', 90, 19)], 2: [sport('Tennis', 90, 12)], 3: [sport('Tennis', 90, 5)] } });
ok(total(week4()) === total(plain), 'sport die je gewend bent verlaagt niets');
past({ extras: { 3: Array(6).fill(sport('Wandelen', 30, 4, 'easy')) } });
ok(total(week4()) === total(plain), 'rustig wandelen verandert het loopvolume niet');
past({ extras: { 4: [sport('Hyrox', 240, -3, 'hard')], 5: [sport('Hyrox', 240, -10, 'hard')] } });
ok(total(week4()) === total(plain) && total(f.generatePlan()[5]) === total(plain6), 'geplande sport in de toekomst telt nog niet');
past({ extras: { 4: [sport('Wielrennen', 60, 0)] } });
ok(week4().sessions.some(s => /Optioneel/.test(s.detail)), 'na duursport is een rustige loop optioneel');
past({ extras: { 4: [sport('Krachttraining', 60, 0, 'hard')] } });
w4 = week4(); let dp = f.computeDayPlan(w4);
ok(w4.sessions.filter(s => s.type !== 'easy').every(s => dp.assignment[s.idx] > 1) && dp.moved, 'tempo en lange duurloop niet op of na zware krachttraining');
const vac = { id: 'b', from: ago(14), to: ago(1) };
past({ breaks: [vac] }); const rested = week4();
past({ breaks: [vac], extras: { 2: [run(6, 13), run(6, 10)], 3: [run(6, 6), run(6, 3)] } }); const active = week4();
ok(active.lr > rested.lr && active.notes.some(n => /actief/.test(n)), `actief blijven tijdens een pauze (${rested.lr} → ${active.lr} km)`);
const many = {}; [1, 2, 3, 4].forEach(w => many[w] = [run(22, 30 - w * 7 + 6), run(22, 30 - w * 7 + 4)]);
set({ startDate: ago(28), raceDate: day(90) }); const slow = f.calcPaces().currentRaceSec;
set({ startDate: ago(28), raceDate: day(90), extras: many });
ok(f.calcPaces().currentRaceSec < slow, `meer weekkilometers scherpt de voorspelling (${f.secToTime(slow)} → ${f.secToTime(f.calcPaces().currentRaceSec)})`);
past({ extras: { 3: [sport('Tennis', 60, 4)] } });
ok(total(week4()) === total(plain), 'een uurtje extra sport verandert niets');
past({ extras: { 3: [sport('Wielrennen', 90, 4)] } });
ok(week4().sessions.some(s => s.type === 'quality'), 'anderhalf uur fietsen kost je tempotraining niet');
const skipped = Object.fromEntries([1, 2, 3].map(w => [`w${w}-0`, { skipped: true, date: ago(27 - w * 7) }]));
past({ logs: skipped });
ok(f.generatePlan()[4].lr < f.generatePlan(null)[4].lr + 0.01 && f.generatePlan()[4].lr < 12, `steeds overgeslagen duurlopen remmen de opbouw (${f.generatePlan()[4].lr} km)`);
set({ longestRun: 16 }); const base0 = f.calcPaces().raceSec;
set({ longestRun: 16, breaks: [period(30, 50)] }); const base1 = f.calcPaces().raceSec;
ok(Math.abs(base1 / base0 - 1.02) < 0.001, `3 weken vrij verschuift de verwachte eindtijd (${f.secToTime(base0)} → ${f.secToTime(base1)})`);
set({ longestRun: 16, breaks: [period(30, 36)] });
ok(f.calcPaces().raceSec === base0, 'een week vrij niet');

// leren van eigen lopen
const easyRun = (d, hr = 140, pace = 330) => ({ id: 'h' + d, date: ago(d), distance: 8, timeSec: 8 * pace, hr });
set({ restHr: 55 }); const model = f.calcPaces();
set({ restHr: 55, history: [easyRun(5), easyRun(9)] }); let lp = f.calcPaces();
ok(lp.easyLow < model.easyLow - 15 && lp.learned.faster > 15, `zone 2 uit eigen lopen is sneller (${f.secToPace(model.easyLow)} → ${f.secToPace(lp.easyLow)})`);
ok(lp.easyLow < 330 && lp.easyHigh > 330, `gelopen 5:30 bij 140 bpm valt in de geleerde zone (${f.secToPace(lp.easyLow)}–${f.secToPace(lp.easyHigh)})`);
set({ restHr: 55, history: [easyRun(5)] });
ok(f.calcPaces().easyLow < model.easyLow && f.calcPaces().easyLow > lp.easyLow, 'na één loop al half bijgesteld');
set({ restHr: 55, extras: { 1: [{ distance: 8, timeSec: 2640, hr: 140, feel: 'right', date: ago(2) }, { distance: 8, timeSec: 2640, hr: 140, feel: 'right', date: ago(1) }] } });
ok(f.calcPaces().easyLow < model.easyLow - 15, 'leert ook van lopen in het logboek');
set({ logs: { 'w1-0': { distance: 12, timeSec: 12 * 285, feel: 'right', date: ago(1) } } }); let fitP = f.calcPaces();
set({}); const unfit = f.calcPaces();
ok(fitP.fit > 0.02 && fitP.raceSec < unfit.raceSec && fitP.thresholdPace < unfit.thresholdPace, `sneller dan verwacht gelopen: eindtijd ${f.secToTime(unfit.raceSec)} → ${f.secToTime(fitP.raceSec)}`);
set({ logs: { 'w1-0': { distance: 12, timeSec: 12 * 420, feel: 'right', date: ago(1) } } });
ok(f.calcPaces().raceSec === unfit.raceSec, 'rustig lopen zonder hartslag maakt de eindtijd niet slechter');
set({ restHr: 55, history: [easyRun(5, 160, 400), easyRun(9, 160, 400), easyRun(12, 160, 400)] });
ok(f.calcPaces().fit >= -0.03 && f.calcPaces().fit < 0, 'hoge hartslag bij langzaam lopen stelt hooguit 3% bij');
set({ races: [], history: [easyRun(5), easyRun(9)] });
ok(f.calcPaces() && f.calcPaces().learned, 'zonder referentietijd zijn toegevoegde lopen genoeg');
set({ longestRun: 8, history: [{ date: ago(6), distance: 17, timeSec: 17 * 360 }] });
ok(f.generatePlan()[0].lr >= 16, `een recente lange loop bepaalt het startpunt (${f.generatePlan()[0].lr} km)`);
const csv = 'Activity ID,Activity Date,Activity Name,Activity Type,Elapsed Time,Distance,Max Heart Rate,Elapsed Time,Moving Time,Distance,Average Heart Rate\n'
  + `1,"${new Date(Date.now() - 3 * 864e5).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}, 7:12:33 AM","Ochtend, rustig",Run,3100,8.02,171,3100,3000,8020.5,142\n`
  + '2,"Jan 5, 2020, 7:12:33 AM",Oud,Run,3100,8.02,171,3100,3000,8020.5,142\n3,"Jan 5, 2026, 7:12:33 AM",Fiets,Ride,3100,30,150,3100,3000,30000,130\n';
let rows = f.parseStravaCsv(csv);
ok(rows.length === 2 && rows[0].distance === 8.02 && rows[0].timeSec === 3000 && rows[0].hr === 142 && rows[0].maxHr === 171, 'Engelse Strava-export gelezen, fietsritten overgeslagen');
set({}); ok(f.addHistory(rows) === 1 && f.addHistory(rows) === 0 && f.state().history.length === 1, 'alleen recente lopen, geen dubbele');
rows = f.parseStravaCsv('Datum van activiteit,Type activiteit,Beweegtijd,Afstand,Gemiddelde hartslag\n"5 mrt 2026, 07:12:33",Hardloopsessie,3000,"8,02",142\n');
ok(rows.length === 1 && rows[0].date === '2026-03-05' && rows[0].distance === 8.02, 'Nederlandse kolomnamen en datum');

// nieuw plan: logs verhuizen op datum
set({ startDate: ago(21), restHr: 55, history: [easyRun(30)],
  logs: { 'w1-0': { distance: 10, timeSec: 3300, hr: 140, feel: 'right', date: ago(20) }, 'w3-1': { skipped: true, date: ago(5) } },
  extras: { 3: [{ isSport: true, sportName: 'Tennis', timeSec: 3600, feel: 'right', date: ago(4) }] } });
let st = f.state(); st.startDate = day(0); st.raceDate = day(90); f.rebaseLogs(ago(21), day(0));
ok(Object.keys(st.logs).length === 0 && st.extras[0].length === 2 && !st.extras[3], 'nieuw plan begint leeg; eerdere trainingen blijven bewaard');
ok(f.generatePlan()[0].sessions.length >= 3 && f.calcPaces().learned.n === 2, 'en de app leert er nog van');
st.startDate = ago(21); f.rebaseLogs(day(0), ago(21));
ok(st.extras[1].length === 1 && st.extras[3].length === 1 && !st.extras[0], 'startdatum terugzetten zet ze terug op hun week');

// alle vijf zones
const check = z => z.length === 5 && z.every((x, i) => x.fast < x.slow && (!i || (x.slow <= z[i-1].slow && x.fast < z[i-1].fast && x.low >= z[i-1].low)));
set({ restHr: 55 }); const zm = f.zonePaces(f.calcPaces());
ok(check(zm) && zm.every(x => !x.own), 'vijf zones oplopend in tempo, zonder eigen lopen als schatting');
set({ restHr: 55, history: [easyRun(5), easyRun(9)] }); const zl = f.zonePaces(f.calcPaces());
ok(check(zl) && zl[1].own && !zl[4].own && zl.every((x, i) => x.fast <= zm[i].fast + 1), `alle zones volgen je eigen lopen (zone 1 t/m 5: ${zl.map(x => f.secToPace(x.fast)).join(', ')})`);
set({ restHr: 55, history: [easyRun(5, 180, 270), easyRun(9, 180, 270)] });
ok(check(f.zonePaces(f.calcPaces())), 'ook bij uitschieters blijven de zones op volgorde');

// oude lopen tellen niet mee, ook niet zonder referentietijd
set({ races: [], history: [easyRun(400, 140, 300)] });
ok(f.calcPaces() === null, 'een loop van meer dan vier maanden oud bepaalt geen tempo');
