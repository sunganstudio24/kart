const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const script=html.split('<script>')[1].split('</script>')[0];new vm.Script(script);
const source=script.slice(0,script.indexOf('//{TRACKS'));
let seed=42;const math=Object.create(Math);math.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
const a=vm.runInNewContext(source+';({TRACKS,KARTS,CHARS,DIFFS,PHYS,buildTrack,makeRace,makeRacer,stepRace,stepRacer,updateProgress,respawn,collideRacers,botThink,speedOf,CONFIG,KMH,locate,wallOver,avatarSVG,ITEMS,ITEM_CFG,rollItem,itemWeights,useItem,itemHit,boxRows,isleHw,localCoord,moverLat,throwDist})',{Math:math});
let passed=0;function test(name,fn){fn();passed++;console.log('PASS',name);}
for(let track=0;track<a.TRACKS.length;track++)for(let laps=1;laps<=3;laps++)test(`ordered checkpoints / reverse / records track=${track} laps=${laps}`,()=>{
 const T=a.buildTrack(a.TRACKS[track]),r=a.makeRacer(T,0,0,0,0,false,0);let t=0;
 function move(p){r.idx=((Math.round(p*T.N)%T.N)+T.N)%T.N;a.updateProgress(r,T,t++,laps);}
 move(.98);for(let i=0;i<10;i++){move(.01);move(.99);}assert.equal(r.lap,0);
 for(let i=98;i>=48;i--)move(i/100);for(let i=49;i<=101;i++)move(i/100);assert.equal(r.lap,0);
 for(let lap=0;lap<laps;lap++){for(let i=2;i<=101;i++)move(i/100);assert.equal(r.lap,lap+1);const records=[...r.lapTimes];move(.99);move(.01);assert.deepEqual([...r.lapTimes],records);}
 assert(r.finished);assert.equal(r.lapTimes.length,laps);assert(r.lapTimes.every(v=>v>0));const done=JSON.stringify(r);move(.5);r.idx= Math.round(.01*T.N);assert.equal(r.lap,laps);
});
test('retirement locks race time, ranks and results for all 2.4 seconds',()=>{
 const R=a.makeRace(0,1,{kart:0,char:0},3,2);R.started=true;R.t=20;R.firstFinishT=10;R.rs[1].finished=true;R.rs[1].finishT=10;R.rs[1].prog=1.999;
 a.stepRace(R,1/120,{up:1});assert(R.over&&R.rs[0].retired);const snapshot=JSON.stringify(R);
 for(let i=0;i<300;i++)a.stepRace(R,1/120,{up:1,boost:1});assert.equal(JSON.stringify(R),snapshot);
 const p=R.rs[0];p.idx=0;a.updateProgress(p,R.T,999,1);assert(!p.finished);assert.equal(p.lapTimes.length,0);
});
test('finished and retired racers cannot collide with active racers',()=>{
 const R=a.makeRace(0,1,{kart:0,char:0},1,2),[p,b]=R.rs;b.x=p.x+.1;b.z=p.z;b.finished=true;const x=p.x;a.collideRacers(R.rs);assert.equal(p.x,x);b.finished=false;b.retired=true;a.collideRacers(R.rs);assert.equal(p.x,x);
});
test('respawn clears transient rewards but preserves earned inventory and checkpoints',()=>{
 const R=a.makeRace(0,2,{kart:0,char:0},1,2),r=R.rs[0];Object.assign(r,{instWin:.4,instCharges:2,startBoostT:1,boostT:3,instT:.3,tapGrip:.2,boosts:2,gauge:.4,pathP:.6,nextGate:.75});a.respawn(r,R.T);
 for(const key of ['instWin','instCharges','startBoostT','boostT','instT','tapGrip'])assert.equal(r[key],0,key);
 assert.equal(r.boosts,2);assert.equal(r.gauge,.4);assert.equal(r.pathP,.6);assert.equal(r.nextGate,.75);
});
test('slow moving bot with no forward progress respawns',()=>{
 const R=a.makeRace(0,2,{kart:0,char:0},1,2),r=R.rs[1];r.vx=3;r.bot.progressT=2.49;r.bot.lastProgress=r.prog;a.botThink(r,.02,{T:R.T,started:true});assert.equal(a.speedOf(r),0);
});
test('exactly overlapping racers separate without NaN',()=>{const R=a.makeRace(0,1,{kart:0,char:0},1,2),[p,b]=R.rs;b.x=p.x;b.z=p.z;a.collideRacers(R.rs);assert(Math.abs(b.x-p.x)>2);assert(Number.isFinite(p.vx));});
// 드리프트·순부 속도 흐름 (벽 없는 넓은 가상 트랙에서 물리만 확인)
function driftRun(kart,hold,inst){
 const N=4000,f=v=>new Float32Array(N).fill(v),T={N,step:1.5,L:6000,x:f(0),z:Float32Array.from({length:N},(_,i)=>i*1.5),y:f(0),w:f(1e5),tx:f(0),tz:f(1),cur:f(0),lcur:f(0),line:f(0)};
 const r=a.makeRacer(T,0,kart,0,0,false,0),K=a.CONFIG.speed.KMH_PER_MS,rows=[];Object.assign(r,{x:0,z:1500,idx:1000,h:0,vx:0,vz:r.k.vmax});let end=null;
 for(let n=0;n<120*7;n++){const t=n/120,inp={up:1,down:0,left:0,right:0,drift:0,boost:0};
  if(t<hold)inp.drift=inp.right=1;else if(end===null||t<end+.1)inp.up=0;if(!inst)inp.up=1;
  Object.assign(r.inp,inp);a.stepRacer(r,1/120,{T,started:true});if(t>=hold&&!r.drifting&&end===null)end=t;
  rows.push({t:t+1/120,v:a.speedOf(r)*K,ang:r.slipA*180/Math.PI,inst:r.instT>0});}
 return {rows,end,at:t=>rows[Math.round(t*120)-1],vmax:r.k.vmax*K,gain:r.k.iGain,insts:r.stats.insts};
}
for(let kart=0;kart<a.KARTS.length;kart++)test('drift entry, deceleration and instant boost flow kart='+kart,()=>{
 const d=driftRun(kart,1.2,true),v0=d.vmax;
 assert(d.at(.25).ang>18&&d.at(.25).ang<27);assert(Math.abs(d.at(.5).ang-45)<1.5);assert(d.rows.every(x=>x.ang<=60.01));assert(d.at(1.2).ang>55);
 assert(v0-d.at(.4).v<4);const dec=(d.at(.5).v-d.at(1.1).v)/.6;assert(dec>=44&&dec<=56,'decel '+dec);
 assert.equal(d.insts,1);const s=d.at(d.end+.1).v,e=d.at(d.end+.1+.31).v;assert(e-s>=34&&e-s<=51||Math.abs(e-v0)<1,'gain '+(e-s));
 assert(d.rows.every(x=>x.v<=v0+.01));assert(d.at(d.end+1).v>v0-1.5);
 const no=driftRun(kart,1.2,false);assert.equal(no.insts,0);assert(no.at(d.end+.5).v<d.at(d.end+.5).v-10);
});
test('bot characters are uniform over all characters, duplicates allowed, room picks kept',()=>{
 const n=a.CHARS.length,c=Array(n).fill(0);let same=0,dup=0;const G=800;
 for(let g=0;g<G;g++){const R=a.makeRace(0,1,{kart:0,char:3},7,2),b=R.rs.slice(1).map(r=>r.char);b.forEach(x=>c[x]++);if(b.includes(3))same++;if(new Set(b).size<7)dup++;assert.equal(new Set(R.rs.map(r=>r.name)).size,8);assert.equal(new Set(R.rs.map(r=>r.color)).size,8);}
 const e=G*7/n;assert(c.every(x=>Math.abs(x-e)<e*.12),c.join());assert(same>0&&dup>0);
 const R=a.makeRace(0,1,{kart:0,char:3},2,2,0,{bots:[{c:3,k:-1,d:2},{c:3,k:-1,d:2}]});assert.deepEqual([...R.rs.map(r=>r.char)],[3,3,3]);
});
// 드리프트 연결·커팅: keys(t)가 입력을 정하고, 넓은 가상 트랙에서 물리만 확인
function keyRun(keys,sec){
 const N=4000,f=v=>new Float32Array(N).fill(v),T={N,step:1.5,L:6000,x:f(0),z:Float32Array.from({length:N},(_,i)=>i*1.5),y:f(0),w:f(1e5),tx:f(0),tz:f(1),cur:f(0),lcur:f(0),line:f(0)};
 const r=a.makeRacer(T,0,0,0,0,false,0),rows=[];Object.assign(r,{x:0,z:1500,idx:1000,h:0,vx:0,vz:r.k.vmax});let last=0;
 for(let n=0;n<120*sec;n++){const t=n/120;Object.assign(r.inp,{up:1,down:0,left:0,right:0,drift:0,boost:0},keys(t,r));a.stepRacer(r,1/120,{T,started:true});
  let b=r.h+r.bodyA-Math.atan2(r.vx,r.vz);b=Math.atan2(Math.sin(b),Math.cos(b))*180/Math.PI;rows.push({t,dir:r.dDir,win:r.instWin,step:Math.abs(b-last)*2});last=b;}
 return {r,rows};
}
test('opposite arrow + Shift chains straight into the other drift without snapping',()=>{
 const {r,rows}=keyRun(t=>t<.8?{left:1,drift:t<.77}:t<1.6?{right:1,drift:1}:{},3);
 assert.equal(r.stats.drifts,2);assert.equal(r.stats.chains,1);assert.equal(r.stats.cuts,0);
 const i=rows.findIndex(x=>x.dir===1);assert(rows[i].t<.82&&rows[i-1].dir===-1&&rows[i].win>.2);assert(Math.max(...rows.map(x=>x.step))<3);
});
test('cut is a short opposite tap without Shift; holding it is only counter-steer',()=>{
 const run=d=>keyRun(t=>t<.6?{left:1,drift:1}:t>=.7&&t<.7+d?{right:1}:{},1.2).r.stats;
 assert.equal(run(.08).cuts,1);assert.equal(run(.4).cuts,0);assert.equal(keyRun(t=>t<.8?{left:t<.7,right:t>=.7,drift:1}:{drift:1},1.2).r.stats.cuts,0);
});
test('a new drift starts with one press right after the previous one ends',()=>{
 let end=0;const {r}=keyRun((t,r)=>{if(t<.8)return {left:1,drift:1};if(!r.drifting&&!end)end=t;return end&&t>end+.05?{right:1,drift:1}:{};},2.5);assert.equal(r.stats.drifts,2);assert(r.stats.chains===undefined);
});
test('long drift falls to about 141 km/h and no further',()=>{const d=driftRun(0,4,true);assert(Math.abs(d.at(2.2).v-141)<9,d.at(2.2).v);assert(Math.min(...d.rows.slice(0,480).map(x=>x.v))>138);});
test('instant boost is ignored after the 0.25 s window',()=>{const T=a.buildTrack(a.TRACKS[0]),r=a.makeRacer(T,0,0,0,0,false,0);r.instWin=.25;r.instCharges=1;r.vz=20;for(let i=0;i<32;i++){r.inp.up=0;a.stepRacer(r,1/120,{T,started:true});}r.inp.up=1;a.stepRacer(r,1/120,{T,started:true});assert.equal(r.stats.insts,0);});
test('boosting through a deep drift loses speed; short drifts and taps keep it; plain drift is unchanged',()=>{
 const go=(boost,keys)=>{const N=4000,f=v=>new Float32Array(N).fill(v),T={N,step:1.5,L:6000,x:f(0),z:Float32Array.from({length:N},(_,i)=>i*1.5),y:f(0),w:f(1e5),tx:f(0),tz:f(1),cur:f(0),lcur:f(0),line:f(0)};
  const r=a.makeRacer(T,0,0,0,0,false,0),K=a.CONFIG.speed.KMH_PER_MS;Object.assign(r,{x:0,z:1500,idx:1000,h:0,vx:0,vz:boost?295/K:r.k.vmax,boostT:boost?3:0});
  for(let n=0;n<288;n++){Object.assign(r.inp,{up:1,down:0,left:0,right:0,drift:0,boost:0},keys(n/120,n));a.stepRacer(r,1/120,{T,started:true});}return a.speedOf(r)*K;};
 const hold=()=>({right:1,drift:1}),held=go(true,hold);assert(held>200&&held<225,held);
 assert(go(true,t=>t<.6?hold():{})>290);
 const tap=go(true,(t,n)=>t<.55?hold():{right:n%20<10?1:0});assert(tap>270&&tap<=296,tap);
 assert(go(false,hold)<145);
});
test('gauge boosters stay within 280-349 km/h and above normal top speed',()=>{for(const k of a.KARTS){const v=k.vmax*k.bPow*a.CONFIG.speed.KMH_PER_MS;assert(v>=280&&v<=349,k.name+v);assert(k.iGain>=35&&k.iGain<=50);}});
// 점프대 · 착지 드리프트 · 가속 발판 (모래바람 협곡)
function rampRun(landDrift){
 const T=a.buildTrack(a.TRACKS[1]),rp=T.ramps[0],r=a.makeRacer(T,0,0,0,0,false,0),i=(rp.i0-20+T.N)%T.N,K=a.KMH;
 Object.assign(r,{x:T.x[i],z:T.z[i],y:T.y[i],idx:i,h:Math.atan2(T.tx[i],T.tz[i])});r.vx=Math.sin(r.h)*r.k.vmax;r.vz=Math.cos(r.h)*r.k.vmax;
 const out={};for(let n=0;n<240;n++){const inp={up:1,down:0,left:0,right:0,drift:0,boost:0};if(landDrift&&r.air&&r.airT>0.05){inp.drift=1;inp.right=1;}
  Object.assign(r.inp,inp);const was=r.air,v0=a.speedOf(r)*K,g0=r.gauge;a.stepRacer(r,1/120,{T,started:true});
  if(!was&&r.air)out.takeoff=r.idx;if(was&&!r.air){Object.assign(out,{air:r.airT,dist:(r.idx-out.takeoff)*T.step,v0,v1:a.speedOf(r)*K,gain:r.gauge-g0,drifting:r.drifting,dDir:r.dDir});break;}}
 return out;}
