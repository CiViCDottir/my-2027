const NAMES=['targets','meals','workouts','body','plan','modules','tasks','classes','habits','ticks','txns','budgets','goals','vision','routine','saved','daily','lifts'];
const S=Object.fromEntries(NAMES.map(n=>[n,new Map])),ready={},edit={},chains={};
let db=null,uid=null,mode='loading';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0,iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const today=()=>iso(new Date),ago=n=>{const d=new Date;d.setDate(d.getDate()-n);return d},nice=s=>new Date(s+'T12:00').toLocaleDateString('en-ZA',{day:'numeric',month:'short'});
const R=n=>'R '+Math.round(n).toLocaleString('en-ZA');
const list=n=>[...S[n]].map(([id,v])=>({...v,id}));
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
function toast(t){const m=$('#msg');m.textContent=t;m.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>m.hidden=true,3500)}
function canWrite(n){if(mode==='local'||ready[n])return true;toast('Still loading your entries. Try again in a moment.');return false}
function write(n,id,val){
 if(!canWrite(n))return false;
 const old=S[n].get(id);val?S[n].set(id,val):S[n].delete(id);
 if(mode==='local'){if(!saveLocal()){old?S[n].set(id,old):S[n].delete(id);toast('Browser storage is full. Try a smaller picture.');return false}noteChange(n+'~'+id)}
 render();
 if(db){const ref=db.collection(`data/users/${uid}/${n}/items`).doc(id);
  chains[n+id]=(chains[n+id]||Promise.resolve()).then(()=>val?ref.set(val):ref.delete()).catch(()=>toast('That did not save. Check your connection and try again.'))}
 return true}
// ----- Saving, and remembering what still needs to be synced -----
function saveLocal(){try{localStorage.setItem('my2027',JSON.stringify(Object.fromEntries(NAMES.map(k=>[k,[...S[k]]]))));return true}catch{return false}}
function pendingChanges(){try{return JSON.parse(localStorage.getItem('my2027-pending')||'{}')}catch{return{}}}
function savePending(p){try{localStorage.setItem('my2027-pending',JSON.stringify(p))}catch{}}
function noteChange(key){const p=pendingChanges();p[key]=Date.now();savePending(p);dispatchEvent(new Event('my2027-change'))}
function clearPending(key,time){const p=pendingChanges();if(p[key]===time){delete p[key];savePending(p)}}
const acts=(n,id)=>`<button class="ghost" data-edit="${n}" data-id="${esc(id)}">Edit</button><button class="ghost" data-del="${n}" data-id="${esc(id)}">Delete</button>`;
const empty=t=>`<p class="mute small">${t}</p>`;
const row=(main,sub,extra='')=>`<div class="row"><div class="grow">${main}<div class="small mute">${sub}</div></div>${extra}</div>`;
function ring(label,val,goal,col){const pct=goal?Math.min(val/goal,1):0,L=264;
 return `<div><svg viewBox="0 0 100 100" role="img" aria-label="${label} ${Math.round(val)} of ${goal||'no target'}"><circle cx="50" cy="50" r="42" fill="none" stroke="var(--line)" stroke-width="8"/>${pct?`<circle cx="50" cy="50" r="42" fill="none" stroke="var(${col})" stroke-width="8" stroke-linecap="round" stroke-dasharray="${pct*L} ${L}" transform="rotate(-90 50 50)"/>`:''}<text x="50" y="56" text-anchor="middle" fill="var(--ink)" font-size="19" font-weight="700">${Math.round(val)}</text></svg><div class="small"><b>${label}</b><br><span class="mute">${goal?'of '+goal:'set target'}</span></div></div>`}
function nutrition(d,ringsEl,burnEl){const t=S.targets.get('main')||{},m=list('meals').filter(x=>x.date===d),sum=k=>m.reduce((a,x)=>a+num(x[k]),0),burn=list('workouts').filter(x=>x.date===d).reduce((a,x)=>a+num(x.burn),0);
 $(ringsEl).innerHTML=ring('Calories',sum('kcal'),num(t.kcal),'--teal')+ring('Protein g',sum('p'),num(t.p),'--plum')+ring('Carbs g',sum('c'),num(t.c),'--gold')+ring('Fat g',sum('f'),num(t.f),'--sage');
 $(burnEl).textContent=`Eaten ${Math.round(sum('kcal'))} kcal · burned in workouts ${burn} kcal · net ${Math.round(sum('kcal'))-burn} kcal`}
