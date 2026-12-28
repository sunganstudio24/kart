const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const THREE=require(process.env.THREE_JS||'three');
function api(html){const src=html.split('<script>')[1].split('</script>')[0];return vm.runInNewContext(src.slice(0,src.indexOf('/* ===================== APP:'))+';GFX.camera=new THREE.PerspectiveCamera();({KARTS,buildRider:typeof buildRider==="undefined"?null:buildRider,makeKartMesh,updateKartMesh,makeRacer,buildTrack,TRACKS,KARTS,CHARS,PHYS,DIFFS,stepRacer})',{THREE,Math,document:{createElement:()=>({})},Image:class {}});}
const before=api(require('child_process').execFileSync('git',['show','1e357552b36bb500b5f67b7f5e9d3c64a3421b9f:index.html'],{encoding:'utf8'})),after=api(fs.readFileSync('index.html','utf8'));
// 루키 R1(0번)은 처음 모양 그대로, 나머지 5대는 서로 다른 모양. Character artwork is intentionally replaced.
function stats(mesh){mesh.updateMatrixWorld(true);const groups={};mesh.traverse(o=>{if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(p===mesh.userData.C)return;const m=o.material,key=[m.type,m.color.getHex(),m.shininess,m.opacity,m.transparent,m.blending].join(':');const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry;const p=g.attributes.position;const data=groups[key]||(groups[key]={n:0,sum:[0,0,0],sq:[0,0,0],bounds:[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]});for(let i=0;i<p.count;i++){const v=new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).toArray();data.n++;for(let j=0;j<3;j++){data.sum[j]+=v[j];data.sq[j]+=v[j]*v[j];data.bounds[j]=Math.min(data.bounds[j],v[j]);data.bounds[j+3]=Math.max(data.bounds[j+3],v[j]);}}});return groups;}
const T=before.buildTrack(before.TRACKS[0]);
for(let kart=0;kart<1;kart++)for(let char=0;char<8;char++){
 const b=before.makeKartMesh(kart,char),a=after.makeKartMesh(kart,char);
 for(const animated of [false,true]){if(animated){const r=before.makeRacer(T,0,kart,char,0,false,0);Object.assign(r,{vx:20,vz:5,drifting:true,dDir:1,boostT:2});r.inp.right=1;for(let i=0;i<200;i++){before.updateKartMesh(b,r,.05,2);after.updateKartMesh(a,r,.05,2);} /* 기울기 보간이 끝난 뒤의 모양을 비교 */ }
  const x=stats(b),y=stats(a);assert.deepEqual(Object.keys(x).sort(),Object.keys(y).sort());for(const key in x){assert.equal(x[key].n,y[key].n);for(const name of ['sum','sq','bounds'])for(let i=0;i<x[key][name].length;i++)assert(Math.abs(x[key][name][i]-y[key][name][i])<Math.max(.001,Math.abs(x[key][name][i])*1e-6),`${kart}/${char}/${name}`);}
 }
}
console.log('PASS kart 0 x 8 characters, static and animated KART geometry/material preservation (driver excluded)');
const shapes=[];for(let kart=0;kart<after.KARTS.length;kart++){
 const m=after.makeKartMesh(kart,0),u=m.userData;assert.equal(u.wheels.length,4);assert.equal(u.steerP.length,2);assert.equal(u.flames.length,2);
 const r=after.makeRacer(T,0,kart,0,0,false,0);Object.assign(r,{vx:20,vz:5,drifting:true,dDir:1,boostT:2});after.updateKartMesh(m,r,.1,2);assert(u.flames.every(f=>f.visible));
 const fresh=after.makeKartMesh(kart,0);fresh.updateMatrixWorld(true);const box=new THREE.Box3();fresh.traverse(o=>{if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(p===fresh.userData.C||fresh.userData.flames.includes(p))return;const pos=o.geometry.attributes.position;for(let i=0;i<pos.count;i++){const v=new THREE.Vector3().fromBufferAttribute(pos,i);assert(Number.isFinite(v.x+v.y+v.z));box.expandByPoint(v.applyMatrix4(o.matrixWorld));}});
 // 충돌 크기가 모두 같으므로 모양도 너무 크거나 땅에 묻히면 안 된다
 assert(box.max.x<1.35&&box.min.x>-1.35&&box.max.z<2.1&&box.min.z>-2.1&&box.max.y<2.1&&box.min.y>-0.08,`kart ${kart} ${JSON.stringify(box)}`);
 const s=box.getSize(new THREE.Vector3());shapes.push([s.x,s.y,s.z]);
}
for(let i=0;i<shapes.length;i++)for(let j=0;j<i;j++)assert(shapes[i].some((v,k)=>Math.abs(v-shapes[j][k])>0.05),`kart ${i} looks like ${j}`);
console.log('PASS 12 distinct kart bodies within size limits');
const riders=new Set();for(let c=0;c<8;c++){const m=after.makeKartMesh(0,c);let n=0;m.userData.C.traverse(o=>{if(o.isMesh){n+=o.geometry.attributes.position.count;for(const v of o.geometry.attributes.position.array)if(!Number.isFinite(v))throw new Error('NaN rider '+c);}});riders.add(n);}
assert.equal(riders.size,8);const s1=after.buildRider(-1,"#888888");assert(s1.head.children.length===1);
console.log('PASS 8 distinct riders and a plain silhouette for random');