test('ramp launches the kart and a plain landing keeps its speed',()=>{const o=rampRun(false);assert(o.takeoff!==undefined);assert(o.air>0.3&&o.air<1,`air ${o.air}`);assert(o.dist>10,`dist ${o.dist}`);assert(Math.abs(o.v1-o.v0)<1);assert(!o.drifting);assert.equal(o.gain,0);});
test('landing drift: drift+direction held in the air turns into a drift, fills gauge, costs speed',()=>{const o=rampRun(true),J=a.CONFIG.jump;assert(o.drifting);assert.equal(o.dDir,1);assert(Math.abs(o.v0-o.v1-J.LAND_LOSS)<1,`${o.v0}->${o.v1}`);assert(Math.abs(o.gain-J.LAND_GAUGE)<0.01);});
test('boost pad raises top speed for a short time, only when driven over',()=>{
 const T=a.buildTrack(a.TRACKS[1]),pd=T.pads[0],K=a.KMH;
 for(const off of [0,8]){const r=a.makeRacer(T,0,0,0,0,false,0),i=(pd.i0-10+T.N)%T.N,nx=-T.tz[i],nz=T.tx[i];
  Object.assign(r,{x:T.x[i]+nx*(pd.lat+off),z:T.z[i]+nz*(pd.lat+off),y:T.y[i],idx:i,h:Math.atan2(T.tx[i],T.tz[i])});r.vx=Math.sin(r.h)*r.k.vmax;r.vz=Math.cos(r.h)*r.k.vmax;
  let top=0;for(let n=0;n<120;n++){Object.assign(r.inp,{up:1});a.stepRacer(r,1/120,{T,started:true});top=Math.max(top,a.speedOf(r)*K);}
  if(off===0)assert(top>a.CONFIG.speed.TOP[0]*1.1,`pad top ${top}`);else assert(top<a.CONFIG.speed.TOP[0]+1,`missed pad top ${top}`);}
});
test('respawn clears jump and pad state',()=>{const R=a.makeRace(1,1,{kart:0,char:0},1,2),r=R.rs[0];Object.assign(r,{air:true,vy:3,airDrift:1,rampOn:1,padT:.5});a.respawn(r,R.T);for(const k of ['vy','airDrift','rampOn','padT'])assert.equal(r[k],0,k);assert.equal(r.air,false);});
// 지름길 (맵마다 1개)
function onCut(track,b,boost,seconds,lat=0){const T=a.buildTrack(a.TRACKS[track]),C=T.cuts[0],r=a.makeRacer(T,0,0,0,0,false,0);
 Object.assign(r,{x:C.x[b]-C.tz[b]*lat,z:C.z[b]+C.tx[b]*lat,y:C.y[b],idx:C.map[b],br:1,bi:b,h:Math.atan2(C.tx[b],C.tz[b])});r.vx=Math.sin(r.h)*r.k.vmax;r.vz=Math.cos(r.h)*r.k.vmax;if(boost)r.boostT=9;
 for(let n=0;n<120*seconds;n++){Object.assign(r.inp,{up:1});a.stepRacer(r,1/120,{T,started:true});}return {T,C,r};}
