import * as T from 'three';
import { opticalGlow } from './firmament.js?v=37';

const lerp=T.MathUtils.lerp;
const smooth=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const forward=heading=>-Math.PI/2-heading;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const hull=new T.MeshStandardMaterial({color:0x676e77,metalness:.8,roughness:.31});
const casing=new T.MeshStandardMaterial({color:0xd7bc89,metalness:.84,roughness:.3});
const carbon=new T.MeshStandardMaterial({color:0x252a33,metalness:.75,roughness:.4});
const iris=new T.TorusGeometry(6,.35,6,48);
const jewel=new T.OctahedronGeometry(2.9);
const fin=new T.CylinderGeometry(.32,1.08,7,5);
const flange=new T.CylinderGeometry(4.6,3.2,1.02,10);
const materials=new Map();
function signal(color) {
  if(!materials.has(color)) materials.set(color,new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(2.5)}));
  return materials.get(color);
}
function relic(passive){
  const g=new T.Group(),c=passive?0xffb551:0x67d9ff;
  const core=new T.Mesh(jewel,signal(c));
  core.scale.y=passive?1.1:1.8;
  const glow=opticalGlow(c,38);
  const inner=new T.Mesh(iris,casing);
  inner.rotation.set(.5,.48,1.1);
  const equator=new T.Mesh(iris,hull);
  equator.rotation.x=1.29;
  equator.scale.setScalar(1.23);
  g.add(core,inner,glow,equator);
  for(let i=0;i<3;i++){
    const antenna=new T.Mesh(fin,i?casing:carbon);
    antenna.rotation.z=i*Math.PI*2/3;
    antenna.position.set(-Math.sin(antenna.rotation.z)*7,Math.cos(antenna.rotation.z)*7,0);
    g.add(antenna);
  }
  g.userData.tick=t=>{
    core.rotation.y=-t;
    inner.rotation.y=t*.9;
    glow.material.opacity=.72+.22*Math.cos(t*2.8);
    g.rotation.set(.28+.24*Math.sin(t),t*.38,.38);
  };
  return g;
}
function platform(type,friendly) {
  const g=new T.Group(),lamp=signal(friendly?0x76cffe:0xff6c43);
  for(let i=0;i<4;i++){
    const disk=new T.Mesh(flange,[carbon,hull,casing,lamp][i]);
    disk.position.y=i*1.18;
    disk.scale.setScalar([1.6,1.2,1,.62][i]);
    g.add(disk);
  }
  const mast=new T.Mesh(fin,hull);
  mast.position.y=5;
  g.add(mast);
  if(type===2){
    const lens=new T.Mesh(iris,lamp);
    lens.position.y=7;
    g.add(lens);
  }else{
    for(const side of [-1,1]){
      const boom=new T.Mesh(fin,casing);
      boom.rotation.x=-Math.PI/2;
      boom.position.set(side*2,4,-4);
      boom.scale.y=1.6;
      g.add(boom);
    }
  }
  return g;
}

