import * as T from 'three';
import { makeWorld } from './orbital_bodies.js?v=40';

const TAU = Math.PI * 2;
function sequence(seed) {
  return () => (seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296;
}

// Radiance sprites share the hardware depth buffer, including the star behind the gate.
export function opticalGlow(color, size, stretch = 1) {
  const sprite = new T.Sprite(new T.SpriteMaterial({
    color, blending:T.AdditiveBlending, depthWrite:false, transparent:true,
    map: halo(), fog:false,
  }));
  sprite.scale.set(size * stretch, size, 1);
  return sprite;
}
let texture;
function halo() {
  if (texture) return texture;
  const pixels = new Uint8Array(256 * 256);
  for(let i=0;i<pixels.length;i++) {
    const r = Math.hypot((i%256-127.5)/128,(Math.floor(i/256)-127.5)/128);
    pixels[i] = Math.round(255 * Math.max(0,1-r)**3 * Math.exp(-3*r));
  }
  // Use a grayscale RGBA texture so sprite radiance is independent of texture swizzle.
  const data = new Uint8Array(pixels.length*4);
  for(let i=0;i<pixels.length;i++) data.set([255,255,255,pixels[i]],4*i);
  texture = new T.DataTexture(data,256,256);
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export class Firmament {
  constructor(scene, manager) {
    const map = new T.TextureLoader(manager).load('./assets/veil.jpg');
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.MirroredRepeatWrapping;
    this.sky = new T.Mesh(new T.SphereGeometry(30500,64,36),new T.ShaderMaterial({
      uniforms: {veil:{value:map}}, side:T.BackSide, depthWrite:false,
      vertexShader:`varying vec3 v;
        void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform sampler2D veil; varying vec3 v;
        void main() {
          vec3 d = normalize(v);
          vec2 uv = vec2(atan(d.x,-d.z)*.70+.50,asin(d.y)*1.09+.665);
          // Keep a quieter window in the dust lane behind the logotype.
          vec3 color = texture2D(veil,uv).rgb;
          vec3 ash = texture2D(veil,uv*vec2(-.81,.68)+vec2(.89,-.44)).rgb;
          float high = smoothstep(-.72,-.24,d.y);
          float aperture = smoothstep(.055,.36,length(vec2(d.x,(d.y+.07)*1.28)));
          color *= mix(.32,.76,high) * mix(1.,.24+.76*aperture,high);
          color += vec3(.075,.084,.13)*ash + vec3(.0013,.0017,.0038);
          float veilLight=length((d.xy-vec2(-.31,.16))*vec2(.84,1.1));
          color+=vec3(.035,.013,.004)*exp(-4.8*veilLight)*(1.+3.*ash);
          // Cool shadow masses against a narrow ochre dust ridge.
          float dust = dot(color,vec3(.28,.58,.14));
          float ridge = exp(-5.*abs(d.x*.41+d.z*.73+.56));
          color = mix(color, dust*vec3(1.41,.84,.51),ridge*.54);
          gl_FragColor=vec4(color,1.);
        }`
    }));
    // Render after opaque worlds so occluded background pixels can skip the shader.
    this.sky.renderOrder=100;
    scene.add(this.sky);
    const rand = sequence(91987);
    const points=[],colors=[],sizes=[];
    for (let i=0;i<43600;i++) {
      const theta=TAU*rand(), h=2*rand()-1, r=Math.sqrt(1-h*h);
      const depth=14000+rand()*12000;
      points.push(depth*r*Math.sin(theta),depth*h,depth*r*Math.cos(theta));
      const k=rand(), e=.15+2.1*Math.pow(rand(),6);
      colors.push(e*(1.1-.48*k),e*(.88+.12*k),e*(.69+.72*k));
      sizes.push(.62+rand()*.64+Math.pow(rand(),13)*2.4);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setAttribute('spectrum',new T.Float32BufferAttribute(colors,3));
    geo.setAttribute('diameter',new T.Float32BufferAttribute(sizes,1));
    this.stars=new T.Points(geo,new T.ShaderMaterial({
      transparent:true,depthWrite:false, blending:T.AdditiveBlending,
      uniforms:{pixels:{value:1}},
      vertexShader:`attribute vec3 spectrum; attribute float diameter; varying vec3 tint;
        uniform float pixels;
        void main(){ tint=spectrum*.72; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          gl_PointSize=max(1.1,diameter*1.7*pixels); }`,
      fragmentShader:`varying vec3 tint;
        void main(){float d=length(gl_PointCoord-.5);
          gl_FragColor=vec4(tint,exp(-30.*d*d));}`
    }));
    this.stars.frustumCulled=false;
    this.stars.renderOrder=-10;
    scene.add(this.stars);

    this.horizon=new T.Group();
    scene.add(this.horizon);
    this.crown=makeWorld(1,2220,manager,true);
    this.crown.position.set(5130,2570,-7450);
    this.globe=makeWorld(1,4480,manager,true,true);
    this.globe.position.set(7120,-8710,-5800);
    this.moon=makeWorld(2,825,manager,false);
    this.moon.position.set(-3830,-3550,-5720);
    this.horizon.add(this.crown,this.globe,this.moon);

    // Warm stellar disc, aureole, and anamorphic diffraction spike.
    const sun=new T.Group();
    sun.position.set(-2670,1370,-7400);
    for(const [size,stretch,lum] of [[6600,1,.41],[2050,1,1.6],[380,1,8],[96,97,1.18],[34,165,1.55]]){
      const sprite=opticalGlow(0xffb273,size,stretch);
      sprite.material.color.multiplyScalar(lum);
      sun.add(sprite);
    }
    this.horizon.add(sun);

    // The rocky belt is far below the play plane. Its nearer fragments have real parallax.
    const shape=new T.IcosahedronGeometry(1,1);
    const pos=shape.attributes.position;
    for(let i=0;i<pos.count;i++) {
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const k=1+.26*Math.sin(8*x+3*y)*Math.cos(7*z-2*y);
      pos.setXYZ(i,x*k,y*k*.72,z*k*.89);
    }
    shape.computeVertexNormals();
    const belt=new T.InstancedMesh(shape,new T.MeshStandardMaterial({
      color:0x493d34,roughness:.87,flatShading:true,metalness:.12}),1300);
    const part=new T.Object3D();
    for(let i=0;i<belt.count;i++) {
      const x=(rand()-.5)*10100, z=(rand()-.5)*1220+810-x*.54;
      part.position.set(x,-460-rand()*1600,z-1450+rand()*900);
      part.rotation.set(rand()*TAU,rand()*TAU,rand()*TAU);
      part.scale.setScalar(1+rand()*3.7+Math.pow(rand(),16)*39);
      part.updateMatrix();
      belt.setMatrixAt(i,part.matrix);
    }
    this.horizon.add(belt);

    const streaks=[];
    for(let i=0;i<1500;i++) {
      const a=rand()*TAU, r=21+rand()*300, z=rand()*1250-100;
      const x=Math.cos(a)*r,y=Math.sin(a)*r;
      streaks.push(x,y,z,x,y,z+rand()*17+1);
    }
    const lanes=new T.BufferGeometry();
    lanes.setAttribute('position',new T.Float32BufferAttribute(streaks,3));
    this.dust=new T.LineSegments(lanes,new T.LineBasicMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,color:0xa6c8ed}));
    this.horizon.add(this.dust);
  }
  update(camera,time,speed,pixels) {
    this.sky.position.copy(camera.position);
    this.stars.material.uniforms.pixels.value=pixels;
    this.crown.userData.tick(time,1);
    this.globe.userData.tick(time,1);
    this.moon.userData.tick(time,1);
    this.dust.visible=speed>.01;
    this.dust.material.opacity=.37*speed;
  }
}