const done=(d,h)=>!!S.ticks.get(d)?.done?.[h];
const tickBtn=(d,h,name)=>`<button class="tick" data-tick="${esc(h)}" data-d="${d}" aria-pressed="${done(d,h)}" aria-label="${esc(name)}, ${nice(d)}">✓</button>`;
const CATS=['Health & Fitness','Studying & Career','Self-Care & Beauty','Home & Organisation','Lifestyle & Relationships'];
const grouped=hs=>[...CATS,'Not sorted yet'].map(c=>[c,hs.filter(h=>(CATS.includes(h.cat)?h.cat:'Not sorted yet')===c)]).filter(([c,x])=>x.length||CATS.includes(c));
function streak(h){let n=0,i=done(today(),h)?0:1;while(done(iso(ago(i)),h)){n++;i++}return n}
function lineChart(pts){if(!pts.length)return empty('Log your weight to see the trend.');
 const v=pts.map(p=>num(p.kg)),lo=Math.min(...v)-1,hi=Math.max(...v)+1,x=i=>pts.length>1?10+i*280/(pts.length-1):150,y=k=>90-(k-lo)/(hi-lo)*75;
 return `<svg viewBox="0 0 300 100" width="100%" role="img" aria-label="Weight trend"><polyline fill="none" stroke="var(--plum)" stroke-width="2.5" points="${v.map((k,i)=>x(i)+','+y(k)).join(' ')}"/>${v.map((k,i)=>`<circle cx="${x(i)}" cy="${y(k)}" r="3" fill="var(--plum)"/>`).join('')}</svg>`}
function moduleStats(){return list('modules').map(m=>{const g=list('tasks').filter(t=>t.module===m.id&&t.mark!==''&&t.mark!=null);const w=g.reduce((a,t)=>a+num(t.weight),0);
 const avg=!g.length?null:w?g.reduce((a,t)=>a+num(t.mark)*num(t.weight),0)/w:g.reduce((a,t)=>a+num(t.mark),0)/g.length;return{...m,avg,w}})}
const modName=id=>S.modules.get(id)?.name||'General';
const due=t=>{const d=Math.round((new Date(t.due+'T12:00')-new Date(today()+'T12:00'))/864e5);return d<0?`${-d} days ago`:d===0?'today':d===1?'tomorrow':`in ${d} days`};
const AR={};let drag=null;
// positions are percentages of the board width, so the layout matches on every screen
function placeAll(pins){const ar=p=>p.asset||p.url?AR[p.id]||.8:1.5,W=32;
 const floor=Math.max(0,...pins.filter(p=>p.x!=null).map(p=>p.y+p.w/ar(p))),cols=[floor,floor,floor];
 return pins.map((p,i)=>{if(p.x!=null)return{p,x:p.x,y:p.y,w:p.w,z:p.z||1,ar:ar(p)};
  const c=cols.indexOf(Math.min(...cols)),y=cols[c]+1;cols[c]=y+W/ar(p)-1.5;return{p,x:1+c*32.7,y,w:W+1,z:i+1,ar:ar(p)}})}