export class Squadrons {
  constructor(scene,yard){
    this.yard=yard;
    this.scene=scene;
    this.spawn=new T.Vector3();
    this.wings=[[-68,-15,31],[68,-15,31],[-3,-67,19]].map(([x,z,size])=>{
      const body=yard.build('escort');
      scene.add(body);
      return {body,x,z,size};
    });
    this.leader=yard.build('flagship');
    scene.add(this.leader);
    this.actors=new Map();
    this.pool=new Map();
    this.reset();
  }
  reset(){
    this.thrust=0;
    this.bank=0;
    this.shock=0;
    this.lastHP=null;
    this.lastTime=null;
    this.yaw=0;
    this.hideContacts();
  }
  // Pool by silhouette, including faction. Fog can repeatedly remove/reveal the same contact.
  actor(id,kind,build){
    let existing=this.actors.get(id);
    if(existing?.userData.kind!==kind){
      if(existing)this.park(id,existing);
      existing=this.pool.get(kind)?.pop() || build();
      existing.userData.kind=kind;
      existing.userData.theta=null;
      existing.userData.hp=null;
      existing.userData.hit=0;
      this.scene.add(existing);
      this.actors.set(id,existing);
    }
    existing.visible=true;
    return existing;
  }
  park(id,body){
    this.scene.remove(body);
    this.actors.delete(id);
    const k=body.userData.kind;
    if(!this.pool.has(k))this.pool.set(k,[]);
    this.pool.get(k).push(body);
  }
  hideContacts(){
    for(const [id,body] of this.actors)this.park(id,body);
  }
  transit(time,elapsed,progress,shipZ,fit,player) {
    const s=this.spawn;
    const lead=this.leader;
    const departure=smooth(.02,.68,elapsed);
    const rise=smooth(2.62,4.42,elapsed);
    const dir=wrap(forward(player?.heading??0));
    this.yaw=dir*rise;
    lead.visible=true;
    lead.position.set(s.x,lerp(2+Math.sin(time*.83)*.92,2,progress),shipZ);
    lead.rotation.set(.01*(1-rise),this.yaw,Math.sin(rise*Math.PI)*.36*Math.sign(dir)+.015*Math.cos(time)*(1-rise),'YXZ');
    lead.scale.setScalar(lerp(55*fit,52,rise));
    lead.userData.drive(time,.15+departure*.84*(1-rise),departure*(1-rise));
    for(const [i,{body,x,z,size}] of this.wings.entries()){
      const firing=smooth(.02+i*.125,.5+i*.125,elapsed);
      const split=smooth(2.45+i*.06,4.35,elapsed);
      const side=Math.sign(x);
      const away=split*(i===2?390:690);
      body.visible=split<.999;
      body.position.set(s.x+fit*x*(1-.37*progress)+side*away,
        (i===2?9:2)+1.3*Math.sin(time*.82+i*1.4)+split*145,shipZ+z+18*progress-split*690);
      body.scale.setScalar(size*fit);
      body.rotation.set(.036+.15*split,-x*.002*(1-progress)-side*.79*split,
        .055*side*Math.cos(time*.4+i)-.74*side*Math.sin(split*Math.PI),'YXZ');
      body.userData.drive(time,.22+.74*firing,firing);
    }
  }
  play(st,p,t,dt,live) {
    if(live){
      const d=wrap(forward(p.heading)-this.yaw);
      this.yaw+=d*(1-Math.exp(-dt*8.5));
      this.bank=T.MathUtils.damp(this.bank,T.MathUtils.clamp(-d*.74,-.62,.62),7.2,dt);
      if(this.lastTime!==st.frame){
        const speed=this.lastTime==null?0:Math.hypot(p.x-this.lastX,p.y-this.lastY)*60/Math.max(1,st.frame-this.lastTime);
        this.targetThrust=Math.min(1,speed/Math.max(1,p.spd));
        this.lastX=p.x;
        this.lastY=p.y;
        this.lastTime=st.frame;
      }
      this.thrust=T.MathUtils.damp(this.thrust,this.targetThrust||0,8,dt);
      this.shock=p.hp<(this.lastHP??p.hp) ? .84 : this.shock*Math.exp(-dt*7);
      this.lastHP=p.hp;
      const lead=this.leader;
      lead.visible=!!p.alive;
      lead.scale.setScalar(52);
      lead.position.set(p.x,2+Math.sin(t*1.38)*.72,p.y);
      lead.rotation.set(.035*this.thrust,this.yaw,this.bank,'YXZ');
      lead.userData.drive(t,this.thrust,Math.min(1,Math.max(0,p.spd/165-1))*this.thrust,this.shock);
    }
    for(const body of this.actors.values())body.visible=false;
    const friend=id=>id===0 || (p.ally>=0 && st.fleets.some(f=>f.id===id && f.ally===p.ally));
    for(const f of st.fleets) {
      if(!f.alive||f.id===0)continue;
      const role=friend(f.id)?'ally':'enemy';
      const obj=this.actor('f'+f.id,role,()=>this.yard.build(role));
      const u=obj.userData;
      const goal=forward(f.heading);
      const d=wrap(goal-(u.theta??goal));
      u.theta=(u.theta??goal)+d*(1-Math.exp(-dt*9.5));
      u.hit=f.hp<(u.hp??f.hp) ? .9 : (u.hit||0)*Math.exp(-dt*7);
      u.hp=f.hp;
      obj.position.set(f.x,2+Math.sin(t+f.id),f.y);
      obj.scale.setScalar(45);
      obj.rotation.set(.025,u.theta,T.MathUtils.clamp(-d*.48,-.5,.5),'YXZ');
      u.drive(t,.62,0,u.hit);
    }
    for(const r of st.resources||[]){
      const obj=this.actor('r'+r.id,'crystal'+r.passive,()=>relic(r.passive));
      obj.position.set(r.x,2+Math.sin(t*1.8+r.id)*1.7,r.y);
      obj.userData.tick(t+r.id);
    }
    for(const u of st.units||[]){
      const flying=u.type===1||u.type===3;
      const isFriend=friend(u.owner);
      const obj=this.actor('u'+u.id,'deployed'+u.type+isFriend,()=>flying?
        this.yard.build(isFriend?'escort':'enemy'):platform(u.type,isFriend));
      obj.position.set(u.x,2+Math.sin(t+u.id),u.y);
      obj.rotation.y=u.type===2?t:forward(u.angle||0);
      if(flying){
        obj.scale.setScalar(u.type===1?17:39);
        obj.userData.drive(t,.44,u.firing ? .5 : 0);
      }
    }
    for(const [key,obj] of this.actors)if(!obj.visible)this.park(key,obj);
  }
}
