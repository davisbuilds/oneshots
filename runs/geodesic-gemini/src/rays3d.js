import {
  kerrToWorld,
  kerrHorizonRadius,
  kerrPhotonOrbitRadius,
  kerrIscoRadius,
  observerFourVelocity,
  buildCameraTetrad,
  traceGeodesic,
  clampSpin,
} from './physics.js';

function makeCircleRing(radius, segments, color, opacity) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const ang = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(ang) * radius, 0, Math.sin(ang) * radius));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  return new THREE.Line(geo, mat);
}

export class GeodesicRayVisualizer {
  constructor(parentScene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    parentScene.add(this.group);
    this.lastSpin = -1;
    this.rayCurves = [];
    this.markers = [];
  }

  setVisible(visible) {
    this.group.visible = visible;
  }

  isVisible() {
    return this.group.visible;
  }

  rebuild(spin) {
    const a = clampSpin(spin);
    if (Math.abs(a - this.lastSpin) < 0.002 && this.rayCurves.length > 0) {
      return;
    }
    this.lastSpin = a;

    while (this.group.children.length > 0) {
      const child = this.group.children.pop();
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    }
    this.rayCurves = [];
    this.markers = [];

    const rPlus = kerrHorizonRadius(a);
    const rPhPro = kerrPhotonOrbitRadius(a, true);
    const rPhRet = kerrPhotonOrbitRadius(a, false);
    const rIsco = kerrIscoRadius(a, true);

    const horizonGeo = new THREE.SphereGeometry(rPlus, 28, 20);
    const horizonMat = new THREE.MeshBasicMaterial({
      color: 0x162235,
      wireframe: true,
      transparent: true,
      opacity: 0.45,
    });
    const horizonMesh = new THREE.Mesh(horizonGeo, horizonMat);
    const eqScale = Math.sqrt(rPlus * rPlus + a * a) / rPlus;
    horizonMesh.scale.set(eqScale, 1.0, eqScale);
    this.group.add(horizonMesh);

    this.group.add(makeCircleRing(Math.sqrt(rPhPro * rPhPro + a * a), 96, 0xffe484, 0.72));
    this.group.add(makeCircleRing(Math.sqrt(rPhRet * rPhRet + a * a), 96, 0xffaa64, 0.42));
    this.group.add(makeCircleRing(Math.sqrt(rIsco * rIsco + a * a), 96, 0x70b8ff, 0.48));

    const emitterDist = 20.0;
    const camPos = [0, -emitterDist, 0.35];
    const uObs = observerFourVelocity(camPos, a, 0);
    const tetrad = buildCameraTetrad(camPos, [1, 0, 0], [0, 0, 1], [0, 1, 0], uObs, a);

    const impacts = [
      -10.5, -8.4, -6.6, -5.2, -4.1, -3.2, -2.5, -1.9, -1.0,
      0.0, 1.4, 2.8, 4.2, 5.4, 6.2, 6.9, 7.8, 9.2, 11.0,
    ];

    const markerGeo = new THREE.SphereGeometry(0.11, 10, 10);

    for (let idx = 0; idx < impacts.length; idx++) {
      const b = impacts[idx];
      const elev = Math.sin(idx * 0.65) * 0.45;
      const len = Math.hypot(b, elev, emitterDist);
      const dirLocal = [b / len, elev / len, emitterDist / len];
      const res = traceGeodesic(camPos, dirLocal, tetrad, a, {
        maxSteps: 640,
        stepScale: 0.055,
        escapeRadius: 28.0,
        recordTrail: true,
        trailStride: 2,
      });

      if (res.trail.length < 3) continue;
      const pts = res.trail.map((pt) => {
        const w = kerrToWorld(pt);
        return new THREE.Vector3(w[0], w[1], w[2]);
      });

      const startDir = new THREE.Vector3().subVectors(pts[1], pts[0]).normalize();
      const endDir = new THREE.Vector3().subVectors(pts[pts.length - 1], pts[pts.length - 2]).normalize();
      const deflection = Math.acos(Math.max(-1, Math.min(1, startDir.dot(endDir))));

      let colorHex = 0x56c8ff;
      if (res.status === 'captured') {
        colorHex = 0xff5a36;
      } else if (deflection > Math.PI * 0.5) {
        colorHex = 0xffe484;
      }

      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, Math.min(160, pts.length * 2), 0.032, 5, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: res.status === 'captured' ? 0.92 : 0.86,
      });
      this.group.add(new THREE.Mesh(tubeGeo, tubeMat));

      const markerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.copy(pts[0]);
      this.group.add(marker);
      this.rayCurves.push(pts);
      this.markers.push(marker);
    }
  }

  animate(time) {
    if (!this.group.visible) return;
    for (let i = 0; i < this.rayCurves.length; i++) {
      const pts = this.rayCurves[i];
      const u = (time * 0.32 + i * 0.07) % 1.0;
      const fIdx = u * (pts.length - 1);
      const i0 = Math.floor(fIdx);
      const i1 = Math.min(pts.length - 1, i0 + 1);
      const frac = fIdx - i0;
      this.markers[i].position.lerpVectors(pts[i0], pts[i1], frac);
    }
  }
}
