// One perspective camera from the transit assembly to the live C simulation.
// C (x,y) is Three (x,0,z). Altitude and attitude are visual only.
import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { setupTitle } from './title_fleet_3d.js?v=40';
import { mountReflection } from './lighting.js?v=40';
import { Shipyard } from './shipyard.js?v=40';
import { Squadrons } from './squadrons.js?v=40';
import { OrbitalBodies } from './orbital_bodies.js?v=40';
import { BattleEffects } from './battle_effects.js?v=40';
import { TransitGate } from './transit.js?v=40';
import { Firmament } from './firmament.js?v=40';
import { Tactical } from './tactical.js?v=40';

const smooth=(a,b,v)=>T.MathUtils.smoothstep(v,a,b);
const mix=T.MathUtils.lerp;
const tilt=.845;
const duration=4.55;

export class SpaceRenderer {
  constructor(canvas) {
    const renderer=this.renderer=new T.WebGLRenderer({
      canvas,alpha:false,antialias:false,powerPreference:'high-performance',
    });
    renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=.81;
    const scene=this.scene=new T.Scene();
    scene.background=new T.Color(0x010306);
    this.camera=new T.PerspectiveCamera(42,1,1,40000);
    const key=this.key=new T.DirectionalLight(0xffdfbc,2.75);
    key.position.set(-.75,.43,-.46);
    const fill=this.fill=new T.DirectionalLight(0xadcfff,1.05);
    fill.position.set(.72,.48,.42);
    this.rim=new T.DirectionalLight(0xb3c6ff,.75);
    this.rim.position.set(-.27,.27,-1);
    scene.add(key,fill,this.rim,new T.HemisphereLight(0xd6e3ff,0x795956,.39));
    mountReflection(scene,renderer);
    const composer=this.composer=new EffectComposer(renderer);
    this.bloom=new UnrealBloomPass(new T.Vector2(640,360),.53,.56,.85);
    composer.addPass(new RenderPass(scene,this.camera));
    composer.addPass(this.bloom);
    // Keep the battle pass pixel-aligned. Never average adjacent pixels or frames.
    const output=new OutputPass();
    output.material.fragmentShader=output.material.fragmentShader.replace('// tone mapping', `
      vec2 axis=vUv-.5;
      gl_FragColor.rgb*=1.-.80*dot(axis,axis);
    `);
    composer.addPass(output);

    this.tactical=new Tactical(document.getElementById('tacticalOverlay'));
    this.veil=document.getElementById('titleDarkVeil');
    this.screen=document.getElementById('titleScreen');
    this.zoom=this.currentZoom=1;
    this.pointer=new T.Vector2();
    this.drift=new T.Vector2();
    this.aimRay=new T.Raycaster();
    this.plane=new T.Plane(new T.Vector3(0,1,0),0);
    this.cursor=new T.Vector3();
    this.center=new T.Vector3();
    this.last=performance.now();
    const manager=new T.LoadingManager();
    const textures=new Promise(resolve=>{manager.onLoad=resolve;});
    this.sky=new Firmament(scene,manager);
    this.gate=new TransitGate(scene,manager);
    this.yard=new Shipyard(manager);
    this.bodies=new OrbitalBodies(scene,manager);
    this.effects=new BattleEffects(scene);
    this.ready=Promise.all([this.gate.ready,this.yard.ready,textures]).then(()=>{
      this.fleet=new Squadrons(scene,this.yard);
      // Warm both the opening and tactical programs on the composer's HDR target.
      // Doing this after a launch click interrupts the fly-through on integrated GPUs.
      this.anchor(null);
      this.approach(null,0,.016,0);
      this.bodies.update(this.pending,0,.016,1);
      if(this.pending?.fleets?.[0])this.fleet.play(this.pending,this.pending.fleets[0],0,.016,false);
      this.effects.prime();
      this.renderer.setRenderTarget(this.composer.readBuffer);
      this.renderer.compile(this.scene,this.camera);
      this.bodies.update(this.pending,0,.016,.5);
      this.renderer.compile(this.scene,this.camera);
      this.renderer.setRenderTarget(null);
      this.sky.update(this.camera,0,1,this.pixels);
      this.gate.update(0,this.gate.root.position.z,1,1);
      this.composer.render();
      this.camera.position.set(this.center.x,510,this.center.z+430);
      this.camera.rotation.x=-tilt;
      this.composer.render();
      this.tactical.draw(this.pending,this.camera,null,false,.01);
      this.pending=null;
      this.loaded=true;
    });
    setupTitle(this);
  }
  resize(){
    const w=innerWidth,h=Math.max(1,innerHeight);
    // Match the physical framebuffer through 1080p, including Windows scaling.
    const pr=Math.min(devicePixelRatio,2,Math.sqrt(2560000/(w*h)));
    this.camera.aspect=w/h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w,h,false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w,h);
    const factor=Math.min(pr,830/w,610/h);
    this.bloom.setSize(Math.round(w*factor),Math.round(h*factor));
    this.pixels=Math.max(.78,pr*h/1080);
    this.tactical.resize(w,h,Math.min(2,devicePixelRatio));
  }
  resetTitle(){
    this.mode='title';
    this.observer=null;

    this.intro=performance.now();
    this.veil.style.opacity='1';
    this.tactical.draw(null,this.camera,null,false,0);
    this.effects.reset();
    this.fleet.reset();
    this.zoom=this.currentZoom=1;
    this.anchored=false;
    this.lastFrame=-1;
    this.drift.set(0,0);
  }
  startCameraArrival(){
    this.mode='transit';

    this.flightTime=0;
  }
  screenToWorld(x,y){
    this.aimRay.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},this.camera);
    if(this.aimRay.ray.intersectPlane(this.plane,this.cursor))return {x:this.cursor.x,y:this.cursor.z};
    return {x:this.center.x,y:this.center.z};
  }
  anchor(p){
    const {x,y}=p||{x:2400,y:1800};
    this.fleet.spawn.set(x,0,y);
    this.center.copy(this.fleet.spawn);
    this.sky.horizon.position.copy(this.center);
    this.sky.stars.position.copy(this.center);
    this.gate.root.position.set(x,1,y+735);
    this.anchored=!!p;
  }
  approach(p,t,dt,elapsed){
    const {camera,fleet}=this;
    const a=fleet.spawn;
    const fit=T.MathUtils.clamp(camera.aspect/1.63,.33,1);
    const slide=smooth(.04,1.2,elapsed);
    const u=T.MathUtils.clamp((elapsed-.13)/4.12,0,1);
    const progress=u*u*u*(u*(u*6-15)+10);
    const shipZ=a.z+965*(1-progress);
    const lift=smooth(2.69,4.48,elapsed);
    const speed=smooth(.5,1.52,elapsed)*(1-smooth(2.75,3.74,elapsed));
    this.drift.lerp(this.pointer,1-Math.exp(-dt*2.8));
    const dx=this.drift.x*(1-slide),dy=this.drift.y*(1-slide);
    const idle=(1-slide)*Math.cos(t*.29);
    const room=1-fit;
    // Carrier dolly first, overhead tactical boom only after the stern has cleared arch 5.
    const tail=mix(145,152,slide)+room*36;
    const pivotY=mix(49,35,slide)-room*13;
    const pitch=mix(.094,.115,slide)-.04*room;
    // Interpolate boom radius and angle around the moving flagship. Interpolating
    // world coordinates independently lets the stern drop out of frame mid-lift.
    const distance=mix(Math.hypot(tail,pivotY),664,lift);
    const orbit=mix(Math.atan2(pivotY,tail),tilt,lift);
    camera.position.set(a.x+fit*(dx*9+idle*1.6),
      distance*Math.sin(orbit)+dy*3+idle*.55,
      shipZ+distance*Math.cos(orbit));
    camera.rotation.set(-mix(pitch+dy*.006,tilt,lift),dx*.006,
      Math.sin(Math.PI*lift)*.034,'YXZ');
    if(this.mode==='title'){
      this.screen.style.setProperty('--emp-mx',dx.toFixed(3));
      this.screen.style.setProperty('--emp-my',dy.toFixed(3));
    }
    this.gate.structure.visible=true;
    this.gate.update(t,shipZ,speed,fit);
    fleet.transit(t,elapsed,progress,shipZ,fit,p);
    this.bloom.enabled=true;
    this.bloom.strength=(.32+.16*speed)*(1-lift);
    this.rim.intensity=.52+1.1*speed;
    this.key.intensity=2.75+1.42*lift;
    this.fill.intensity=1.05+.55*lift;
    return speed;
  }
  // Grab a point on the play plane so zoom and perspective do not change drag speed.
  panTo(x,y){
    if (!this.observer) return;
    this.observer.x=T.MathUtils.clamp(x,0,this.mapW);
    this.observer.y=T.MathUtils.clamp(y,0,this.mapH);
  }
  fly(p,dt,state){
    if(!p.alive){
      this.mapW=state.mapW;
      this.mapH=state.mapH;
      if(!this.observer){
        this.observer={x:p.x,y:p.y};
        this.zoom=.55;
      }
    } else this.observer=null;
    // Local emissive shaders replace the multi-resolution blur chain in flight.
    this.bloom.enabled=false;
    this.gate.structure.visible=false;
    for(const {body} of this.fleet.wings)body.visible=false;
    this.gate.wave.intensity=0;
    this.currentZoom=T.MathUtils.damp(this.currentZoom,this.zoom,7,dt);
    const dist=664/this.currentZoom;
    const angle=tilt-.217*smooth(1,2.25,this.currentZoom);
    this.key.intensity=4.17;
    this.fill.intensity=1.60;
    // Ship, reticle and camera share a single interpolated reference point.
    // Impact feedback stays on the hull, never on the player's view.
    const focus=this.observer || p;
    this.center.set(focus.x,0,focus.y);
    this.camera.position.set(focus.x, Math.sin(angle)*dist, focus.y+Math.cos(angle)*dist);
    this.camera.rotation.set(-angle,0,0,'YXZ');
  }
  render(state,pointer,godView){
    if(!this.loaded||!this.mode){this.pending=state;return;}
    const now=performance.now(),dt=Math.min(.09,Math.max(.001,(now-this.last)*.001));
    this.last=now;
    const t=(now-this.intro)*.001;
    const p=state?.fleets?.find(f=>f.id===0);
    const reset=!!state && (state.frame<this.lastFrame || this.lastLesson!==state.lesson);
    this.lastLesson=state?.lesson;
    if(!this.anchored||reset){
      if(reset){this.fleet.reset();this.effects.reset();}
      this.anchor(p);
    }
    this.lastFrame=state?.frame??-1;
    if(this.mode==='transit')this.flightTime+=dt;
    const elapsed=this.mode==='live'?duration+smooth(0,.35,(now-this.endTime)*.001):
      this.mode==='transit'?this.flightTime:0;
    if(this.mode==='transit'&&elapsed>=duration&&p){
      this.mode='live';
      this.endTime=now;
      window.TitleScreen.finishLaunch();
    }
    const live=this.mode==='live';
    if(t<1.9||this.veil.style.opacity!=='0')this.veil.style.opacity=String(1-smooth(0,1.8,t));
    let speed=0;
    if(!live) speed=this.approach(p,t,dt,elapsed);
    else if(p)this.fly(p,dt,state);
    const reveal=live?1:smooth(2.83,3.85,elapsed);
    this.sky.update(this.camera,t,speed,this.pixels);
    this.bodies.update(state,t,dt,reveal);
    if(p && reveal>.001){
      this.fleet.play(state,p,t,dt,live);
      this.effects.update(state,t,dt,reveal,godView);
    }
    this.composer.render();
    const aim=this.screenToWorld(pointer.x,pointer.y);
    if (elapsed>3.97) {
      this.tactical.draw(state,this.camera,this.observer ? null : aim,godView,smooth(3.97,4.78,elapsed));
    }
    return aim;
  }
}