for(let track=0;track<a.TRACKS.length;track++)test('shortcut track='+track+': shorter, joined to the road, monotonic progress',()=>{
 const T=a.buildTrack(a.TRACKS[track]),C=T.cuts[0];assert(C.L<(C.i1-C.i0)*T.step-25);assert(C.e0>3&&C.e1<C.N-4&&C.e1-C.e0>20);
 for(let i=1;i<C.N;i++){assert(C.map[i]>=C.map[i-1]);assert(Math.abs(C.y[i]-C.y[i-1])<0.2,'step in height');}
 for(const i of [0,C.N-1])assert(Math.abs(a.wallOver(T,C.map[i],C.x[i],C.z[i]).lat)<T.w[C.map[i]]/2-a.PHYS.R);
 // 큰길 가운데는 어디서도 지름길로 잡히지 않는다
 const r=a.makeRacer(T,0,0,0,0,false,0);for(let i=0;i<T.N;i++){Object.assign(r,{x:T.x[i],z:T.z[i],idx:i,br:0});a.locate(T,r);assert.equal(r.br,0);}
});
for(let track=0;track<a.TRACKS.length;track++)test('shortcut track='+track+': walls hold, rough without booster, laps still count',()=>{
 const mid=T=>T.cuts[0].N>>1,T0=a.buildTrack(a.TRACKS[track]),b=mid(T0);
 const slow=onCut(track,b,false,.6),fast=onCut(track,b,true,.4);assert(slow.r.br===1&&a.speedOf(slow.r)<slow.r.k.vmax*.995);assert(a.speedOf(fast.r)>fast.r.k.vmax);
 const {T,C,r}=onCut(track,b,false,.05);r.h+=.6;for(let n=0;n<60;n++){Object.assign(r.inp,{up:1});a.stepRacer(r,1/120,{T,started:true});const o=r.br?a.wallOver(C,r.bi,r.x,r.z):a.wallOver(T,r.idx,r.x,r.z);assert(o.over<0.05,'through the wall '+o.over);}
 a.respawn(r,T);assert.equal(a.speedOf(r),0);
 // 매 바퀴 지름길로만 달려도 바퀴 수가 정확하다
 for(const D of a.DIFFS)D._cut=D.cut,D.cut=1;const R=a.makeRace(track,2,{kart:0,char:0},0,3);R.rs[0].autoPilot=true;R.rs[0].diff=3;R.started=true;let used=0,was=0,n=0;
 while(!R.over&&n++<120*150){a.stepRace(R,1/120,{});const q=R.rs[0].br;if(q&&!was)used++;was=q;}for(const D of a.DIFFS)D.cut=D._cut;
 assert(R.rs[0].finished);assert.equal(R.rs[0].lapTimes.length,2);assert(used>=2,'used '+used);
});
// ---------- 분리대 · 장애물 · 아이템전 ----------
const put=(T,r,d,lat,v)=>{const i=Math.round(d/T.step)%T.N;r.idx=i;r.br=0;r.x=T.x[i]-T.tz[i]*lat;r.z=T.z[i]+T.tx[i]*lat;r.y=T.y[i];r.h=Math.atan2(T.tx[i],T.tz[i]);r.vx=T.tx[i]*v;r.vz=T.tz[i]*v;};
for(let track=0;track<a.TRACKS.length;track++)test('divider track='+track+': solid, both lanes open, respawn beside it',()=>{
 const T=a.buildTrack(a.TRACKS[track]);assert(T.isles.length);for(const q of T.isles){const d=(q.i0+q.i1)/2*T.step;for(let i=q.i0;i<=q.i1;i++){assert(!T.rampOf[i%T.N]&&!T.padOf[i%T.N]);for(const s of [-1,1])assert(T.w[i]/2+s*q.lat-q.hw>6,'lane too narrow');}
  for(const lat of [-.4,0,.4]){const r=a.makeRacer(T,0,0,0,0,false,0);put(T,r,q.i0*T.step-15,q.lat+lat,34);for(let n=0;n<240;n++){Object.assign(r.inp,{up:1});a.stepRacer(r,1/120,{T,started:true});const [,l]=a.localCoord(T,r.idx,r.x,r.z),hw=a.isleHw(q,r.idx);if(hw>q.hw*.5)assert(Math.abs(l-q.lat)>hw+.2,'inside the divider');}assert(r.idx>q.i0+20,'stuck');}
  const r=a.makeRacer(T,0,0,0,0,false,0);put(T,r,d,3,0);a.respawn(r,T);assert(Math.abs(a.localCoord(T,r.idx,r.x,r.z)[1]-q.lat)>q.hw+1);}
});
test('moving obstacles stay on the road and slow a kart down once',()=>{let n=0;for(let track=0;track<a.TRACKS.length;track++){const T=a.buildTrack(a.TRACKS[track]);for(const m of T.movers){n++;assert(m.amp+m.r<T.w[m.i]/2-.5);assert(T.w[m.i]/2+m.amp-m.r>2.4);
 const R=a.makeRace(track,3,{kart:0,char:0},0,3);R.started=true;const r=R.rs[0];put(R.T,r,m.d-4,a.moverLat(m,0),30);for(let k=0;k<40;k++)a.stepRace(R,1/120,{up:1});assert.equal(r.stats.movers,1);assert(a.speedOf(r)<25);}}assert(n>=4);});
