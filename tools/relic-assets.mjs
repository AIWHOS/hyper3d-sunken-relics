import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { RELIC_CATALOG, fitRelic, relicPlacement, requireRelic } from '../src/underwater/RelicCatalog.js';
import { HABITATS, normalizeGenerator } from '../src/underwater/WorldMath.js';
import { connectedHabitat, oceanFloor } from '../src/underwater/OceanDomain.js';
import { registerRelicTools } from '../src/underwater/RelicTools.js';

const manifest=[];
for(const asset of RELIC_CATALOG) {
  const data=fs.readFileSync(new URL(`../public/models/${asset.file}`,import.meta.url));
  assert.equal(data.readUInt32LE(0),0x46546c67);assert.equal(data.readUInt32LE(4),2);assert.equal(data.readUInt32LE(8),data.length);
  const json=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString());
  assert.ok(json.meshes.length>0);assert.ok(json.images.length>0);
  assert.ok(json.images.every(image=>image.bufferView!==undefined),'Textures must be embedded');
  assert.ok(json.buffers.every(buffer=>!buffer.uri),'No external geometry URLs');
  assert.equal(new Set(RELIC_CATALOG.map(a=>a.id)).size,4);
  // Off-centre inputs and very different proportions must remain grounded.
  for(const [min,max] of [[[-4,-1,-2],[7,13,5]],[[-1,0,-14],[2,4,12]]]) {
    const bounds=new THREE.Box3(new THREE.Vector3(...min),new THREE.Vector3(...max));
    const fit=fitRelic(bounds,asset);
    const fitted=bounds.clone();fitted.min.multiplyScalar(fit.scale).add(fit.offset);fitted.max.multiplyScalar(fit.scale).add(fit.offset);
    assert.ok(Math.abs(fitted.min.y)<1e-9,'Base must be normalized to zero');
    assert.ok(Math.abs(fitted.getCenter(new THREE.Vector3()).x)<1e-9);
    for(const seed of [713,42,991])for(const relief of [.2,1,2.2]) {
      const settings=normalizeGenerator({relief});
      const world={sites:new Map(HABITATS.map(h=>[h.id,{habitat:connectedHabitat(h,seed,settings)}])),floor:(x,z)=>oceanFloor(x,z,{...settings,seed})};
      const p=relicPlacement(world,asset,fit.size);
      assert.ok([...p.position.toArray(),...p.target.toArray(),...p.pose.eye].every(Number.isFinite));
      assert.ok(p.pose.eye[1]>=world.floor(p.pose.eye[0],p.pose.eye[2])+2.19,'Camera must clear terrain after seed changes');
      assert.ok(p.position.y<=world.floor(p.position.x,p.position.z));
      assert.ok(p.position.y>=world.floor(p.position.x,p.position.z)-.46);
    }
  }
  manifest.push({id:asset.id,file:asset.file,bytes:data.length,meshes:json.meshes.length,textures:json.textures.length});
}
assert.throws(()=>requireRelic('not-an-asset'),TypeError);
assert.throws(()=>fitRelic(new THREE.Box3(),RELIC_CATALOG[0]));

// Unit-level contract checks. This is not a live browser WebMCP verification.
const registered=[];
globalThis.document={modelContext:{registerTool(tool){registered.push(tool);}}};
globalThis.window={addEventListener(){}};
const state={activeId:'gate',visible:true};
const relic={state:'partial',getState:()=>({...state}),visit(id){state.activeId=id;state.visible=true;return {...state};},setVisible(value){state.visible=value;return {...state};}};
assert.equal(registerRelicTools(relic).supported,true);
assert.deepEqual(registered.map(t=>t.name),['get_relic_state','visit_relic','set_relic_visibility']);
const visit=registered[1],visibility=registered[2];
assert.equal((await visit.execute({id:'wreck'})).activeId,'wreck');
assert.equal((await visibility.execute({visible:false})).visible,false);
await assert.rejects(()=>visit.execute({id:'unknown'}),TypeError);
await assert.rejects(()=>visibility.execute({visible:'false'}),TypeError);
assert.deepEqual(state,{activeId:'wreck',visible:false});
console.log(JSON.stringify({assetChecks:'passed',terrainSeedCases:72,webmcpUnitContract:'passed',liveBrowserWebMCP:'not_verified',assets:manifest},null,2));
