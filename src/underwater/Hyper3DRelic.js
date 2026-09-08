import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { U } from '../core/SharedUniforms.js';
import { WATER_GLSL } from './UnderwaterMaterial.js';
import './relic.css';
import { RELIC_CATALOG, requireRelic, fitRelic, relicPlacement } from './RelicCatalog.js';


// Imported materials must write both colour and motion/depth, like the ocean.
// Otherwise the underwater composite and temporal accumulation lose the asset.
const vertexShader = `
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec4 vClip;
varying vec4 vPrev;
uniform mat4 uViewProjNJ;
uniform mat4 uPrevViewProjNJ;
void main() {
  vUv=uv;
  vec4 world=modelMatrix*vec4(position,1.0);
  vWorld=world.xyz;
  vNormal=normalize(mat3(modelMatrix)*normal);
  vClip=uViewProjNJ*world;
  vPrev=uPrevViewProjNJ*world;
  gl_Position=projectionMatrix*viewMatrix*world;
}`;
const fragmentShader = `
${WATER_GLSL}
uniform sampler2D uBaseMap;
uniform sampler2D uNormalMap;
uniform sampler2D uRoughMap;
uniform sampler2D uMetalMap;
uniform float uMetalness;
uniform float uHasMetal;
uniform vec3 uBaseColor;
uniform float uHasMap;
uniform float uHasNormal;
uniform float uHasRough;
uniform float uRoughness;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec4 vClip;
varying vec4 vPrev;
layout(location=0) out vec4 outColor;
layout(location=1) out vec4 outVelocity;
void main() {
  vec3 n=normalize(vNormal);
  if(!gl_FrontFacing)n=-n;
  if(uHasNormal>.5) {
    vec3 q0=dFdx(vWorld),q1=dFdy(vWorld);
    vec2 st0=dFdx(vUv),st1=dFdy(vUv);
    vec3 t=q0*st1.y-q1*st0.y,b=-q0*st1.x+q1*st0.x;
    float inv=inversesqrt(max(max(dot(t,t),dot(b,b)),1e-8));
    vec3 mapped=texture(uNormalMap,vUv).xyz*2.0-1.0;
    mapped.xy*=.65;
    n=normalize(mat3(t*inv,b*inv,n)*mapped);
  }
  vec3 base=uBaseColor;
  if(uHasMap>.5)base*=texture(uBaseMap,vUv).rgb;
  float rough=clamp(uRoughness*(uHasRough>.5?texture(uRoughMap,vUv).g:1.0),.2,1.0);
  float metal=uMetalness*(uHasMetal>.5?texture(uMetalMap,vUv).b:1.0);
  vec3 l=normalize(vec3(uSunDir.x*.6,max(.45,uSunDir.y),uSunDir.z*.6));
  vec3 v=normalize(uCamPos-vWorld);
  float shade=reefShadow(vWorld,n);
  float diffuse=max(dot(n,l),0.0)*mix(.28,1.0,shade);
  float daylight=uDiveLight*(1.0-uDiveNight*.92);
  vec3 colour=base*(vec3(.13,.22,.25)+vec3(.93,.99,.88)*diffuse*1.5)*daylight;
  float spec=pow(max(dot(n,normalize(l+v)),0.0),mix(70.0,6.0,rough));
  colour=mix(colour,colour*.58,metal);
  colour+=mix(vec3(.5,.7,.7),base,metal)*spec*(1.0-rough*.7)*daylight*(.25+metal*.9);
  colour+=base*caustic(vWorld)*max(n.y,.12)*daylight*.32;
  float dist=length(vWorld-uCamPos);
  float lamp=pow(max(dot(-v,uDiveForward),0.0),8.0)*uLamp;
  colour+=base*vec3(.8,.9,1.0)*lamp*(.3+max(dot(n,v),0.0))/(1.0+dist*dist*.005);
  colour=underwaterFog(colour,vWorld,dist);
  outColor=vec4(max(colour,vec3(0.0)),min(dist/400.0,.999));
  outVelocity=vec4((vClip.xy/vClip.w-vPrev.xy/vPrev.w)*.5,dist,1.0);
}`;

function convertMaterial(source) {
  return new THREE.ShaderMaterial({
    name:'Hyper3D Rodin · submerged asset', glslVersion:THREE.GLSL3,
    vertexShader,fragmentShader,side:THREE.DoubleSide,
    uniforms:{...U,uBaseMap:{value:source.map},uNormalMap:{value:source.normalMap},
      uRoughMap:{value:source.roughnessMap},uMetalMap:{value:source.metalnessMap},uMetalness:{value:source.metalness??0},uHasMetal:{value:source.metalnessMap?1:0},uBaseColor:{value:source.color?.clone()||new THREE.Color(1,1,1)},
      uHasMap:{value:source.map?1:0},uHasNormal:{value:source.normalMap?1:0},
      uHasRough:{value:source.roughnessMap?1:0},uRoughness:{value:source.roughness??.8}},
  });
}