const itemRace=(n=3,track=0,mode=0,teams=null)=>{const R=a.makeRace(track,3,{kart:0,char:0,color:0},n,2,mode,{item:true,teams,bots:[]});R.started=true;R.rs.forEach((r,i)=>{put(R.T,r,40+i*12,0,0);r.pathP=r.prog=r.idx/R.T.N;r.prevP=r.pathP;r.nextGate=.25;r.it.useT=0;});return R;};
const run=(R,s,f=()=>({}))=>{for(let i=0;i<s*120;i++)a.stepRace(R,1/120,f(i));};
const freeze=R=>{for(const r of R.rs.slice(1)){r.isBot=false;r.autoPilot=false;}};
test('item boxes: rows on every track, clear of ramps, pads and dividers; two slots; no drift gauge',()=>{
 for(let track=0;track<a.TRACKS.length;track++){const T=a.buildTrack(a.TRACKS[track]),rows=a.boxRows(T);assert(rows.length>=4,T.def.id+rows.length);for(const i of rows)assert(!T.rampOf[i]&&!T.padOf[i]&&!T.isles.some(q=>i>=q.i0&&i<=q.i1));}
 const R=itemRace(1),r=R.rs[0],b=R.boxes[2];freeze(R);r.x=b.x;r.z=b.z;r.idx=b.i;run(R,.05);assert(b.cd>0&&r.it.rollT>0);run(R,1);assert.equal(r.it.slots.length,1);assert(a.ITEMS[r.it.slots[0]]);
 r.it.slots=['jelly','jelly'];b.cd=0;run(R,1);assert.equal(r.it.slots.length,2);
 r.drifting=true;r.dDir=1;r.slipA=.7;r.vx*=0;put(R.T,r,60,0,35);r.drifting=true;for(let i=0;i<60;i++)a.stepRace(R,1/120,{up:1,drift:1,right:1});assert.equal(r.gauge,0);assert.equal(r.boosts,0);});
