import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { opticalGlow } from './firmament.js?v=40';

function gateCoating(shader) {
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
    '#include <roughnessmap_fragment>\nroughnessFactor=max(.45,roughnessFactor);');
}
const dimensions=23.5;
const smooth=(a,b,v)=>T.MathUtils.smoothstep(v,a,b);

export class TransitGate {
  constructor(scene,manager) {
    this.root=new T.Group();
    this.root.scale.setScalar(dimensions);
    scene.add(this.root);
    this.stages=Array.from({length:5},()=>({parts:new Map(),glints:[]}));
    this.ready=new GLTFLoader(manager).loadAsync('./models/gate_v37.glb').then(({scene:model})=>{
      this.root.add(model);
      this.structure=model;
      model.traverse(node=>{
        if(!node.isMesh) return;
        let stage;
        for(let p=node; p; p=p.parent){
          const match=/Induction.*?arch.*?0([1-5])/i.exec(p.name);
          if(!match) continue;
          stage=this.stages[Number(match[1])-1];
          stage.z=p.position.z-.5;
          break;
        }
        const m=node.material;
        m.roughness=Math.max(m.roughness,.61);
        // Original coat texture remains in place. Widen tight specular lobes at grazes.
        m.onBeforeCompile=gateCoating;
        m.envMapIntensity=.58;
        if(!stage || !/^(flux|line|glass|silver|ti|haze)$/.test(m.name))return;
        if(!stage.parts.has(m.name)) {
          const material=m.clone();
          material.onBeforeCompile=gateCoating;
          stage.parts.set(m.name,material);
        }
        node.material=stage.parts.get(m.name);
      });
      for(const stage of this.stages) {
        if(!stage.parts.has('flux'))throw new Error('Missing induction arch flux rail');
        for(const side of [-1,1]){
          for(const [size,stretch] of [[3.9,1],[.145,29]]){
            const flare=opticalGlow(0x84c8ff,size,stretch);
            flare.position.set(side*4.86,0,stage.z+.16);
            stage.glints.push(flare);
            this.root.add(flare);
          }
        }
      }
    });
    this.wave=new T.PointLight(0x8fcbff,0,390,2);
    this.root.add(this.wave);
  }
  update(time,shipZ,speed,fit) {
    this.root.scale.x=dimensions*fit;
    let peak=0;
    for(const [i,stage] of this.stages.entries()){
      // Measure the actual axial distance. No timeouts or independent animation clock.
      const gap=shipZ-(this.root.position.z+stage.z*dimensions);
      const flash=smooth(-65,-5,gap)*(1-smooth(9,62,gap));
      const wake=(1-smooth(20,80,gap))*smooth(-350,-160,gap);
      peak=Math.max(peak,flash);
      for(const [name,m] of stage.parts){
        const rail=name==='line'||name==='flux';
        const level=rail?(.055+.018*Math.sin(time*1.35-i*.81)+wake*.74+flash*6.3)
          : (flash*.32+wake*.038)*(name==='glass'?1.7:1);
        m.emissive.setRGB(level*.23,level*.57,level);
      }
      for(const s of stage.glints){
        s.visible=flash+wake>.002;
        s.material.opacity=flash*.91+wake*.22;
        s.material.color.setRGB(1.6,3.5,5.2);
      }
    }
    this.wave.position.z=(shipZ-this.root.position.z-48)/dimensions;
    this.wave.intensity=11000*peak*speed;
  }
}
