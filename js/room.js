/* DEBATA! – Arena Argumentów | js/room.js
   Głosowanie publiczności z telefonów (dodatek): ten sam głos o tezie przed debatą i po niej.
   Głosy są anonimowe, wynik „przed” zostaje ukryty do głosowania po debacie. Bez pokoju aplikacja działa jak dotąd.
   Połączenie: js/kapi-room.js (kopia modułu CappyRoom, nie zmieniać tutaj). */
'use strict';
const Room = (() => {
  const KR = window.CappyRoom, MIN = 5;   // mniej głosów = wynik ukryty, żeby nikogo nie dało się rozpoznać
  let host=null, guest=null, opening=false;
  function opts(){
    const q=new URLSearchParams(location.search), o={app:'debata',lang:lang(),nicks:'generated',minResults:MIN};
    if(!/^https?:$/.test(location.protocol)) o.joinUrl='https://app.cappysoft.pl/Debata/';
    if(/^\d+$/.test(q.get('broker')||'')){ o.brokers=['ws://127.0.0.1:'+q.get('broker')]; o.rtc=false; }  // testy: tools/room-test.js
    if(q.has('local')) o.local=true;                                                                       // karty jednej przeglądarki, bez internetu
    return o;
  }
  const problem = () => KR ? KR.support() : 'unsupported';
  const err = e => toast(KR.errorText(e,lang()),'bad');
  const phones = () => host ? host.people.filter(p=>p.online&&!p.pilot).length : 0;
  const votesTxt = () => { const r=host&&host.round; return r ? `${r.count} / ${Math.max(r.count,phones())}` : ''; };
  const cur = () => { const d=S.current, st=d&&d.phase==='debate'&&d.stages[d.stageIdx]; return S.view.name==='debate'&&st ? (st.type==='open'?'before':st.type==='vote'?'after':'') : ''; };
  const roundOf = (d,k) => { const r=host&&host.round; return r&&r.open&&r.meta&&r.meta.k===k&&r.meta.d===d.id ? r : null; };
  const tot = v => v.P+v.U+v.O;
  const pct = (v,k) => tot(v) ? Math.round(v[k]/tot(v)*100) : 0;

  /* ---------- prowadzący ---------- */
  function useHost(r){
    host=r; const live=()=>{ chip(); const c=$('#roomCount'); if(c) c.textContent=votesTxt(); const n=$('#roomPhones'); if(n) n.textContent=phones(); document.querySelectorAll('[data-a=roomAsk]').forEach(b=>b.disabled=!phones()); };
    r.on('people vote status',live); r.on('closed',take);
    r.on('end',()=>{ host=null; chip(); if(cur()) render(); });
    sync(); chip();
  }
  /** Koniec głosowania: wynik trafia do debaty. */
  function take(r){
    const d=S.current, k=r.meta&&r.meta.k; if(!d||!k||r.meta.d!==d.id||r.closedBy==='replaced') return;
    if(r.tooFew||!r.tally){ toast(L(`Za mało głosów. Wynik pokazujemy od ${MIN}, żeby głosy zostały anonimowe.`,`Too few votes. Results need at least ${MIN} so that votes stay anonymous.`),'bad'); }
    else { const v={P:r.tally.P||0,O:r.tally.O||0,U:r.tally.U||0}; if(k==='before') d.votesBefore=v; else { d.votes=v; d.hideVotes=false; } save(); }
    setTimeout(()=>{ if(host){ host.showResults({tally:false}); } render(); },0);
  }
  /** Głosowanie należy do etapu: przejście dalej je kończy. */
  function sync(){
    if(!host) return; host.setState({lang:lang()}); const r=host.round, d=S.current; if(!r) return;
    if(!d||r.meta.d!==d.id||r.meta.k!==cur()) host.clearRound();
  }
  function chip(){
    let c=$('#roomChip'); if(!host){ if(c) c.remove(); return; }
    if(!c){ c=document.createElement('button'); c.id='roomChip'; c.dataset.a='roomCode'; $('#nav').prepend(c); }
    c.textContent='📱 '+host.displayCode+' · '+phones(); c.setAttribute('aria-label',L(`Kod pokoju ${host.displayCode}, telefonów: ${phones()}`,`Room code ${host.displayCode}, phones: ${phones()}`));
  }
  function box(title,fill){ const w=modal(title,'<div class="kr-box"></div>'), ui=fill(w.querySelector('.kr-box'),w); new MutationObserver((m,o)=>{ if(!w.isConnected){ o.disconnect(); if(ui&&ui.destroy) ui.destroy(); } }).observe(document.body,{childList:true}); }
  const showCode = () => { if(host) box(L('Dołączanie telefonem','Join with a phone'),el=>KR.ui.host(el,host,{lang:lang()})); };
  const showJoin = () => problem() ? toast(KR?KR.errorText(problem(),lang()):'CappyRoom','bad') : box(L('Mam kod pokoju','I have a room code'),(el,w)=>KR.ui.join(el,opts(),{lang:lang(),onJoin:r=>{ w.remove(); useGuest(r); }}));
  async function open(){
    if(host) return showCode(); if(opening) return; if(problem()) return toast(KR?KR.errorText(problem(),lang()):'CappyRoom','bad');
    opening=true; try{ useHost(await KR.create(opts())); render(); showCode(); }catch(e){ err(e); } opening=false;
  }
  function ask(k){
    const d=S.current; if(!host||!d) return;
    host.openRound({question:trIf(d.thesis.text),anonymous:true,meta:{k,d:d.id},options:[{id:'P',text:L('Za tezą','For the motion')},{id:'U',text:L('Nie mam zdania','Undecided')},{id:'O',text:L('Przeciw tezie','Against the motion')}]});
    render();
  }
  const trIf = s => isEN() ? trText(s) : s;

  /** Pasek głosowania w etapach „Otwarcie” (before) i „Głosowanie” (after). */
  function panel(d,k){
    const before=k==='before', r=roundOf(d,k), done=before&&d.votesBefore; let b;
    if(!host) b=`<p>${before?L('Publiczność może zagłosować przed debatą i po niej. Zobaczycie, kogo przekonały argumenty.','The audience can vote before and after the debate. You will see whose arguments changed minds.'):L('Otwórz pokój, a publiczność dołączy kodem lub QR.','Open a room and the audience joins with a code or QR.')}</p><button class="btn" data-a="roomOpen">📱 ${L('Otwórz pokój','Open a room')}</button>`;
    else if(r) b=`<div class="roomnum" id="roomCount" role="status">${votesTxt()}</div><p class="small muted">${L('oddanych głosów','votes cast')}</p><div class="row" style="justify-content:center"><button class="btn ghost" data-a="roomCancel">${L('Przerwij','Cancel')}</button><button class="btn pri" data-a="roomClose">${L('Zakończ głosowanie','Close voting')}</button></div>`;
    else b=`${done?`<p><b>✓ ${L('Głosy przed debatą zapisane','Votes before the debate are saved')}</b> <span class="muted">(${tot(d.votesBefore)})</span><br><span class="small">${L('Wynik pokażemy po debacie, żeby nie wpływał na opinie.','The result appears after the debate so that it doesn’t sway anyone.')}</span></p>`:`<p>${before?L('Czy zgadzasz się z tezą? Pierwszy głos, przed wystąpieniami.','Do you agree with the motion? First vote, before the speeches.'):L('To samo pytanie co przed debatą: czy zgadzasz się z tezą?','The same question as before the debate: do you agree with the motion?')}</p>`}
      <div class="row" style="justify-content:center"><button class="btn ghost" data-a="roomCode">${L('Pokaż kod','Show the code')} · 📱 <span id="roomPhones">${phones()}</span></button><button class="btn ${done?'ghost':'gold'}" data-a="roomAsk" data-k="${k}" ${phones()?'':'disabled'}>${done||(!before&&tot(d.votes))?L('Głosujcie ponownie','Vote again'):L('Rozpocznij głosowanie','Start voting')}</button></div>`;
    return `<section class="roombox noprint" aria-label="${L('Głosowanie z telefonów','Phone voting')}"><h4>${before?L('Głos publiczności przed debatą','Audience vote before the debate'):L('Głosowanie z telefonów','Phone voting')}</h4>${b}</section>`;
  }
  /** Porównanie przed i po. Pusty tekst, gdy nie było pierwszego głosowania. */
  function swing(d){
    const a=d.votesBefore, z=d.votes; if(!a||!tot(a)||!tot(z)) return '';
    const g={P:pct(z,'P')-pct(a,'P'),O:pct(z,'O')-pct(a,'O')}, s=n=>(n>0?'+':n<0?'−':'')+Math.abs(n);
    const row=(k,l,c)=>`<div class="swing"><span class="lb">${esc(l)}</span>${[[a,L('przed','before'),.45],[z,L('po','after'),1]].map(([v,t,o])=>`<span class="sw-t">${t}</span><span class="tr"><span class="fl" style="width:${pct(v,k)}%;background:${c};opacity:${o};display:block"></span></span><span class="v">${pct(v,k)}%</span>`).join('')}</div>`;
    const w=g.P===g.O?'':g.P>g.O?'P':'O';
    return `<div class="swingbox"><h4>${L('Przed debatą i po niej','Before and after the debate')}</h4>${row('P',L('Za tezą','For the motion'),'var(--P)')}${row('U',L('Bez zdania','Undecided'),'#8b877c')}${row('O',L('Przeciw tezie','Against the motion'),'var(--O)')}
      <p>${w?`${L('Więcej osób przekonała drużyna','More people were won over by')} <b>${esc(teamName(d,w))}</b>. `:L('Obie strony zyskały tyle samo. ','Both sides gained equally. ')}${L('Zmiana w punktach procentowych','Change in percentage points')}: ${L('za','for')} ${s(g.P)}, ${L('przeciw','against')} ${s(g.O)}.</p>${tot(a)!==tot(z)?`<p class="small muted">${L('Liczba głosów','Votes')}: ${tot(a)} → ${tot(z)}</p>`:''}</div>`;
  }

  /* ---------- telefon ---------- */
  function useGuest(room){
    guest=room; document.body.classList.add('is-guest'); save=()=>{};   // telefon nie zmienia zapisanych debat ani ustawień
    const el=document.createElement('div'); el.id='guest'; document.body.append(el); let sig='', msg='';
    const draw=()=>{
      const r=room.round, st=room.status, lg=(room.state||{}).lang; if(lg==='pl'||lg==='en') S.settings.lang=lg;
      const now=JSON.stringify([r,st,lg,msg]); if(now===sig) return; sig=now; document.documentElement.lang=lang();
      const over=['ended','kicked','left','replaced'].includes(st); let b;
      if(over) b=`<h1>${st==='replaced'?esc(KR.errorText('replaced',lang())):L('Pokój jest zamknięty','The room is closed')}</h1>`;
      else if(r&&r.open&&!r.voted) b=`<p class="muted">${r.meta.k==='before'?L('Przed debatą: czy zgadzasz się z tezą?','Before the debate: do you agree with the motion?'):L('Po debacie: czy zgadzasz się z tezą?','After the debate: do you agree with the motion?')}</p><h1>„${esc(r.question)}”</h1><div class="g-list">${r.options.map(o=>`<button class="btn lg ${o.id==='P'||o.id==='O'?o.id:''}" data-v="${esc(o.id)}">${esc(o.text)}</button>`).join('')}</div><p class="small muted">${L('Głos jest anonimowy i nie można go zmienić.','Your vote is anonymous and cannot be changed.')}</p>`;
      else if(r&&r.open) b=`<h1>${L('Głos oddany','Vote cast')}</h1><p>${L('Dziękujemy. Słuchaj argumentów obu stron.','Thank you. Listen to the arguments of both sides.')}</p>`;
      else b=`<h1>${L('Publiczność','Audience')}</h1><p>${L('Głosowanie pojawi się tutaj, gdy uruchomi je osoba prowadząca. Teraz słuchaj debaty.','Voting appears here when the host starts it. For now, listen to the debate.')}</p>`;
      el.innerHTML=`<header><span class="logo">DEBATA<b>!</b></span></header><main>${st==='reconnecting'?`<p class="notice bad" role="status">${L('Brak połączenia, łączę ponownie…','Connection lost, reconnecting…')}</p>`:''}${msg?`<p class="notice bad" role="alert">${esc(msg)}</p>`:''}${b}</main><footer><button class="btn sm ghost" data-leave>${over?L('Wróć do aplikacji','Back to the app'):L('Wyjdź z pokoju','Leave the room')}</button><a href="https://cappysoft.pl" target="_blank" rel="noopener">© 2026 CappySoft.pl</a></footer>`;
    };
    el.addEventListener('click',async e=>{ const v=e.target.closest('[data-v]');
      if(v){ el.querySelectorAll('[data-v]').forEach(x=>x.disabled=true); msg=''; try{ await room.vote(v.dataset.v); }catch(x){ msg=KR.errorText(x,lang()); } sig=''; draw(); }
      else if(e.target.closest('[data-leave]')){ try{ room.leave(); }catch(x){} history.replaceState(null,'',location.pathname+location.search); location.reload(); } });
    room.on('state round status end',draw); draw();
  }
  async function boot(){
    if(problem()) return;
    try{ const h=await KR.resumeHost(opts()); if(h){ useHost(h); render(); return; } const g=await KR.resumeJoin(opts()); if(g) return useGuest(g); }catch(e){ err(e); }
    if(KR.parseJoin(location.hash)) showJoin();
  }
  Object.assign(A,{ roomOpen:open, roomCode:showCode, roomJoin:showJoin, roomAsk:ds=>ask(ds.k), roomClose:()=>host&&host.closeRound(), roomCancel:()=>{ if(host) host.clearRound(); render(); } });
  return { panel, swing, sync, chip, boot, get host(){ return host; }, get guest(){ return guest; } };
})();