test('aimed items: hold to aim, lock on inside the circle, release to fire',()=>{
 const press=(R,s)=>{run(R,s,()=>({boost:1}));};
 let R=itemRace(2),p=R.rs[0],o=R.rs[1];freeze(R);p.it.slots=['rocket'];press(R,.3);assert.equal(p.it.aim,'rocket');assert.equal(p.it.lockTo,o);assert.equal(R.ents.length,0,'fired while holding');press(R,.4);run(R,.02,()=>({boost:0}));assert.equal(R.ents[0].to,o);assert.equal(p.it.slots.length,0);run(R,2,()=>({boost:0}));assert.equal(o.stats.hits||0,1);
 R=itemRace(1);p=R.rs[0];o=R.rs[1];freeze(R);put(R.T,o,20,0,0);p.it.slots=['rocket'];press(R,.7);run(R,.02,()=>({boost:0}));assert.equal(R.ents[0].to,null,'locked a racer behind');run(R,3,()=>({boost:0}));assert.equal(R.ents.length,0);assert(!o.stats.hits);
 R=itemRace(1);p=R.rs[0];freeze(R);put(R.T,R.rs[1],20,0,0);p.it.slots=['magnet'];press(R,.7);run(R,.02,()=>({boost:0}));assert.equal(p.it.slots.join(),'magnet','magnet wasted');
 const at=t=>{const R=itemRace(1),p=R.rs[0];freeze(R);p.it.slots=['bubble'];press(R,t);run(R,.02,()=>({boost:0}));const e=R.ents[0];return Math.hypot(e.x-p.x,e.z-p.z);};assert(at(.9)>at(.1)+15,'holding does not change the distance');
 assert.equal(a.throwDist(0),a.ITEM_CFG.THROW[0]);assert.equal(a.throwDist(a.ITEM_CFG.THROW_T),a.ITEM_CFG.THROW[1]);
});
test('roads leave room to pass: at least 18 m wide everywhere',()=>{for(const t of a.TRACKS)assert(Math.min(...a.buildTrack(t).w)>18,t.id);});
test('item draw favours the back of the field',()=>{const f=a.itemWeights(1,8),l=a.itemWeights(8,8);assert(f.rocket===0&&f.cloud===0&&f.magnet===0);assert(l.boost>f.boost&&l.shield<f.shield&&l.cloud>0);for(let i=0;i<200;i++)assert(a.ITEMS[a.rollItem(1+i%8,8,i/200)]);assert(a.rollItem(1,1,.5));});
test('rocket spins the racer ahead, shield blocks it, and safety time follows a hit',()=>{
 let R=itemRace(2),[p,b]=R.rs;freeze(R);p.it.slots=['rocket'];assert(a.useItem(R,p));run(R,1);assert.equal(b.stats.hits,1);assert(b.it.spinT>0||b.it.safeT>0);assert(!a.itemHit(R,b,'spin',p,'rocket'));assert(!(R.rs[2].stats.hits>0));
 R=itemRace(2);[p,b]=R.rs;freeze(R);b.it.shieldT=3;p.it.slots=['rocket'];a.useItem(R,p);run(R,1);assert(!b.stats.hits);assert(R.ev.some(e=>e.k==='block'));});
