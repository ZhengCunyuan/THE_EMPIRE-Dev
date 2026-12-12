import * as THREE from 'three';
export function mountReflection(scene, renderer){
  function buildChiaroscuroIBL() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x010103);

    // 中心狭窄冷白星光反射带
    const centerSlit = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.55, 1.57, 2.25), side: THREE.DoubleSide })
    );
    centerSlit.position.set(0, 0.5, -16);
    envScene.add(centerSlit);

    // 顶部极细冷银轮廓反射条
    const topStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 2.2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.68, 0.70, 1.05), side: THREE.DoubleSide })
    );
    topStrip.position.set(0, 16, -2);
    topStrip.rotation.x = Math.PI * 0.5;
    envScene.add(topStrip);

    // 两道柔窄天光在垂直肋板上形成掠射反光。
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 16),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.8, 3.3), side: THREE.DoubleSide }));
      strip.position.set(6.0 * side, 0, -14);
      strip.lookAt(0, 0, 0);
      envScene.add(strip);
    }
    const rt = pmrem.fromScene(envScene, 0.04);
    envScene.children.forEach((card) => { card.geometry.dispose(); card.material.dispose(); });
    pmrem.dispose();
    return rt.texture;
  }
  scene.environment = buildChiaroscuroIBL();
  scene.environmentIntensity = 0.85;
}
