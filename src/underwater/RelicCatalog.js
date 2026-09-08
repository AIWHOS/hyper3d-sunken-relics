import * as THREE from 'three';

export const RELIC_CATALOG = [
  {id:'gate',name:'遗迹之门',title:'沉没的遗迹之门',description:'绕到侧面，看看时间留下的纹理。',
    file:'Hyper3D_遗迹之门_新账号_20260908.glb',generationId:'8211aaea-31c9-4caf-9f38-29a4931b8f1c',
    biome:'reef',offset:[0,0],axis:'y',size:9,rotation:0,view:[3,5.3,21]},
  {id:'stele',name:'古老石碑',title:'海底无字碑',description:'刻在石头上的符号，藏在鱼群经过的地方。',
    file:'Hyper3D_海底石碑_新账号_20260908.glb',generationId:'531df94d-ec45-4d60-b901-9952e233257a',
    biome:'reef',offset:[-30,-12],axis:'y',size:5.5,rotation:.2,view:[3,3.8,13]},
  {id:'wreck',name:'古船残骸',title:'海带林旁的沉船',description:'沿着木质船身，看看桅杆与舱内结构。',
    file:'Hyper3D_木船残骸_新账号_20260908.glb',generationId:'9f821f72-cca2-4e42-9944-dfe4d5f05c91',
    biome:'kelp',offset:[-44,30],axis:'max',size:23,rotation:-.45,view:[22,12,34]},
  {id:'chest',name:'沉海宝箱',title:'珊瑚间的宝箱',description:'靠近观察木纹、金属边框和箱内细节。',
    file:'Hyper3D_沉海宝箱_新账号_20260908.glb',generationId:'86688897-f371-4b09-9cb3-73e92eca4366',
    biome:'reef',offset:[29,18],axis:'max',size:3.8,rotation:-.25,view:[3,3.3,7]},
];

export function requireRelic(id) {
  const asset=RELIC_CATALOG.find(item=>item.id===id);
  if(!asset)throw new TypeError(`Unknown relic: ${String(id)}`);
  return asset;
}

export function fitRelic(bounds,entry) {
  const size=bounds.getSize(new THREE.Vector3());
  if(![size.x,size.y,size.z].every(v=>Number.isFinite(v)&&v>0))throw new Error('Invalid model bounds');
  const extent=entry.axis==='max'?Math.max(size.x,size.y,size.z):size[entry.axis];
  const scale=entry.size/extent,center=bounds.getCenter(new THREE.Vector3());
  return {scale,offset:new THREE.Vector3(-center.x*scale,-bounds.min.y*scale,-center.z*scale),size:size.multiplyScalar(scale)};
}

export function relicPlacement(world,entry,size) {
  const habitat=world.sites.get(entry.biome)?.habitat;
  if(!habitat)throw new Error(`Missing habitat: ${entry.biome}`);
  const x=habitat.origin[0]+entry.offset[0],z=habitat.origin[1]+entry.offset[1];
  const floor=world.floor(x,z),sink=Math.min(.45,size.y*.1);
  const target=new THREE.Vector3(x,floor-sink+size.y*.48,z);
  const [vx,vy,vz]=entry.view;
  const eye=[x+vx,Math.max(floor+vy,world.floor(x+vx,z+vz)+2.2),z+vz];
  return {position:new THREE.Vector3(x,floor-sink,z),target,pose:{eye,look:target.toArray()}};
}
