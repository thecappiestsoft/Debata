#!/usr/bin/env node
/* node tools/room-test.js [debata|telefony|wejscie|falszywy]   Debata bez pokoju i z głosowaniem z telefonów. Chrome lub Edge, bez internetu. */
'use strict';
const path = require('path'), { run, wait } = require('./browser.js'), ROOT = path.resolve(process.env.APP || path.join(__dirname, '..'));
const txt = 'document.body.innerText', a = n => `document.querySelector('[data-a=${n}]').click()`, stage = t => `S.current.stageIdx=S.current.stages.findIndex(s=>s.type==='${t}');render();0`;
const boot = async (b, x = '') => { const t = await b.tab(b.page('index.html', x)); await t.until('document.querySelector(".tiles")'); return t; };
const start = T => T.ev(`S.settings.sound=false;startNew('quick');0`).then(() => T.ev(`S.current.thesis=clone(S.theses[1]);S.current.thesisId=S.theses[1].id;A.startDebateDirect();0`)).then(() => T.until('S.current.phase==="debate"'));
const vote = (P, L) => Promise.all(P.map(async (p, i) => { await p.until('document.querySelector("#guest [data-v]")'); await p.ev(`document.querySelector('#guest [data-v=${L[i]}]').click()`); await p.until(txt + '.includes("Głos oddany")'); }));
const host = async (T, b, n) => { await T.ev(a('roomOpen')); await T.until('Room.host&&document.querySelector(".mback .kr-box")'); const link = await T.ev('Room.host.joinUrl'); const P = await Promise.all(Array.from({ length: n }, () => b.pupil(link))); await Promise.all(P.map(p => p.until('document.querySelector("#guest")'))); await T.until(`Room.host.people.length===${n}`); return P; };
run(ROOT, {
  async debata(b, ok) {
    const T = await boot(b); await start(T); const n = await T.ev('S.current.stages.length'); let good = true;
    for (let i = 0; i < n; i++) { good = good && await T.ev(`S.current.stageIdx===${i}&&!document.querySelector('.notice.bad')&&document.querySelector('.dhead')!=null`); if (await T.ev('S.current.stages[S.current.stageIdx].type') === 'vote') { for (const k of ['P', 'P', 'O']) await T.ev(`document.querySelector('[data-a=vote][data-k=${k}][data-s="1"]').click()`); ok(await T.ev('S.current.votes.P===2&&S.current.votes.O===1&&/67%/.test(' + txt + ')'), 'ręczne liczenie głosów'); await T.ev(`document.querySelector('[data-m=anon]').click()`); await T.ev(a('anonNext')); await T.ev(`document.querySelector('[data-a=anonVote][data-k=O]').click()`); ok(await T.ev('S.current.votes.O===2'), 'głosowanie przy komputerze'); } if (i < n - 1) await T.ev(a('nextStage')); }
    ok(good, 'wszystkie etapy bez pokoju: ' + n); await T.ev(a('finish')); await T.until(txt + '.includes("Raport z debaty")||/raport z debaty/i.test(' + txt + ')'); ok(await T.ev('S.history.length===1&&!document.querySelector(".swingbox")'), 'raport jak dotąd');
    if (process.env.APP) return;
    for (const v of ['home', 'library', 'history', 'tournament', 'teacher']) { await T.ev(`go('${v}')`); ok(await T.ev(`${txt}.length>200&&!${txt}.includes('Wystąpił błąd widoku')`), 'widok ' + v); }
    const F = await b.tab(b.file('index.html')); await F.until('document.querySelector(".tiles")'); await F.ev(a('roomJoin')); ok(await F.ev('!!document.querySelector(".kr-box")'), 'z dysku: okno z kodem'); ok(!(await F.wide()), 'z dysku: 320, 375, 768 px');
  },
  async telefony(b, ok) {
    const T = await boot(b); await start(T); await T.shot('deb-otwarcie', 1280, 1000); const P = await host(T, b, 6); await T.shot('deb-kod', 1280, 800); await T.ev(`document.querySelector('.mback .mbtns .btn').click()`);
    await T.ev(a('roomAsk')); await P[0].until('document.querySelector("#guest [data-v]")'); await P[0].shot('deb-tel', 375, 740, true); ok(!(await P[1].wide()), 'telefon: 320, 375, 768 px');
    await vote(P.slice(0, 5), ['P', 'O', 'O', 'O', 'U']); await T.until('document.querySelector("#roomCount").textContent.startsWith("5")'); ok(await T.ev('Room.host.round.votes===null&&!Room.host.round.tally'), 'w trakcie nie widać wyniku ani autorów'); await T.shot('deb-glosy', 1280, 1100); await vote(P.slice(5), ['U']); await T.ev(a('roomClose'));
    await T.until('S.current.votesBefore'); ok(await T.ev('JSON.stringify(S.current.votesBefore)') === '{"P":1,"O":3,"U":2}', 'głosy przed debatą zapisane'); ok(await T.ev(`/Wynik pokażemy po debacie/.test(${txt})&&!/50%/.test(${txt})`), 'wynik przed debatą ukryty');
    await T.ev(a('roomAsk')); await Promise.all(P.map(p => p.until('document.querySelector("#guest [data-v]")'))); await T.ev(a('nextStage')); await Promise.all(P.map(p => p.until(txt + '.includes("Publiczność")'))); ok(await T.ev('!Room.host.round&&S.current.votesBefore.O===3'), 'przejście do następnego etapu przerywa głosowanie, zapisany wynik zostaje');
    await T.ev(stage('vote')); await T.ev(a('roomAsk')); await vote(P, ['P', 'P', 'P', 'O', 'O', 'P']); await T.ev(a('roomClose')); await T.until('document.querySelector(".swingbox")'); ok(await T.ev('S.current.votes.P===4&&S.current.votes.O===2&&S.current.votes.U===0'), 'głosy po debacie'); const s = await T.ev('document.querySelector(".swingbox").innerText'); ok(/za \+50, przeciw −17/.test(s) && /Propozycja/.test(s), 'porównanie: ' + s.split('\n').pop()); await T.shot('deb-wynik', 1280, 1300); ok(!(await T.wide()), 'wynik: 320, 375, 768 px'); await T.shot('deb-wynik-tel', 375, 900, true); await T.size(1280, 900);
    await T.ev(stage('summary')); ok(await T.ev('!!document.querySelector(".swingbox")'), 'porównanie w podsumowaniu'); await T.ev(a('finish')); await T.until('S.view.name==="report"'); ok(await T.ev('!!document.querySelector(".swingbox")&&/przed debatą/.test(csvOf(S.history[0]))'), 'porównanie w raporcie i CSV'); await T.ev(`document.querySelector('[data-a=lang][data-l=en]').click()`); await T.until(txt + '.includes("Before and after the debate")'); ok(true, 'angielski'); await P[0].until(txt + '.includes("Audience")'); ok(true, 'telefony zmieniają język za ekranem');
  },
  async wejscie(b, ok) {
    const T = await boot(b); await start(T); const P = await host(T, b, 3); await T.ev(`document.querySelector('.mback .mbtns .btn').click()`); await T.ev(a('roomAsk')); await vote(P, ['P', 'P', 'O']); await T.reload(); await T.until('typeof Room!=="undefined"&&Room.host&&document.querySelector("#roomCount")', 15000); ok(await T.ev('document.querySelector("#roomCount").textContent.startsWith("3")'), 'prowadzący po odświeżeniu: pokój, głosowanie i głosy');
    await P[0].reload(); await P[0].until(txt + '.includes("Głos oddany")', 15000); ok(true, 'telefon po odświeżeniu pamięta głos'); await T.ev(a('roomClose')); await T.until(txt + '.includes("Za mało głosów")'); ok(await T.ev('!S.current.votesBefore'), 'mniej niż 5 głosów: wynik ukryty');
    ok(await P[0].ev(`JSON.parse(localStorage.getItem(KEY)||'{}').current==null`), 'telefon nie zapisuje debaty'); await P[0].click('Wyjdź'); await P[0].until('document.querySelector(".tiles")'); ok(true, 'wyjście wraca do aplikacji'); await T.ev('Room.host.end()'); await T.until('!Room.host&&!document.querySelector("#roomChip")'); ok(await T.ev(`!!document.querySelector('[data-a=roomOpen]')`), 'zamknięcie pokoju'); await P[1].until(txt + '.includes("Pokój jest zamknięty")'); ok(true, 'telefon widzi zamknięcie');
  },
  /** Pokój prowadzony przez obcą osobę nie może uruchomić kodu na telefonie. */
  async falszywy(b, ok) {
    const T = await boot(b); await start(T); const [p] = await host(T, b, 1);
    await T.ev(`(x=>{Room.host.setState({lang:x});Room.host.openRound({question:x,options:[{id:x,text:x},{id:'P',text:'b'}],meta:{k:x,d:x}})})('"><img src=x onerror=window.__zle=1>');0`); await p.until('document.querySelectorAll("#guest [data-v]").length===2'); await wait(300);
    ok(await p.ev('!window.__zle&&!document.querySelector("#guest img")&&S.settings.lang==="pl"'), 'obce znaczniki tylko jako tekst');
  }
});
