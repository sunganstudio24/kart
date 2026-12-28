// 브라우저 흐름 테스트: 저장소 루트에서 실행. PLAYWRIGHT_MODULE로 playwright 경로를 지정할 수 있다.
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const server=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]),f=path.join(process.cwd(),u==='/'?'index.html':u);if(!fs.existsSync(f)){r.statusCode=404;return r.end();}r.setHeader('Content-Type',f.endsWith('.html')?'text/html; charset=utf-8':'application/octet-stream');r.end(fs.readFileSync(f));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
 try{const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const state=s=>page.waitForFunction(s=>STATE===s,s,{timeout:30000});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.waitForFunction(()=>document.getElementById('loading').classList.contains('hide'),{},{timeout:30000});
  await page.evaluate(()=>{CONFIG.flow.LOADING=.2;CONFIG.flow.INTRO=.4;}); // 대기 시간만 짧게
  await page.click('#enterBtn');await page.click('#charList [data-c="-1"]');
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#charList [data-c] span:last-child')].map(e=>e.textContent)),[...await page.evaluate(()=>CHARS.map(c=>c.name)),'랜덤']);
  // 랜덤 캐릭터: 대기실에서는 누구인지 숨기고, 로딩 화면의 캐릭터 = 실제, 연속 중복 없음
  let prev=-1;for(let i=0;i<5;i++){
   const room=await page.evaluate(()=>({key:PV.key,name:document.querySelector('.pslot.me .nm').textContent}));assert.equal(room.key.split(':')[1],'-1');assert.equal(room.name,'랜덤');
   await page.click('#goBtn');const load=await page.waitForFunction(()=>STATE==='loading'&&LU.list[0].key.startsWith('race:')&&{c:PV.kart.userData.charIdx}).then(h=>h.jsonValue());
   await state('race');const real=await page.evaluate(()=>RACE.rs[0].char);assert.equal(real,load.c);assert.notEqual(real,prev);prev=real;await page.keyboard.press('Escape');await page.click('#pMenu');}
  console.log('PASS random character stays hidden in the room, is revealed on loading, no repeats');
  // 입력·일시정지
  for(let i=0;i<6;i++)await page.click('#slotGrid .add');
  await page.click('#goBtn');await page.evaluate(()=>startRace());await state('race');assert.equal(await page.evaluate(()=>RACE.rs.length),8);
  await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>STATE),'paused');await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>STATE),'race');
  await page.keyboard.down('ShiftLeft');await page.keyboard.down('ShiftRight');await page.keyboard.up('ShiftLeft');assert.equal(await page.evaluate(()=>KEYS.drift),1);await page.keyboard.up('ShiftRight');assert.equal(await page.evaluate(()=>KEYS.drift),0);
  await page.evaluate(()=>dispatchEvent(new Event('blur')));assert.equal(await page.evaluate(()=>STATE),'paused');
  await page.click('#pRestart');await state('race');console.log('PASS pause, focus loss, overlapping keys, restart from pause');
  // 부스터 칸은 가진 개수만큼 켜지고, 음악은 출발 뒤 맵 음악으로 바뀐다
  if(await page.evaluate(()=>STATE==='paused'))await page.keyboard.press('Escape');
  await page.waitForFunction(()=>STATE==='race'&&RACE.started,{},{timeout:15000});
  for(const n of [0,1,2]){await page.evaluate(n=>{RACE.rs[0].boosts=n;},n);await page.waitForFunction(n=>document.querySelectorAll('.islot.on').length===n&&document.getElementById('item0').classList.contains('on')===n>0,n,{timeout:3000});}
  assert.equal(await page.evaluate(()=>wantedSong()),await page.evaluate(()=>RACE.T.def.id));await page.keyboard.press('n');assert.equal(await page.evaluate(()=>wantedSong()),'');await page.keyboard.press('n');
  assert(await page.evaluate(()=>Object.values(SONGS).every(S=>S.chords.length===8&&S.mel.length===8&&S.mel.every(m=>/^[0-9a-f.-]{8}$/.test(m)))));
  console.log('PASS booster slots follow the stock, music follows the track and can be turned off');
  // HUD 겹침
  for(const [width,height] of [[1280,720],[1920,1080]]){await page.setViewportSize({width,height});await page.waitForTimeout(250);
   assert.deepEqual(await page.evaluate(()=>{const b=[...document.querySelectorAll('#hud [data-hud]')].map(e=>e.getBoundingClientRect()),bad=[];b.forEach((a,i)=>{if(a.left<0||a.top<0||a.right>innerWidth||a.bottom>innerHeight)bad.push(i);b.slice(i+1).forEach((c,j)=>{if(a.left<c.right&&c.left<a.right&&a.top<c.bottom&&c.top<a.bottom)bad.push([i,i+1+j]);});});return bad;}),[]);}
  await page.setViewportSize({width:1280,height:720});console.log('PASS HUD boxes do not overlap at 1280x720 and 1920x1080');
  // 내가 완주하지 못한 경우: 1등 도착 후 END_WAIT초 → 리타이어 → 결과 → 대기실
  await page.evaluate(()=>{CONFIG.flow.END_WAIT=1;CONFIG.flow.END_MSG=.4;CONFIG.flow.RESULT=1.5;RACE.started=true;const b=RACE.rs[1];b.finished=true;b.finishT=RACE.t;});
  await page.waitForFunction(()=>document.querySelector('#hEnd:not(.hide).hot b')?.textContent==='1'); // 큰 카운트다운
  await page.waitForFunction(()=>RACE.endShown&&document.getElementById('hCenter').textContent==='리타이어'&&document.getElementById('hEnd').classList.contains('hide'));await state('result');
  assert.equal(await page.textContent('#rRank'),'RETIRE');assert.equal(await page.locator('#rTable tr').count(),9);await state('menu');
  assert.deepEqual(await page.evaluate(()=>[RACE,MESHES.length,TAGS.length,INSTFX.length,GFX.world,PD.scene]),[null,0,0,0,null,null]);console.log('PASS retire, end message, result, automatic return and cleanup');
  // 봇 고르기 창: 고르면 바로 반영, 왼쪽 카드를 가리지 않음, Esc로 닫고 초점 복귀, 열린 동안 Enter로 출발하지 않음
  assert.equal(await page.locator('select').count(),0);
  if(await page.locator('.pslot .ed').count()===0)await page.click('#slotGrid .add');
  await page.click('.pslot [data-a="edit"][data-f="k"]');const at=await page.evaluate(()=>BOTSEL);await page.click('#bbKarts [data-k="9"]');await page.click('#bbChars [data-c="2"]');await page.click('#bbDiff [data-v="3"]');
  assert.deepEqual(await page.evaluate(()=>{const b=SEL.slots[BOTSEL];return [b.c,b.k,b.d];}),[2,9,3]);
  assert(await page.evaluate(()=>[...document.querySelectorAll('.pslot')].every(e=>e.getBoundingClientRect().right<=document.getElementById('botBox').getBoundingClientRect().left+1)));
  await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>STATE),'menu');await page.keyboard.press('Escape');assert.deepEqual(await page.evaluate(()=>[BOTSEL,+document.activeElement.dataset.i]),[-1,at]);
  console.log('PASS bot picker: no native selects, live update, cards stay visible, keyboard close');
  // 아이템전: Ctrl로 사용, X로 교체, HUD 칸 그림, 끝나면 정리
  await page.click('#optItem [data-v="1"]');await page.click('#goBtn');await state('race');await page.waitForFunction(()=>RACE.started,{},{timeout:15000});
  await page.evaluate(()=>{for(const b of RACE.boxes)b.cd=99;RACE.rs[0].it.slots=['jelly','shield'];});await page.waitForFunction(()=>document.querySelectorAll('.islot.on').length===2);
  await page.keyboard.press('x',{delay:80});await page.waitForFunction(()=>RACE.rs[0].it.slots[0]==='shield');await page.keyboard.press('Control',{delay:80});await page.waitForFunction(()=>RACE.rs[0].it.shieldT>0&&RACE.rs[0].it.slots.join()==='jelly');
  await page.evaluate(()=>{const p=RACE.rs[0];p.it.shieldT=p.it.safeT=0;itemHit(RACE,p,'trap',RACE.rs[1],'bubble');});await page.waitForFunction(()=>document.getElementById('hFx').className==='trap'&&IFX.per[0].trap.visible);
  await page.evaluate(()=>toMenu());assert.equal(await page.evaluate(()=>IFX),null);await page.click('#optItem [data-v="0"]');
  console.log('PASS item mode: use, swap, trapped view, cleanup');
  // 반복해도 그래픽 리소스가 쌓이지 않음 (tint: 캐릭터×색 최대 64개까지 재사용하는 기존 캐시)
  const mem=[];for(let i=0;i<4;i++){await page.evaluate(()=>{CONFIG.flow.RESULT=9;SEL.item=1;startRace();});await state('race');await page.evaluate(()=>{showResult();});await page.waitForTimeout(150);await page.evaluate(()=>toMenu());await page.waitForTimeout(100);mem.push(await page.evaluate(()=>({...GFX.renderer.info.memory})));}
  assert(mem[3].geometries<=mem[1].geometries+2&&mem[3].textures<=mem[0].textures+2,JSON.stringify(mem));console.log('PASS resources stay bounded',JSON.stringify(mem));
  assert.deepEqual(errors,[]);
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