export class Hyper3DRelic {
  constructor(app) {
    this.app=app;this.world=app.underwater;this.visible=app.params.get('relic')!=='0';this.navigationRevision=0;
    const requested=app.params.get('asset');
    this.activeId=RELIC_CATALOG.some(a=>a.id===requested)?requested:'gate';
    this.autoVisit=!!requested||app.params.get('view')==='relic'||!app.params.has('site');
    this.root=new THREE.Group();this.root.name='Hyper3D Rodin MCP · four imported assets';this.root.visible=this.visible;
    this.world.scene.add(this.root);this.lastGeneration=-1;
    this.assets=new Map(RELIC_CATALOG.map(config=>[config.id,{...config,status:'loading',group:new THREE.Group(),meshCount:0,error:null}]));
    this.assets.forEach(asset=>{asset.group.name=asset.name;this.root.add(asset.group);});
    this.makeUI();
    const after=app.afterUpdate;
    app.afterUpdate=(...args)=>{after?.(...args);this.update();};
    const write=app.expedition.writeURL.bind(app.expedition);
    app.expedition.writeURL=()=>{write();const url=new URL(location.href);
      url.searchParams.set('relic',this.visible?'1':'0');
      const near=this.nearestAsset();
      if(near){url.searchParams.set('asset',near.id);url.searchParams.set('view','relic');}
      history.replaceState(null,'',url);};
    // Do not surprise someone who starts swimming while a model is downloading.
    app.canvas.addEventListener('pointerdown',()=>{this.autoVisit=false;},{once:true});
    window.addEventListener('keydown',event=>{if(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE'].includes(event.code))this.autoVisit=false;});
    this.ready=Promise.all(RELIC_CATALOG.map(asset=>this.loadAsset(asset.id))).then(()=>this.getState());
  }

  makeUI() {
    this.controls=document.createElement('section');this.controls.className='relic-controls';
    this.controls.setAttribute('aria-label','Rodin 海底藏品');
    this.controls.innerHTML=`<div class="relic-kicker">RODIN · 海底藏品</div>
      <p id="relic-status" role="status" aria-live="polite">正在载入 4 件藏品…</p>
      <div class="relic-destinations">${RELIC_CATALOG.map(asset=>`<button data-relic="${asset.id}" aria-pressed="false" disabled>${asset.name}<span>载入中</span></button>`).join('')}</div>
      <div class="relic-buttons"><button id="relic-compare" aria-pressed="false" disabled>对比原海洋</button><button id="relic-info">模型来源</button><button id="relic-retry" hidden>重试未载入</button></div>`;
    this.app.expedition.root.appendChild(this.controls);
    const dialog=document.createElement('dialog');dialog.className='dive-help relic-about';dialog.setAttribute('aria-labelledby','relic-about-title');
    dialog.innerHTML=`<h2 id="relic-about-title">海底藏品</h2><p>石门、石碑、木船残骸和宝箱，均由 Hyper3D Rodin MCP 实际生成，再接入这片可探索的海洋。</p>
      <ul>${RELIC_CATALOG.map(asset=>`<li><a href="https://hyper3d.ai/workspace/rodin/${asset.generationId}" target="_blank" rel="noopener noreferrer">${asset.name} · 查看生成结果 ↗</a></li>`).join('')}</ul>
      <p>点击藏品名称前往观察。用「对比原海洋」隐藏或显示全部新增模型，比较同一视角下的变化。</p>
      <p>海洋、天气和生物来自 <a href="https://github.com/emollick/abyssal-living-deep" target="_blank" rel="noopener noreferrer">emollick / ABYSSAL — The Living Deep</a>，基于 <a href="https://github.com/Token-Gremlin/natural-disasters" target="_blank" rel="noopener noreferrer">Token-Gremlin 的 ABYSSAL</a>，保留 MIT 许可。</p>
      <p>拖动画面环顾，WASD 游动，Q / E 下潜与上浮。H 隐藏或恢复界面。手机可使用屏幕游动按钮。</p>
      <p>藏品是静态模型展示，尚未加入开门、开箱、拾取或模型碰撞玩法。</p><button class="relic-close">返回探索</button>`;
    document.body.appendChild(dialog);
    dialog.querySelector('button').onclick=()=>dialog.close();
    this.controls.querySelector('#relic-info').onclick=()=>dialog.showModal();
    this.controls.querySelectorAll('[data-relic]').forEach(button=>button.onclick=()=>this.visit(button.dataset.relic));
    this.controls.querySelector('#relic-compare').onclick=()=>this.setVisible(!this.visible);
    this.controls.querySelector('#relic-retry').onclick=()=>this.assets.forEach(asset=>{if(asset.status==='error')this.loadAsset(asset.id);});
  }

  async loadAsset(id) {
    const asset=this.assets.get(id);asset.status='loading';asset.error=null;this.updateStatus();
    try {
      const gltf=await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/${asset.file}`);
      const model=gltf.scene;model.updateMatrixWorld(true);
      const fit=fitRelic(new THREE.Box3().setFromObject(model),asset);
      model.scale.multiplyScalar(fit.scale);model.position.copy(fit.offset);
      const converted=new Map();
      model.traverse(object=>{if(!object.isMesh)return;asset.meshCount++;
        const convert=material=>{if(!converted.has(material))converted.set(material,convertMaterial(material));return converted.get(material);};
        object.material=Array.isArray(object.material)?object.material.map(convert):convert(object.material);
      });
      asset.model=model;asset.size=fit.size;asset.group.add(model);asset.group.rotation.y=asset.rotation;
      asset.status='ready';this.placeAsset(asset);
      if(id===this.activeId&&this.autoVisit&&this.navigationRevision===0&&!this.app.cine.free&&!this.app.expedition.travel)this.visit(id,{reveal:false});
    }catch(error){asset.status='error';asset.error=String(error.message);console.warn(`Rodin ${id} load failed:`,error);}
    this.updateStatus();return this.getState();
  }

  placeAsset(asset) {
    const placement=relicPlacement(this.world,asset,asset.size);
    asset.group.position.copy(placement.position);asset.target=placement.target;asset.pose=placement.pose;
    this.world.shadowDirty=true;
  }
  nearestAsset() {
    let nearest=null,distance=Infinity;
    for(const asset of this.assets.values()){
      if(asset.status!=='ready')continue;
      const d=this.app.camera.position.distanceTo(asset.target),radius=Math.max(17,asset.size.length()*1.8);
      if(d<radius&&d<distance){nearest=asset;distance=d;}
    }
    return nearest;
  }
  visit(id=this.activeId,{reveal=true}={}) {
    requireRelic(id);const asset=this.assets.get(id);
    if(asset.status!=='ready')throw new Error(`${asset.name}尚未载入`);
    this.navigationRevision++;this.activeId=id;this.autoVisit=false;
    const e=this.app.expedition;
    e.watch?.toggle(false);e.floatAtSurface=false;e.currentPlace=null;e.placeLabel=null;
    e.setSwim(false);this.world.select(asset.biome);e.resetView(asset.pose);
    if(reveal){this.visible=true;this.root.visible=true;}
    this.world.shadowDirty=true;this.app.post.reset=true;e.writeURL();this.updateStatus();this.update();return this.getState();
  }
  setVisible(visible) {
    if(typeof visible!=='boolean')throw new TypeError('visible must be boolean');
    this.visible=visible;this.root.visible=visible;this.world.shadowDirty=true;this.app.post.reset=true;
    this.updateStatus();this.app.expedition.writeURL();return this.getState();
  }
  updateStatus() {
    const all=[...this.assets.values()],ready=all.filter(a=>a.status==='ready').length,failed=all.filter(a=>a.status==='error').length;
    this.state=ready===all.length?'ready':ready?'partial':failed===all.length?'error':'loading';
    this.controls.querySelector('#relic-status').textContent=failed?`${ready}/4 件已载入 · ${failed} 件暂不可用`:ready<4?`正在载入藏品 · ${ready}/4`:this.visible?'4 件 Rodin 藏品 · 点击名称前往':'对比视图 · 已隐藏 4 件 Rodin 藏品';
    for(const asset of all){const button=this.controls.querySelector(`[data-relic="${asset.id}"]`);button.disabled=asset.status!=='ready';button.querySelector('span').textContent=asset.status==='ready'?'前往观察':asset.status==='error'?'未载入':'载入中';}
    const compare=this.controls.querySelector('#relic-compare');compare.disabled=ready===0;compare.textContent=this.visible?'对比原海洋':'显示 Rodin 藏品';compare.setAttribute('aria-pressed',String(!this.visible));
    this.controls.querySelector('#relic-retry').hidden=failed===0;
  }
  update() {
    if(this.lastGeneration!==this.world.generation){for(const asset of this.assets.values())if(asset.status==='ready')this.placeAsset(asset);this.lastGeneration=this.world.generation;}
    const near=this.nearestAsset();
    for(const button of this.controls.querySelectorAll('[data-relic]'))button.setAttribute('aria-pressed',String(button.dataset.relic===near?.id));
    if(near&&!this.app.expedition.travel&&!this.app.expedition.watch?.open){
      document.getElementById('dive-title').textContent=this.visible?near.title:'加入 Rodin 藏品之前';
      document.getElementById('dive-subtitle').textContent=this.visible?near.description:'同一片海洋，同一个视角。';
    }
  }
  getState(){return {status:this.state,visible:this.visible,activeId:this.activeId,nearAsset:this.nearestAsset()?.id??null,
    assets:[...this.assets.values()].map(asset=>({id:asset.id,name:asset.name,status:asset.status,generationId:asset.generationId,meshCount:asset.meshCount,error:asset.error}))};}
}
