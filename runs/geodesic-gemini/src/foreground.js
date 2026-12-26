import { getProbeWorldPosition, getMoonWorldPosition } from './timeline.js';

function createDiskEnvMap(renderer) {
  const w = 128;
  const h = 64;
  const data = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const lat = (v - 0.5) * Math.PI;
    const eqBand = Math.exp(-lat * lat * 32.0);
    const wideHalo = Math.exp(-lat * lat * 5.0);
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const lon = u * Math.PI * 2;
      const approach = Math.max(0, Math.sin(lon));
      const recede = Math.max(0, -Math.sin(lon));

      const r = 0.04 + wideHalo * (0.28 + 0.7 * recede) + eqBand * (2.6 * approach + 1.45 * recede + 0.6);
      const g = 0.05 + wideHalo * (0.30 + 0.35 * recede) + eqBand * (2.9 * approach + 0.68 * recede + 0.4);
      const b = 0.09 + wideHalo * (0.42 + 0.55 * approach) + eqBand * (3.8 * approach + 0.22 * recede + 0.3);

      const idx = (y * w + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 1.0;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRt = pmrem.fromEquirectangular(tex);
  tex.dispose();
  pmrem.dispose();
  return envRt.texture;
}

function createFoilTextures() {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  ctx.fillStyle = '#e5ae42';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let seed = 48271;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 480; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 24;
    const lum = Math.floor(175 + rand() * 80);
    ctx.fillStyle = `rgba(${lum}, ${Math.floor(lum * 0.74)}, ${Math.floor(lum * 0.24)}, 0.36)`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * r * 2, y + (rand() - 0.5) * r * 2);
    ctx.lineTo(x + (rand() - 0.5) * r * 2, y + (rand() - 0.5) * r * 2);
    ctx.closePath();
    ctx.fill();

    const bv = Math.floor(55 + rand() * 170);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.50)`;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + (rand() - 0.5) * r * 1.8, y + (rand() - 0.5) * r * 1.8);
    bCtx.lineTo(x + (rand() - 0.5) * r * 1.8, y + (rand() - 0.5) * r * 1.8);
    bCtx.closePath();
    bCtx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

function createIceTextures() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#9bb6cc';
  ctx.fillRect(0, 0, size, size);

  let seed = 918273;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 360; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 4 + rand() * 22;
    const shade = Math.floor(135 + rand() * 115);
    ctx.fillStyle = `rgba(${Math.floor(shade * 0.88)}, ${Math.floor(shade * 0.95)}, ${shade}, 0.28)`;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(255, 178, 102, 0.72)';
  ctx.lineWidth = 2.0;
  for (let i = 0; i < 24; i++) {
    ctx.beginPath();
    let x = rand() * size;
    let y = rand() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rand() - 0.5) * 44;
      y += (rand() - 0.5) * 44;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function buildHeliosProbe() {
  const group = new THREE.Group();
  const foilTex = createFoilTextures();

  const goldFoilMat = new THREE.MeshStandardMaterial({
    map: foilTex.map,
    bumpMap: foilTex.bumpMap,
    bumpScale: 0.012,
    color: new THREE.Color(0xffd26a),
    metalness: 0.90,
    roughness: 0.20,
    envMapIntensity: 1.55,
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xc4d0df),
    metalness: 0.85,
    roughness: 0.22,
    envMapIntensity: 1.35,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x2d3748),
    metalness: 0.45,
    roughness: 0.36,
    envMapIntensity: 1.1,
  });

  const dishWhiteMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xd2dde8),
    metalness: 0.42,
    roughness: 0.30,
    envMapIntensity: 1.15,
    side: THREE.DoubleSide,
  });

  const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.36, 8), goldFoilMat);
  group.add(bus);

  const foilBand = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.08, 8), titaniumMat);
  foilBand.position.y = -0.06;
  group.add(foilBand);

  const collarTop = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.07, 16), titaniumMat);
  collarTop.position.y = 0.21;
  group.add(collarTop);

  const dishPts = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const r = t * 0.44;
    const y = 0.25 + 0.14 * t * t;
    dishPts.push(new THREE.Vector2(r, y));
  }
  const dish = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 36), dishWhiteMat);
  group.add(dish);

  const dishRim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.012, 10, 40), titaniumMat);
  dishRim.rotation.x = Math.PI / 2;
  dishRim.position.y = 0.39;
  group.add(dishRim);

  const feedHorn = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.13, 18), goldFoilMat);
  feedHorn.rotation.x = Math.PI;
  feedHorn.position.y = 0.52;
  group.add(feedHorn);

  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 8), titaniumMat);
    strut.position.set(Math.cos(ang) * 0.14, 0.39, Math.sin(ang) * 0.14);
    strut.rotation.z = Math.cos(ang) * 0.52;
    strut.rotation.x = -Math.sin(ang) * 0.52;
    group.add(strut);
  }

  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.008, 0.009), titaniumMat);
    rib.position.set(Math.cos(ang) * 0.21, 0.30, Math.sin(ang) * 0.21);
    rib.rotation.y = -ang;
    rib.rotation.z = 0.28;
    group.add(rib);
  }

  const vaneGeo = new THREE.BoxGeometry(0.68, 0.014, 0.19);
  const leftVane = new THREE.Mesh(vaneGeo, carbonMat);
  leftVane.position.set(-0.56, 0.02, 0);
  group.add(leftVane);

  const rightVane = new THREE.Mesh(vaneGeo, carbonMat);
  rightVane.position.set(0.56, 0.02, 0);
  group.add(rightVane);

  const ribGeo = new THREE.BoxGeometry(0.70, 0.022, 0.022);
  const ribL = new THREE.Mesh(ribGeo, titaniumMat);
  ribL.position.set(-0.56, 0.02, 0);
  group.add(ribL);
  const ribR = new THREE.Mesh(ribGeo, titaniumMat);
  ribR.position.set(0.56, 0.02, 0);
  group.add(ribR);

  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.013, 0.72, 8), titaniumMat);
  boom.rotation.z = Math.PI / 2;
  boom.position.set(0, -0.14, 0.34);
  boom.rotation.y = Math.PI / 2;
  group.add(boom);

  const magSensor = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), goldFoilMat);
  magSensor.position.set(0, -0.14, 0.70);
  group.add(magSensor);

  const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.16, 18, 1, true), titaniumMat);
  nozzle.position.y = -0.25;
  group.add(nozzle);

  const beaconAmberMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 2.2, 0.45) });
  const beaconCyanMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 2.8, 4.5) });
  const beaconAmber = new THREE.Mesh(new THREE.SphereGeometry(0.030, 12, 12), beaconAmberMat);
  beaconAmber.position.set(0, 0.59, 0);
  group.add(beaconAmber);

  const beaconCyan = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 12), beaconCyanMat);
  beaconCyan.position.set(0, -0.14, 0.76);
  group.add(beaconCyan);

  group.scale.setScalar(0.16);
  return { group, beaconAmberMat, beaconCyanMat };
}

function createFracturedRock(radius, seedOffset, mat) {
  const geo = new THREE.IcosahedronGeometry(radius, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n1 = Math.sin(x * 5.2 + seedOffset) * Math.cos(y * 4.7 - seedOffset * 0.6) * Math.sin(z * 5.8 + 1.1);
    const n2 = Math.sin(x * 11.4 - z * 9.8 + seedOffset * 1.7) * 0.35;
    const crack = Math.abs(x * 0.7 + y * 0.55 - z * 0.35) < radius * 0.11 ? -0.14 : 0.0;
    const scale = 1.0 + 0.22 * n1 + 0.09 * n2 + crack;
    pos.setXYZ(i, x * scale, y * scale * 0.86, z * scale * 1.12);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function buildShepherdMoon() {
  const group = new THREE.Group();
  const iceMap = createIceTextures();
  const iceMat = new THREE.MeshStandardMaterial({
    map: iceMap,
    color: new THREE.Color(0xd2e6f5),
    metalness: 0.18,
    roughness: 0.55,
    envMapIntensity: 1.25,
  });

  const primary = createFracturedRock(0.28, 1.3, iceMat);
  group.add(primary);

  const shard1 = createFracturedRock(0.10, 5.7, iceMat);
  shard1.position.set(-0.38, 0.08, 0.12);
  group.add(shard1);

  const shard2 = createFracturedRock(0.075, 9.2, iceMat);
  shard2.position.set(0.32, -0.10, -0.15);
  group.add(shard2);

  const shard3 = createFracturedRock(0.055, 14.4, iceMat);
  shard3.position.set(-0.62, -0.04, 0.22);
  group.add(shard3);

  const count = 320;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  let seed = 13379;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < count; i++) {
    const t = Math.pow(rand(), 1.3);
    const spread = 0.05 + t * 0.38;
    positions[i * 3] = -t * 3.4 + (rand() - 0.5) * spread;
    positions[i * 3 + 1] = (rand() - 0.5) * spread * 0.45;
    positions[i * 3 + 2] = t * t * 0.72 + (rand() - 0.5) * spread;
    const fade = (1.0 - t) * (0.55 + 0.45 * rand());
    colors[i * 3] = 0.85 * fade;
    colors[i * 3 + 1] = 1.08 * fade;
    colors[i * 3 + 2] = 1.48 * fade;
  }
  const tailGeo = new THREE.BufferGeometry();
  tailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  tailGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const tailMat = new THREE.PointsMaterial({
    size: 0.045,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tail = new THREE.Points(tailGeo, tailMat);
  group.add(tail);

  return { group, primary, shard1, shard2, shard3 };
}

export class ForegroundScene {
  constructor(renderer) {
    this.scene = new THREE.Scene();
    this.scene.environment = createDiskEnvMap(renderer);

    this.diskLight = new THREE.PointLight(0xffe1b5, 220, 80, 1.5);
    this.diskLight.position.set(0, 0.3, 0);
    this.scene.add(this.diskLight);

    this.approachLight = new THREE.DirectionalLight(0xd2e8ff, 3.8);
    this.approachLight.position.set(-12, 2.5, 4);
    this.scene.add(this.approachLight);

    this.recedeLight = new THREE.DirectionalLight(0xff8438, 2.6);
    this.recedeLight.position.set(12, -1.8, -4);
    this.scene.add(this.recedeLight);

    this.ambient = new THREE.HemisphereLight(0x4b6a9b, 0x45200e, 0.72);
    this.scene.add(this.ambient);

    this.probe = buildHeliosProbe();
    this.scene.add(this.probe.group);

    this.moon = buildShepherdMoon();
    this.scene.add(this.moon.group);
  }

  getProbePosition(time, spin) {
    return getProbeWorldPosition(time, spin);
  }

  getMoonPosition(time, spin) {
    return getMoonWorldPosition(time, spin);
  }

  update(time, spin, camRadius = 20.0) {
    const showOrbiters = camRadius > 5.2;
    this.probe.group.visible = showOrbiters;
    this.moon.group.visible = showOrbiters;
    if (!showOrbiters) return;

    const pPos = this.getProbePosition(time, spin);
    this.probe.group.position.set(pPos[0], pPos[1], pPos[2]);
    this.probe.group.lookAt(0, 0, 0);
    this.probe.group.rotateX(1.38);
    this.probe.group.rotateY(0.95);
    this.probe.group.rotateZ(0.28 + time * 0.04);

    const pulsePhase = (time * 1.25) % 1.0;
    const pulseAmber = Math.exp(-Math.pow((pulsePhase - 0.12) / 0.055, 2)) * 5.2 + 0.45;
    const pulseCyan = Math.exp(-Math.pow((pulsePhase - 0.55) / 0.045, 2)) * 4.6 + 0.35;
    this.probe.beaconAmberMat.color.setRGB(pulseAmber * 1.3, pulseAmber * 0.62, pulseAmber * 0.15);
    this.probe.beaconCyanMat.color.setRGB(pulseCyan * 0.20, pulseCyan * 0.90, pulseCyan * 1.45);

    const mPos = this.getMoonPosition(time, spin);
    this.moon.group.position.set(mPos[0], mPos[1], mPos[2]);
    const mNext = this.getMoonPosition(time + 0.25, spin);
    this.moon.group.lookAt(mNext[0], mNext[1], mNext[2]);
    this.moon.primary.rotation.y = time * 0.12;
    this.moon.shard1.rotation.x = time * 0.28;
    this.moon.shard2.rotation.z = -time * 0.22;
  }
}