const savePin=(id,patch)=>{const v=S.vision.get(id);if(v)write('vision',id,{...v,...patch})};
const topZ=()=>Math.max(0,...list('vision').map(p=>p.z||0),S.vision.size)+1;
function render(){
 const td=today(),wd=(new Date().getDay()+6)%7,plan=list('routine');
 $('#routine').innerHTML=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((d,i)=>`<div class="card${i===wd?' now':''}"><h3>${d}${i===wd?' <span class="small mute">today</span>':''}</h3>${plan.filter(r=>+r.day===i).map(r=>{const date=iso(ago(wd-i)),logged=S.workouts.has(`r-${r.id}-${date}`);
  return `<div class="row"><div class="grow"><b>${esc(r.name)}</b><div class="small mute">${esc(r.type)}${num(r.mins)?` · ${num(r.mins)} min`:''}<br>${esc(r.notes).replace(/\n/g,'<br>')}</div><div class="acts">${i<=wd&&r.type!=='Rest'?(logged?'<span class="small">✓ Done</span>':`<button type="button" data-log="${esc(r.id)}" data-d="${date}">Mark done</button>`):''}${acts('routine',r.id)}</div></div></div>`}).join('')||empty('Nothing planned.')}<button type="button" class="ghost" data-plan="${i}">+ Add</button></div>`).join('');
 const left=Math.ceil((new Date(2027,0,1)-new Date)/864e5);
 $('#count').textContent=left>0?`${left} ${left===1?'day':'days'} until 2027`:new Date().toLocaleDateString('en-ZA',{weekday:'long',day:'numeric',month:'long'});
 nutrition(td,'#hRings','#hBurn');const day=$('#day').value||td;nutrition(day,'#rings','#burn');
 const habits=list('habits');
 const week=[0,1,2,3,4,5,6].map(i=>iso(ago(i))),rate=hs=>hs.length?Math.round(hs.reduce((a,h)=>a+week.filter(d=>done(d,h.id)).length,0)/(hs.length*7)*100):0;
 const stat=(v,l)=>`<div><div class="big">${v}</div><div class="small mute">${l}</div></div>`;
 $('#hHabits').innerHTML=habits.length?`<div class="stats">${stat(`${habits.filter(h=>done(td,h.id)).length}/${habits.length}`,'done today')}${stat(rate(habits)+'%','last 7 days')}${stat(Math.max(...habits.map(h=>streak(h.id))),'best streak')}</div>`+grouped(habits).filter(([,x])=>x.length).map(([c,x])=>`<div class="small">${esc(c)} <span class="mute">${rate(x)}%</span><div class="bar"><i style="width:${rate(x)}%"></i></div></div>`).join('<div style="height:8px"></div>')+'<p class="small"><a href="#habits">Tick off today\'s habits</a></p>':empty('No habits yet. <a href="#habits">Add your first one</a>.');
 const tasks=list('tasks').sort((a,b)=>a.due.localeCompare(b.due)),open=tasks.filter(t=>t.mark===''||t.mark==null);
 $('#hDue').innerHTML=open.length?open.slice(0,4).map(t=>row(esc(t.title),`${esc(modName(t.module))} · ${nice(t.due)}, ${due(t)}`)).join(''):empty('Nothing due. <a href="#honours">Add an assessment</a>.');
 $('#tasks').innerHTML=tasks.length?tasks.map(t=>row(esc(t.title),`${esc(t.type)} · ${esc(modName(t.module))} · ${nice(t.due)}, ${due(t)}${t.weight?` · ${esc(t.weight)}% weight`:''}`,(t.mark!==''&&t.mark!=null?`<b>${esc(t.mark)}%</b>`:'')+acts('tasks',t.id))).join(''):empty('Assignments, tests, exams and projects will line up here by date.');
 const ms=moduleStats(),marked=ms.filter(m=>m.avg!=null);
 $('#avg').innerHTML=(marked.length?`<div class="big">${(marked.reduce((a,m)=>a+m.avg,0)/marked.length).toFixed(1)}%</div><div class="small mute">Average across modules with marks</div>`:'')+(ms.length?ms.map(m=>row(esc(m.name),(m.avg==null?'No marks yet':`${m.avg.toFixed(1)}% so far${m.w?`, on ${m.w}% of the module`:''}`)+(m.target?` · target ${esc(m.target)}%`:'')+neededText(m)+`<div class="bar"><i style="width:${Math.min(m.avg||0,100)}%;background:var(${m.avg!=null&&m.avg<num(m.target)?'--gold':'--sage'})"></i></div>`,acts('modules',m.id))).join(''):empty('Add your modules first, then classes and assessments.'));
 $$('.mods').forEach(s=>{const v=s.value;s.innerHTML='<option value="">General</option>'+list('modules').map(m=>`<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('');s.value=v});
 const cls=list('classes').sort((a,b)=>a.day-b.day||a.time.localeCompare(b.time)),DN=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
 $('#timetable').innerHTML=cls.length?cls.map(c=>row(`${DN[num(c.day)]} ${esc(c.time)} · ${esc(modName(c.module))}`,esc(c.venue),acts('classes',c.id))).join(''):empty('Your weekly classes will show here.');
 const tc=cls.filter(c=>num(c.day)===new Date().getDay());
 $('#hClass').innerHTML=tc.length?tc.map(c=>row(`${esc(c.time)} · ${esc(modName(c.module))}`,esc(c.venue))).join(''):empty('No classes today.');
 const ml=list('meals').filter(x=>x.date===day);
 $('#meals').innerHTML=ml.length?ml.map(m=>row(esc(m.food),`${esc(m.meal)} · ${num(m.kcal)} kcal · P ${num(m.p)} C ${num(m.c)} F ${num(m.f)}`,acts('meals',m.id))).join(''):empty('Nothing logged for this day. New meals save to the day shown above.');
 renderExtras(day);
 const usual=list('saved').sort((a,b)=>a.food.localeCompare(b.food));
 $('#usual').innerHTML=usual.length?'<p class="small mute">Usual meals: tap to add to this day</p><div class="chips">'+usual.map(u=>`<span class="chip"><button type="button" data-usual="${esc(u.id)}">+ ${esc(u.food)} · ${num(u.kcal)} kcal</button><button type="button" data-del="saved" data-id="${esc(u.id)}" aria-label="Remove ${esc(u.food)} from usual meals">×</button></span>`).join('')+'</div>':'';
 const wk=list('workouts').sort((a,b)=>b.date.localeCompare(a.date));
 $('#workouts').innerHTML=wk.length?wk.slice(0,6).map(w=>row(esc(w.name),`${nice(w.date)} · ${esc(w.type)} · ${num(w.mins)} min · ${num(w.burn)} kcal<br>${esc(w.notes).replace(/\n/g,'<br>')}`,acts('workouts',w.id))).join(''):empty('Your latest six workouts show here.');
 const last=[6,5,4,3,2,1,0].map(i=>{const d=iso(ago(i));return{d,k:list('meals').filter(m=>m.date===d).reduce((a,m)=>a+num(m.kcal),0)}}),goal=num(S.targets.get('main')?.kcal),mx=Math.max(goal,...last.map(x=>x.k),1)*1.15;
 $('#week').innerHTML=`<svg viewBox="0 0 300 130" width="100%" role="img" aria-label="Calories eaten over the last seven days">${last.map((x,i)=>{const h=x.k/mx*95;return `<rect x="${i*43+8}" y="${105-h}" width="28" height="${h}" rx="4" fill="var(--teal)"/><text x="${i*43+22}" y="${100-h}" text-anchor="middle" font-size="9" fill="var(--mute)">${x.k?Math.round(x.k):''}</text><text x="${i*43+22}" y="121" text-anchor="middle" font-size="10" fill="var(--mute)">${new Date(x.d+'T12:00').toLocaleDateString('en-ZA',{weekday:'short'})}</text>`}).join('')}${goal?`<line x1="0" x2="300" y1="${105-goal/mx*95}" y2="${105-goal/mx*95}" stroke="var(--gold)" stroke-dasharray="4 4"/>`:''}</svg>`+(goal?'<p class="small mute">Dashed line: your calorie target.</p>':'');
 const bw=list('body').sort((a,b)=>a.date.localeCompare(b.date));
 $('#weight').innerHTML=lineChart(bw.slice(-30))+bw.slice(-3).reverse().map(b=>row(`${num(b.kg)} kg`,nice(b.date),acts('body',b.id))).join('');
 $$('#plan input').forEach(i=>{if(i!==document.activeElement)i.value=S.plan.get(i.dataset.d)?.[i.dataset.m]||''});
 const days=[6,5,4,3,2,1,0].map(i=>iso(ago(i)));
 $('#habitGrid').innerHTML=grouped(habits).map(([c,x])=>`<div class="card"><h3>${esc(c)}</h3>${x.map(h=>`<div class="habit"><div class="row"><div class="grow">${esc(h.name)}<div class="small mute">${streak(h.id)} day streak</div></div>${acts('habits',h.id)}</div><div class="week">${days.map(d=>`<span class="small mute">${new Date(d+'T12:00').toLocaleDateString('en-ZA',{weekday:'narrow'})}${tickBtn(d,h.id,h.name)}</span>`).join('')}</div></div>`).join('')||empty('Nothing here yet.')}${CATS.includes(c)?`<button type="button" class="ghost" data-add="${esc(c)}">+ Add habit</button>`:''}</div>`).join('');
 const yr=Math.max(2027,new Date().getFullYear()),first=new Date(yr,0,1),cells=[];
 for(let i=0;i<(first.getDay()+6)%7;i++)cells.push('<i style="visibility:hidden"></i>');
 for(const d=new Date(first);d.getFullYear()===yr;d.setDate(d.getDate()+1)){const k=iso(d),n=habits.filter(h=>done(k,h.id)).length;cells.push(`<i ${n?`class="l" style="opacity:${.3+.7*n/habits.length}"`:''} title="${nice(k)}: ${n} done"></i>`)}
 $('#heat').innerHTML=cells.join('');$('#heatNote').textContent=`${yr}: each square is a day, and it fills in as you tick more habits.`;
 const mo=$('#month').value||td.slice(0,7),tx=list('txns').sort((a,b)=>b.date.localeCompare(a.date));
 const tot=(m,t)=>tx.filter(x=>x.date.startsWith(m)&&x.type===t).reduce((a,x)=>a+num(x.amt),0);
 const sumHtml=m=>`<div class="rings" style="grid-template-columns:repeat(2,1fr);text-align:left">${[['In',tot(m,'Income')],['Spent',tot(m,'Expense')],['Saved',tot(m,'Savings')],['Left',tot(m,'Income')-tot(m,'Expense')-tot(m,'Savings')]].map(([l,v])=>`<div><div class="small mute">${l}</div><div class="big" style="font-size:1.7rem;${v<0?'color:var(--bad)':''}">${R(v)}</div></div>`).join('')}</div>`;
 $('#summary').innerHTML=sumHtml(mo);$('#hMoney').innerHTML=sumHtml(td.slice(0,7));
 const mt=tx.filter(x=>x.date.startsWith(mo));
 $('#txns').innerHTML=mt.length?mt.map(x=>row(`${esc(x.cat)} · ${R(num(x.amt))}`,`${esc(x.type)} · ${nice(x.date)} ${esc(x.note)}`,acts('txns',x.id))).join(''):empty('No transactions this month.');
 const spent=c=>mt.filter(x=>x.type==='Expense'&&x.cat.trim().toLowerCase()===c.trim().toLowerCase()).reduce((a,x)=>a+num(x.amt),0);
 const bar=(v,max,col)=>`<div class="bar"><i style="width:${Math.min(v/(max||1)*100,100)}%;background:var(${col})"></i></div>`;
 $('#budgets').innerHTML=list('budgets').map(b=>{const s=spent(b.cat),o=s>num(b.limit);return row(esc(b.cat),`${R(s)} of ${R(num(b.limit))}${o?' · over budget':''}`+bar(s,num(b.limit),o?'--bad':'--teal'),acts('budgets',b.id))}).join('')||empty('Set a limit per category to see how you are pacing.');
 $('#goals').innerHTML=list('goals').map(g=>row(esc(g.name),`${R(num(g.saved))} of ${R(num(g.target))} · ${Math.round(num(g.saved)/num(g.target)*100)}%`+bar(num(g.saved),num(g.target),'--gold'),acts('goals',g.id))).join('')||empty('A trip, a laptop, an emergency fund.');
 const pins=list('vision').sort((a,b)=>a.at-b.at),img=p=>`<img data-id="${esc(p.id)}" src="${p.url?esc(p.url):'/_blob/'+encodeURIComponent(p.asset)}" alt="${esc(p.text)||'Vision board picture'}">`;
 const tilt=[-2.2,1.6,-1,2.4,-1.7,1],ink=['#6d1f2b','#3f4f28','#7a4526'];
 const layout=placeAll(pins),H=Math.max(40,...layout.map(q=>q.y+q.w/q.ar))+2;
 const collage=edit=>`<div class="collage" data-h="${H}" style="aspect-ratio:100/${H}">${layout.map(({p,x,y,w,z,ar},i)=>{const pic=p.asset||p.url;return `<figure class="piece" ${edit?`tabindex="0" data-pin="${esc(p.id)}"`:''} style="--r:${tilt[i%6]}deg;--c:${ink[i%3]};left:${x}%;top:${y/H*100}%;width:${w}%;aspect-ratio:${ar};z-index:${z}">${pic?img(p)+(p.text?`<figcaption>${esc(p.text)}</figcaption>`:''):`<q>${esc(p.text)}</q>`}${edit?`<button type="button" data-del="vision" data-id="${esc(p.id)}" aria-label="Remove">×</button><span class="grip" aria-hidden="true">⤡</span>`:''}</figure>`}).join('')}</div>`;
 if(!drag){
 $('#board').innerHTML=pins.length?collage(true):empty('Your board is empty. Pin a picture or a few words.');
 $('#hVision').innerHTML=pins.length?collage(false):empty('<a href="#vision">Start your vision board</a> and it will show up here.');}
}
const MEALS=['Breakfast','Lunch','Dinner','Snacks'],WD=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
$('#plan').innerHTML=`<tr><th>Day</th>${MEALS.map(m=>`<th>${m}</th>`).join('')}</tr>`+WD.map(d=>`<tr><th>${d}</th>${MEALS.map(m=>`<td><input id="pl-${d}-${m}" data-d="${d}" data-m="${m}" aria-label="${d} ${m}"></td>`).join('')}</tr>`).join('');
$('#plan').addEventListener('change',e=>{const {d,m}=e.target.dataset;if(!write('plan',d,{...S.plan.get(d),[m]:e.target.value}))e.target.value=''});
const isDark=()=>{const t=document.documentElement.dataset.theme;return t?t==='dark':matchMedia('(prefers-color-scheme:dark)').matches};
const themeLabel=()=>$('#theme').textContent=isDark()?'☀ Light mode':'☾ Dark mode';
try{const t=localStorage.getItem('theme');if(t)document.documentElement.dataset.theme=t}catch{}
$('#theme').onclick=()=>{const t=isDark()?'light':'dark';document.documentElement.dataset.theme=t;try{localStorage.setItem('theme',t)}catch{}themeLabel()};
new MutationObserver(themeLabel).observe(document.documentElement,{attributeFilter:['data-theme']});themeLabel();
const dates=()=>{['#w3','#b1','#x4','#l2'].forEach(s=>{if(!$(s).value)$(s).value=today()})};
$('#day').value=today();$('#month').value=today().slice(0,7);dates();
$('#day').onchange=$('#month').onchange=render;
function reset(f){delete edit[f.dataset.f];f.reset();dates();if(f.dataset.f==='habits')$('#habitBox').close();if(f.dataset.f==='routine')$('#routineBox').close()}
function openHabit(cat){$('#habitTitle').textContent=edit.habits?'Edit habit':'Add a habit';if(cat)$('#h2').value=cat;$('#habitBox').showModal()}
let relayout;document.addEventListener('load',e=>{const i=e.target,id=i.dataset?.id;if(i.tagName!=='IMG'||!id||!i.naturalHeight)return;const r=i.naturalWidth/i.naturalHeight;if(AR[id]!==r){AR[id]=r;clearTimeout(relayout);relayout=setTimeout(render,60)}},true);

$('#boardEdit').onclick=()=>{if(!canWrite('vision'))return;const on=!$('#board').classList.contains('editing');
 // freeze the current layout so moving one piece leaves the others where they are
 if(on)placeAll(list('vision').sort((a,b)=>a.at-b.at)).forEach(({p,x,y,w,z})=>{if(p.x==null)savePin(p.id,{x,y,w,z})});
 $('#board').classList.toggle('editing',on);const b=$('#boardEdit');b.textContent=on?'Done':'Arrange';b.setAttribute('aria-pressed',on);$('#boardHelp').hidden=$('#boardReset').hidden=!on};
$('#boardReset').onclick=()=>list('vision').forEach(p=>{const {id,x,y,w,z,...rest}=p;write('vision',id,rest)});
$('#board').addEventListener('pointerdown',e=>{const el=e.target.closest('[data-pin]');if(!el||!$('#board').classList.contains('editing')||e.target.closest('button'))return;
 const v=S.vision.get(el.dataset.pin),box=el.parentElement,H=+box.dataset.h;if(!v||v.x==null)return;e.preventDefault();el.setPointerCapture(e.pointerId);
 const z=topZ();el.style.zIndex=z;drag={el,id:el.dataset.pin,box,H,sx:e.clientX,sy:e.clientY,x:v.x,y:v.y,w:v.w,z,size:!!e.target.closest('.grip'),patch:{z}}});
$('#board').addEventListener('pointermove',e=>{if(!drag)return;const {el,box,H,size}=drag,k=100/box.clientWidth,dx=(e.clientX-drag.sx)*k,dy=(e.clientY-drag.sy)*k;
 if(size){const w=Math.min(100-drag.x,Math.max(12,drag.w+dx));el.style.width=w+'%';drag.patch.w=w}
 else{const x=Math.min(100-drag.w*.5,Math.max(-drag.w*.5,drag.x+dx)),y=Math.max(0,drag.y+dy);el.style.left=x+'%';el.style.top=y/H*100+'%';Object.assign(drag.patch,{x,y})}});
const drop=()=>{if(!drag)return;const {id,patch}=drag;drag=null;savePin(id,patch)};
$('#board').addEventListener('pointerup',drop);$('#board').addEventListener('pointercancel',drop);
$('#board').addEventListener('keydown',e=>{const el=e.target.closest('[data-pin]'),m={ArrowLeft:[-2,0],ArrowRight:[2,0],ArrowUp:[0,-2],ArrowDown:[0,2]}[e.key];if(!el||!m||!$('#board').classList.contains('editing'))return;e.preventDefault();
 const id=el.dataset.pin,v=S.vision.get(id);savePin(id,{x:v.x+m[0],y:Math.max(0,v.y+m[1])});$(`[data-pin="${id}"]`)?.focus()});
function openRoutine(day){$('#routineTitle').textContent=edit.routine?'Edit workout':'Add to my week';if(day!=null&&day!=='')$('#r1').value=day;$('#routineBox').showModal()}
$('#routineClose').onclick=()=>reset($('form[data-f=routine]'));
$('#routineBox').addEventListener('cancel',e=>{e.preventDefault();reset($('form[data-f=routine]'))});
$('#habitClose').onclick=()=>reset($('form[data-f=habits]'));
$('#habitBox').addEventListener('cancel',e=>{e.preventDefault();reset($('form[data-f=habits]'))});
document.addEventListener('submit',async e=>{e.preventDefault();const f=e.target,n=f.dataset.f,v=Object.fromEntries(new FormData(f));let id=edit[n]||newId();
 if(n==='targets'){if(write(n,'main',v))toast('Targets saved');return}
 if(n==='meals')v.date=edit[n]?S.meals.get(id)?.date||$('#day').value:$('#day').value||today();
 if(n==='meals'){const keep=v.keep;delete v.keep;
  if(keep){const {date,...meal}=v,old=list('saved').find(u=>u.food.trim().toLowerCase()===meal.food.trim().toLowerCase());write('saved',old?.id||newId(),meal)}}
 if(n==='body')id=edit[n]||v.date;
 if(n==='budgets'&&!edit[n])id=list(n).find(b=>b.cat.toLowerCase()===v.cat.toLowerCase())?.id||id;
 if(n==='vision'){const file=$('#pic').files[0];if(!file&&!v.text.trim())return toast('Add a picture or some words first.');
  if(!canWrite(n))return;v.at=Date.now();const b=f.querySelector('button');
  if(file){b.disabled=true;try{const bmp=await createImageBitmap(file),k=Math.min(1,1400/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');c.width=bmp.width*k;c.height=bmp.height*k;c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));
    v.url=c.toDataURL('image/jpeg',.8)}
   catch{b.disabled=false;return toast('That picture did not upload. Try a JPG or PNG.')}b.disabled=false}}
 if(write(n,id,v)){reset(f);toast('Saved')}});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.add!==undefined){delete edit.habits;$('form[data-f=habits]').reset();openHabit(b.dataset.add)}
 if(b.dataset.plan!==undefined){delete edit.routine;$('form[data-f=routine]').reset();openRoutine(b.dataset.plan)}
 if(b.dataset.log){const r=S.routine.get(b.dataset.log),d=b.dataset.d;if(r&&write('workouts',`r-${b.dataset.log}-${d}`,{name:r.name,type:r.type,date:d,mins:r.mins,burn:'',notes:r.notes}))toast('Added to your workout log. Tap Edit there to add calories burned.')}
 if(b.dataset.usual){const u=S.saved.get(b.dataset.usual);if(u&&write('meals',newId(),{...u,date:$('#day').value||today()}))toast(`${u.food} added`)}
 if(b.dataset.tick){const d=b.dataset.d,h=b.dataset.tick,cur={...(S.ticks.get(d)?.done||{})};cur[h]=!cur[h];write('ticks',d,{done:cur})}
 if(b.dataset.edit){const n=b.dataset.edit,f=$(`form[data-f="${n}"]`),v=S[n].get(b.dataset.id);if(!v)return;edit[n]=b.dataset.id;for(const el of f.elements)if(el.name&&el.name in v)el.value=v[el.name];n==='habits'?openHabit():n==='routine'?openRoutine():f.scrollIntoView({block:'center'});toast('Editing. Change what you need, then save.')}
 if(b.dataset.del){if(b.dataset.sure){const n=b.dataset.del,id=b.dataset.id;if(write(n,id,null)){if(edit[n]===id)reset($(`form[data-f="${n}"]`));}}
  else{b.dataset.sure=1;const t=b.textContent;b.textContent='Tap again';setTimeout(()=>{delete b.dataset.sure;b.textContent=t},3000)}}});
function route(){const p=$(`[data-page="${location.hash.slice(1)}"]`)?location.hash.slice(1):'home';$$('[data-page]').forEach(s=>s.hidden=s.dataset.page!==p);$$('#nav a').forEach(a=>a.hash==='#'+p?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));scrollTo(0,0)}
addEventListener('hashchange',route);route();
let filled=false;function fillTargets(){const t=S.targets.get('main');if(!t||filled)return;filled=true;for(const el of $('[data-f=targets]').elements)if(el.name&&!el.value)el.value=t[el.name]||''}
// Entries are stored in this browser's localStorage
try{const saved=JSON.parse(localStorage.getItem('my2027')||'{}');NAMES.forEach(n=>S[n]=new Map(saved[n]||[]))}catch{}
mode='local';$('#status').textContent='Saved in this browser';fillTargets();render();

// ----- Backup: export and import -----
function backupNote() {
  const last = localStorage.getItem('my2027-backup');
  $('#backupNote').textContent = last ? `Last backup: ${nice(last)}` : 'No backup yet.';
}

$('#exportBtn').onclick = () => {
  const data = Object.fromEntries(NAMES.map(n => [n, [...S[n]]]));
  const file = new Blob([JSON.stringify({ app: 'my2027', data })], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = `my-2027-backup-${today()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  localStorage.setItem('my2027-backup', today());
  backupNote();
};

$('#importFile').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const { app, data } = JSON.parse(await file.text());
    if (app !== 'my2027') throw new Error('Not a backup');
    const next = NAMES.map(n => [n, new Map(data[n] || [])]);
    if (!confirm('Replace everything here with this backup?')) return;
    localStorage.setItem('my2027', JSON.stringify(Object.fromEntries(next.map(([n, m]) => [n, [...m]]))));
    // so that syncing sends the backup to your account, including what it removes
    const pending = pendingChanges(), now = Date.now();
    next.forEach(([n, m]) => [...S[n].keys(), ...m.keys()].forEach(id => pending[`${n}~${id}`] = now));
    savePending(pending);
    location.reload();
  } catch {
    toast('Could not import that file. Choose a My 2027 backup.');
  }
};

backupNote();

// ----- Mark needed to reach a module's target -----
function neededText(m) {
  const target = num(m.target);
  if (!target) return '';
  const left = 100 - m.w;                        // weight still to be marked
  const earned = m.w ? (m.avg * m.w) / 100 : 0;  // points already in the bag
  if (m.w > 100) return '<br>Weights add up to more than 100%. Check your assessments.';
  if (left === 0) return `<br><b>${earned >= target ? 'Target reached' : 'Target missed'}: final mark ${earned.toFixed(1)}%</b>`;
  const need = ((target - earned) / left) * 100;
  if (need <= 0) return '<br><b>Target secured</b>';
  if (need > 100) return `<br><b>Target out of reach. Best possible: ${(earned + left).toFixed(1)}%</b>`;
  return `<br><b>Need ${need.toFixed(1)}% on the remaining ${left}%</b>`;
}

// ----- Offline support for the installed app -----
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {}); // not available when opened as a file

// ----- Water, sleep and strength -----
function weekBars(key, goal) {
  return '<div class="minibars">' + [6,5,4,3,2,1,0].map(i => {
    const d = iso(ago(i)), v = num(S.daily.get(d)?.[key]);
    const day = new Date(d + 'T12:00').toLocaleDateString('en-ZA', { weekday: 'narrow' });
    return `<div><span>${v || ''}</span><i style="height:${Math.min(v / goal, 1) * 60}px"></i><span class="mute">${day}</span></div>`;
  }).join('') + '</div>';
}

function renderExtras(day) {
  const t = S.targets.get('main') || {}, water = num(t.water) || 8, sleep = num(t.sleep) || 8;
  $('#waterNow').textContent = `${num(S.daily.get(day)?.water)} / ${water}`;
  $('#waterWeek').innerHTML = weekBars('water', water);
  if (document.activeElement !== $('#sleep')) $('#sleep').value = S.daily.get(day)?.sleep ?? '';
  $('#sleepWeek').innerHTML = weekBars('sleep', sleep) + `<p class="small mute">Last 7 days. Goal: ${sleep} hours.</p>`;
  renderLifts();
}

function renderLifts() {
  const lifts = list('lifts').sort((a, b) => a.date.localeCompare(b.date));
  const key = l => l.exercise.trim().toLowerCase();
  const names = [...new Map(lifts.map(l => [key(l), l.exercise.trim()])).entries()];
  const pick = $('#liftPick');
  const chosen = names.some(([k]) => k === pick.value) ? pick.value : (lifts.length ? key(lifts.at(-1)) : '');
  pick.innerHTML = names.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('');
  pick.value = chosen;
  $('#exercises').innerHTML = names.map(([, n]) => `<option value="${esc(n)}">`).join('');
  const mine = lifts.filter(l => key(l) === chosen);
  if (!mine.length) { $('#liftChart').innerHTML = empty('Log a lift to see your progress.'); return; }
  const best = {};  // heaviest weight on each date
  mine.forEach(l => best[l.date] = Math.max(best[l.date] || 0, num(l.kg)));
  const points = Object.values(best).map(kg => ({ kg }));
  const change = points.at(-1).kg - points[0].kg;
  $('#liftChart').innerHTML = `<p><b>Best: ${Math.max(...points.map(p => p.kg))} kg</b> <span class="mute">· ${change >= 0 ? '+' : ''}${change} kg since you started</span></p>`
    + lineChart(points)
    + mine.slice(-5).reverse().map(l => row(`${num(l.kg)} kg${num(l.sets) && num(l.reps) ? ` · ${num(l.sets)} x ${num(l.reps)}` : ''}`, nice(l.date), acts('lifts', l.id))).join('');
}

function setDaily(patch) {
  const day = $('#day').value || today();
  write('daily', day, { ...S.daily.get(day), ...patch });
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-water]');
  if (b) setDaily({ water: Math.max(0, num(S.daily.get($('#day').value || today())?.water) + Number(b.dataset.water)) });
});
$('#sleep').addEventListener('change', e => setDaily({ sleep: e.target.value }));
$('#liftPick').addEventListener('change', renderLifts);