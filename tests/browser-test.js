const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');
const URL=require('url').pathToFileURL(path.join(__dirname,'..','index.html')).href;
const OUT=path.join(__dirname,'screenshots');
fs.mkdirSync(OUT,{recursive:true});
const ok=(c,m)=>console.log((c?'PASS ':'FAIL ')+m);
const iso=d=>d.toISOString().slice(0,10);
(async()=>{
  const b = await chromium.launch();
  const ctx = await b.newContext({viewport:{width:390,height:844}, deviceScaleFactor:2, locale:'nl-NL', timezoneId:'Europe/Amsterdam'});
  const p = await ctx.newPage();
  const errors=[]; p.on('pageerror',e=>errors.push(e.message)); p.on('console',m=>{if(m.type()==='error' && !/fonts|ERR_|R42_DEF|Failed to load/.test(m.text())) errors.push(m.text())});
  const settle = ()=>p.waitForTimeout(700);
  const axe = async name => { await settle(); await p.addScriptTag({content:axeSrc}).catch(()=>{}); const r = await p.evaluate(async()=> (await axe.run(document,{resultTypes:['violations']})).violations.map(v=>`${v.id}(${v.impact}) x${v.nodes.length}: ${v.nodes[0].target}`)); console.log('AXE',name, r.length?r:'geen overtredingen'); };
  const shot = async n => { await settle(); await p.screenshot({path:`${OUT}/${n}.png`}); };
  const closed = id => p.waitForSelector(`#${id}:not([open])`,{state:'attached',timeout:2000}).then(()=>true,()=>false);
  const bg = ()=>p.evaluate(()=>getComputedStyle(document.body).backgroundColor);
  await p.goto(URL); await p.waitForSelector('#onboardingForm:not([hidden])');
  const next = ()=>p.click('#obNextBtn');
  await next(); ok(await p.locator('#obNameError').count()===1,'lege naam geeft melding');
  await p.fill('#obName','Test'); await next();
  const today=new Date(); const start=new Date(today-21*864e5), race=new Date(+today+100*864e5);
  await p.fill('#obStartDate',iso(start)); await p.fill('#obRaceDate',iso(new Date(start-864e5))); await next();
  ok(await p.locator('#obRaceDateError').count()===1,'wedstrijd vóór start geweigerd');
  await p.fill('#obRaceDate',iso(race)); await next();
  await p.fill('#obRefDist','10'); await p.fill('#obRefTime','45'); await next();
  ok(await p.locator('#obStep3:not([hidden])').count()===1,'ongeldige, niet toegevoegde tijd houdt stap 3 vast');
  await p.fill('#obRefTime','50:00'); await next();
  await p.selectOption('#obGender','man'); await p.fill('#obAge','35'); await next();
  await p.selectOption('#obPastVolume','med'); await next(); await next();
  await p.waitForSelector('#mainApp:not([hidden])');
  ok(await p.evaluate(()=>state.races.length)===1,'ingevulde referentietijd automatisch toegevoegd');
  ok(await bg()==='rgb(242, 242, 247)','lichte weergave volgt de telefoon');
  ok(await p.evaluate(()=>/apple-system/.test(getComputedStyle(document.body).fontFamily) && !document.querySelector('link[href*="fonts.googleapis"]')),'systeemlettertype zoals CORE');
  await shot('1-vandaag'); await axe('vandaag');
  // loggen
  const logBtn = p.locator('#todayCard .js-log');
  await logBtn.click(); await p.waitForSelector('#logOverlay[open]');
  ok(await p.isVisible('#skipBtn'),'overslaan zichtbaar bij ongelogde training');
  await shot('2-loggen'); await axe('logvenster');
  await p.fill('#logTime','45'); await p.click('#saveLogBtn');
  ok(await p.locator('#logTimeError').count()===1 && await p.locator('#logOverlay[open]').count()===1,'tijd "45" geeft melding, venster blijft open');
  await p.click('[data-close="logOverlay"]');
  ok(await p.locator('#logOverlay.closing').count()===1,'venster sluit met beweging'); await closed('logOverlay');
  ok(await p.evaluate(()=>Object.keys(state.logs).length)===0,'Annuleren slaat niets op');
  await logBtn.click(); await p.fill('#logTime','1:00:00'); await p.fill('#logDate',iso(today)); await p.click('#saveLogBtn'); await closed('logOverlay');
  ok(await p.evaluate(()=>Object.keys(state.logs).length)===1,'training opgeslagen');
  await p.locator('#todayCard .js-log').click();
  ok(await p.isHidden('#skipBtn'),'geen "overslaan" bij bestaande log');
  ok(/bewerken/.test(await p.textContent('#logModalTitle')),'titel zegt bewerken');
  await p.keyboard.press('Escape'); ok(await closed('logOverlay'),'Esc sluit venster');
  // schema
  await p.click('[data-tab="schema"]');
  const n = await p.locator('#timeline .post').count();
  const before = await p.locator('#timeline .post').evaluateAll(a=>a.map(x=>x.className));
  const logged = await p.evaluate(()=>+Object.keys(state.logs)[0].match(/w(\d+)/)[1]-1);
  await p.locator('#timeline .post').nth(1).click(); await p.locator('#timeline .post').nth(logged).click();
  const after = await p.locator('#timeline .post').evaluateAll(a=>a.map(x=>x.className));
  ok(JSON.stringify(before)===JSON.stringify(after),'weekstatus blijft na wisselen van week');
  await p.locator('#sessions summary').filter({has:p.locator('.done')}).click();
  await shot('3-schema'); await axe('schema');
  await p.locator('#sessions details[open] .reset-btn').click();
  ok(await p.evaluate(()=>Object.keys(state.logs).length)===0 && await p.isVisible('#toastUndo'),'verwijderen toont Ongedaan maken');
  await p.click('#toastUndo');
  ok(await p.evaluate(()=>Object.keys(state.logs).length)===1,'log hersteld');
  // overslaan + ongedaan
  const sum = p.locator('#sessions details').filter({hasText:'Nog niet gelogd'}).first();
  await sum.locator('summary').click(); await sum.locator('.log-btn').click(); await p.click('#skipBtn');
  ok(await p.evaluate(()=>Object.values(state.logs).some(l=>l.skipped)),'training overgeslagen');
  await p.click('#toastUndo'); ok(await p.evaluate(()=>!Object.values(state.logs).some(l=>l.skipped)),'overslaan teruggedraaid');
  // herhalende sport
  await p.click('#addExtraSportBtn'); await p.click('#saveLogBtn');
  ok(await p.locator('#logSportNameError').count()===1,'sportnaam verplicht');
  await p.fill('#logSportName','Tennis <b>"x"'); await p.check('#logRepeat'); await p.click('#saveLogBtn');
  const cnt=()=>p.evaluate(()=>Object.values(state.extras).flat().length);
  const total=await cnt(); ok(total>3,'reeks aangemaakt ('+total+')');
  ok(await p.locator('#sessions .session-title b').count()===0,'sportnaam wordt niet als HTML uitgevoerd');
  const ex = p.locator('#sessions details').filter({hasText:'Tennis'}).first();
  if(await ex.count()){ await ex.locator('summary').click(); await ex.locator('.reset-btn').click(); await p.click('#btnDeleteSeries'); ok(await cnt()===0,'reeks verwijderd'); await p.click('#toastUndo'); ok(await cnt()===total,'reeks hersteld'); }
  // beschikbaarheid
  await p.locator('summary:has-text("Beschikbaarheid")').click();
  await p.locator('.dp-status').nth(2).selectOption('unavailable');
  ok(await p.evaluate(()=>document.activeElement.classList.contains('dp-status')),'focus blijft bij beschikbaarheid');
  await p.locator('.dp-repeat').nth(2).click(); await p.click('#confirmRepeatDayBtn');
  ok(await p.evaluate(()=>Object.keys(state.dayPrefs).length)>5,'beschikbaarheid herhaald');
  await shot('4-beschikbaarheid');
  await p.click('[data-tab="logboek"]'); await shot('5-logboek'); await axe('logboek');
  await p.locator('#historyWrap .info-icon').first().click();
  ok(await p.locator('#infoDialog[open]').count()===1 && /Basiscijfer/.test(await p.textContent('#infoText')),'uitleg opent als venster'); await shot('6-uitleg'); await p.click('[data-close="infoDialog"]'); await closed('infoDialog');
  // profiel
  await p.click('[data-tab="profiel"]'); await shot('7-profiel'); await axe('profiel');
  await p.locator('summary:has-text("Referentietijden")').click();
  await p.locator('.del-race').first().click(); ok(await p.evaluate(()=>state.races.length)===0,'referentietijd verwijderd'); await p.click('#toastUndo'); ok(await p.evaluate(()=>state.races.length)===1,'referentietijd hersteld');
  await p.locator('summary:has-text("Hartslagzones")').click(); await axe('profiel open');
  // weergave kiezen (rechtsboven)
  const pick = async name => { await p.click('#themeBtn'); await p.click(`#themeMenu .dd-item:has-text("${name}")`); await p.waitForSelector('#themeMenu',{state:'hidden'}); };
  await pick('Donker'); ok(await bg()==='rgb(0, 0, 0)','donker gekozen'); await axe('profiel donker');
  for(const t of ['vandaag','schema','logboek']){ await p.click(`[data-tab="${t}"]`); await shot('donker-'+t); await axe(t+' donker'); }
  await p.click('#themeBtn'); await shot('8-weergavemenu'); await p.keyboard.press('Escape'); await p.waitForSelector('#themeMenu',{state:'hidden'});
  await p.emulateMedia({colorScheme:'dark'}); await pick('Licht'); ok(await bg()==='rgb(242, 242, 247)','licht wint van donkere telefoon');
  await pick('Systeem'); ok(await bg()==='rgb(0, 0, 0)','systeem volgt donkere telefoon'); await p.emulateMedia({colorScheme:'light'});
  await p.click('[data-tab="schema"]');
  ok(await p.evaluate(()=>document.querySelector('.nav-grid').style.getPropertyValue('--tab'))==='1','menuvlak schuift naar gekozen tabblad');
  await p.click('[data-tab="profiel"]');
  // dubbele naam
  await p.evaluate(()=>{allData['Ander']=JSON.parse(JSON.stringify(state)); allData['Ander'].age=99; persist();});
  await p.fill('#userName','Ander'); await p.click('#calcTimeBtn');
  ok(await p.locator('#userNameError').count()===1 && await p.evaluate(()=>allData['Ander'].age===99 && !!allData['Test']),'hernoemen overschrijft niet');
  await p.fill('#userName','Nieuw'); await p.click('#calcTimeBtn');
  ok(await p.evaluate(()=>!!allData['Nieuw'] && !allData['Test']),'hernoemen werkt');
  // herladen + profiel kiezen + verwijderen
  await p.click('#switchProfileBtn'); await p.waitForSelector('#profileSelector:not([hidden])'); await shot('9-profielkeuze'); await axe('profielkeuze');
  await p.click('[aria-label="Verwijder profiel Ander"]'); await p.click('#confirmDeleteBtn');
  await p.waitForTimeout(200); ok(await p.locator('.profile-item').count()===1,'profiel verwijderd');
  await p.locator('.profile-item .btn').click(); ok(await p.isVisible('#tab-vandaag'),'profiel openen');
  // gegevens met een oud kleurthema blijven werken
  await p.evaluate(()=>{ state.theme='oceaan'; state.themeColor='#2266cc'; render(); });
  ok(await bg()==='rgb(242, 242, 247)','oud kleurthema stoort niet');
  // zomer-/wintertijd
  ok(await p.evaluate(()=>{ state.startDate='2026-10-19'; state.raceDate='2027-03-01'; return generatePlan().every(w=>w.weekStart.getDay()===1 && w.weekStart.getHours()===0); }),'weken beginnen op dezelfde dag na tijdwissel');
  // kleine & grote schermen, grote tekst
  await p.evaluate(()=>{state.startDate=isoDate(addDays(new Date(),-21)); state.raceDate=isoDate(addDays(new Date(),100)); render();});
  for(const [w,h,fs] of [[320,640,'106.25%'],[390,844,'170%'],[1200,900,'106.25%']]){
    await p.setViewportSize({width:w,height:h}); await p.evaluate(f=>document.documentElement.style.fontSize=f,fs);
    for(const tab of ['vandaag','schema','logboek','profiel']){
      await p.click(`[data-tab="${tab}"]`); await settle();
      const over = await p.evaluate(()=>[...document.querySelectorAll('.tab:not([hidden]) *')].filter(e=>!e.closest('.timeline-wrap') && !e.classList.contains('sr-only') && e.getBoundingClientRect().right>innerWidth+1).slice(0,3).map(e=>e.tagName+'.'+e.className+'#'+e.id));
      if(over.length) console.log('OVERFLOW',w,fs,tab,over);
      if(tab==='vandaag'||(w===320&&tab==='profiel')) await shot(`size-${w}-${parseInt(fs)}-${tab}`);
    }
  }
  await p.setViewportSize({width:390,height:844}); await p.evaluate(()=>document.documentElement.style.fontSize='');
  await p.click('[data-tab="vandaag"]'); await settle();
  const small = await p.evaluate(()=>{const out=[]; for(const tab of ['vandaag','schema','logboek','profiel']){switchTab(tab); document.querySelectorAll('.tab:not([hidden]) details').forEach(d=>d.open=true); document.querySelectorAll('.tab:not([hidden]) :is(button,select,input:not([type=radio]):not([type=checkbox]),summary)').forEach(e=>{const r=e.getBoundingClientRect(); if(r.width && (r.height<40||r.width<40)) out.push(tab+':'+e.tagName+'.'+e.className+' '+Math.round(r.width)+'x'+Math.round(r.height));});} return [...new Set(out)];});
  console.log('Kleine raakvlakken:', small.length?small:'geen');
  console.log('JS-fouten:', errors.length?errors:'geen');
  await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