test('bubble traps, mashing frees sooner, control returns afterwards',()=>{const T=(mash)=>{const R=itemRace(1),p=R.rs[0];freeze(R);assert(a.itemHit(R,p,'trap',R.rs[1],'bubble'));let n=0;while(p.it.trapT>0&&n++<600){a.stepRace(R,1/120,{up:1,left:mash&&n%20<10?1:0});assert(a.speedOf(p)<3);}run(R,1,()=>({up:1}));assert(a.speedOf(p)>5);return n/120;};const slow=T(false),fast=T(true);assert(slow>2.2&&fast<slow*.75,slow+' '+fast);});
test('jelly, magnet, cloud and booster do what they say; team mates are safe',()=>{
 let R=itemRace(2),[p,b,c]=R.rs;freeze(R);c.it.slots=['jelly'];a.useItem(R,c);const j=R.ents[0];b.x=j.x;b.z=j.z;b.idx=j.i;run(R,.1);assert.equal(b.stats.hits,1);assert.equal(R.ents.length,0);
 R=itemRace(2);[p,b,c]=R.rs;freeze(R);p.it.slots=['cloud','boost'];a.useItem(R,p);assert(b.it.slowT>0&&c.it.slowT>0&&!(p.it.slowT>0));p.it.useT=0;a.useItem(R,p);assert(p.boostT>1);
 R=itemRace(2);[p,b,c]=R.rs;freeze(R);p.it.slots=['magnet'];a.useItem(R,p);const to=p.it.magTo;assert(to===b&&p.it.magT>0);run(R,.5);assert(to.it.dragT>0&&a.speedOf(p)>7,'magnet');
 R=itemRace(2);c=R.rs[2];freeze(R);c.it.slots=['magnet'];assert(!a.useItem(R,c));assert.equal(c.it.slots.length,1);
 R=itemRace(2,0,1,[0,0,1]);[p,b,c]=R.rs;freeze(R);p.it.slots=['cloud'];a.useItem(R,p);assert(!(b.it.slowT>0)&&c.it.slowT>0);});
for(let track=0;track<a.TRACKS.length;track++)test('item race track='+track+': eight bots use items and reach the finish',()=>{const R=a.makeRace(track,1,{kart:track,char:0},7,3,0,{item:true});R.rs[0].autoPilot=true;R.rs[0].isBot=true;let n=0;while(!R.over&&n++<120*120)a.stepRace(R,1/120,{});assert(R.over);assert(R.rs.filter(r=>r.finished).length>=5);assert(R.rs.reduce((s,r)=>s+(r.stats.items||0),0)>=8,'items used');assert(R.rs.reduce((s,r)=>s+(r.stats.hits||0),0)>=2);assert(R.ev.length<=80);});
test('eight original racers: no names, art or model files from another game',()=>{
 assert.equal(a.CHARS.length,8);for(const k of ['name','kind','fur'])assert.equal(new Set(a.CHARS.map(c=>c[k])).size,8,k);
 for(const w of ['\uBC30\uCC0C','\uB2E4\uC624','\uB514\uC9C0\uB2C8','\uC6B0\uB2C8','\uBAA8\uC2A4','\uB9C8\uB9AC\uB4DC','\uC5D0\uB760','\uCF00\uD53C','.glb','GLTFLoader'])assert(!html.includes(w),w);assert(!fs.existsSync(path.join(__dirname,'../models')));
 const art=a.CHARS.map((_,i)=>a.avatarSVG(i,0));assert.equal(new Set(art).size,8);for(const s of art)assert(s.startsWith('<svg')&&s.endsWith('</svg>')&&!/undefined|NaN/.test(s));
});
test('every track has a ramp, a boost pad and a shortcut, and they do not overlap the start line',()=>{for(const t of a.TRACKS){const T=a.buildTrack(t);assert(T.ramps.length&&T.pads.length&&T.cuts.length,t.id);assert(!T.rampOf[0]&&!T.padOf[0]);}});
test('12 karts and 6 tracks: complete data, distinct roles, buildable courses',()=>{
 assert.equal(a.KARTS.length,12);assert.equal(a.TRACKS.length,6);for(const k of ['name','type','color'])assert.equal(new Set(a.KARTS.map(x=>x[k])).size,12,k);
 for(const k of a.KARTS)for(const f of ['vmax','bPow','bDur','iGain','acc','turn','charge','keep','mass'])assert(k[f]>0,k.name+' '+f);
 const best=(f,sign=1)=>a.KARTS.slice().sort((x,y)=>sign*((y[f]??1)-(x[f]??1)))[0].type;
 assert.deepEqual([best('vmax'),best('acc'),best('charge'),best('iGain'),best('bDur'),best('mass'),best('start'),best('rough',-1),best('turn')],['최고속형','가속형','연타형','순부형','장거리형','몸싸움형','출발형','험로형','코너형']);
 for(const t of a.TRACKS){const T=a.buildTrack(t);for(let i=0;i<T.N;i++){assert(Math.abs(T.cur[i])<1/20,t.id+' too sharp');assert(Math.abs(T.y[(i+1)%T.N]-T.y[i])<0.12,t.id+' too steep');
  for(let j=i+40;j<T.N&&j<i+T.N-40;j+=3)assert(Math.hypot(T.x[i]-T.x[j],T.z[i]-T.z[j])>(T.w[i]+T.w[j])/2+15,t.id+' roads too close');}}
});
console.log(`${passed} regression tests passed`);
if(process.argv.includes('--simulate')){const rows=[];
 for(let track=0;track<a.TRACKS.length;track++)for(let diff=0;diff<5;diff++)for(const bots of [1,3,5,7])for(const laps of [1,2,3]){
  const R=a.makeRace(track,laps,{kart:0,char:0},bots,diff);R.rs[0].autoPilot=true;R.rs[0].diff=diff;R.started=true;
  let ticks=0;while(!R.over&&ticks++<120*300)a.stepRace(R,1/120,{});
  assert(R.over,`timeout ${track}/${diff}/${bots}/${laps}`);assert(R.rs.every(r=>r.finished!==r.retired));
  assert(R.rs.every(r=>!r.finished||r.lapTimes.length===laps));assert.equal(new Set(R.rs.map(r=>r.rank)).size,bots+1);
  rows.push({track,diff,bots,laps,first:+R.firstFinishT.toFixed(3),finished:R.rs.filter(r=>r.finished).length});
 }
 fs.writeFileSync(path.join(__dirname,'simulation-results.json'),JSON.stringify(rows,null,2));console.log('PASS',rows.length,'race configurations at 120Hz');
}
// 카트 밸런스: 같은 조건으로 혼자 달린 평균 기록 차이가 1.5% 안이어야 한다 (약 1~2분)
if(process.argv.includes('--balance')){const avg=a.KARTS.map((k,kart)=>{let sum=0,n=0;for(let track=0;track<a.TRACKS.length;track++)for(const d of [2,3,4])for(let i=0;i<2;i++){seed=1000*i+77*d+track+5;const R=a.makeRace(track,2,{kart,char:0},0,d);R.rs[0].autoPilot=true;R.rs[0].diff=d;R.rs[0].sbOk=i===0;let q=0;while(!R.over&&q++<120*240)a.stepRace(R,1/120,{});sum+=R.rs[0].finishT;n++;}return sum/n;});
 const lo=Math.min(...avg),hi=Math.max(...avg);a.KARTS.forEach((k,i)=>console.log(k.name,k.type,avg[i].toFixed(2)));assert(hi/lo<1.015,`spread ${((hi/lo-1)*100).toFixed(2)}%`);console.log('PASS kart balance, spread',((hi/lo-1)*100).toFixed(2)+'%');}
