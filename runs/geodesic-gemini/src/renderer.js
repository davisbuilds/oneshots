import {
  worldToKerr,
  clampSpin,
  observerFourVelocity,
  buildCameraTetrad,
} from './physics.js';
import {
  FULLSCREEN_VERT,
  GEODESIC_FRAG,
  BLOOM_PREFILTER_FRAG,
  BLOOM_DOWNSAMPLE_FRAG,
  BLOOM_UPSAMPLE_FRAG,
  COMPOSITE_FRAG,
} from './shaders.js';
import { ForegroundScene } from './foreground.js';

const QUALITY_PROFILES = {
  low: { scale: 0.55, maxSteps: 200, stepScale: 0.085, superSample: 1 },
  medium: { scale: 0.72, maxSteps: 260, stepScale: 0.068, superSample: 1 },
  high: { scale: 0.85, maxSteps: 300, stepScale: 0.062, superSample: 1 },
  cinema: { scale: 1.0, maxSteps: 560, stepScale: 0.040, superSample: 4 },
};

function makeHdrTarget(w, h, withDepth = false, samples = 0) {
  const opts = {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: withDepth,
    stencilBuffer: false,
    samples,
  };
  const rt = new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), opts);
  if (withDepth) {
    rt.depthTexture = new THREE.DepthTexture(Math.max(2, w), Math.max(2, h));
    rt.depthTexture.format = THREE.DepthFormat;
    rt.depthTexture.type = THREE.UnsignedIntType;
    rt.depthTexture.minFilter = THREE.NearestFilter;
    rt.depthTexture.magFilter = THREE.NearestFilter;
  }
  return rt;
}

export class GeodesicRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.autoClear = false;

    this.quality = 'high';
    this.adaptiveScale = 1.0;
    this.cssWidth = window.innerWidth;
    this.cssHeight = window.innerHeight;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    this.orthoCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);

    this.camera = new THREE.PerspectiveCamera(42, this.cssWidth / Math.max(1, this.cssHeight), 0.01, 400);
    this.foreground = new ForegroundScene(this.renderer);

    this.targets = null;
    this._createMaterials();
    this.resize(this.cssWidth, this.cssHeight, this.pixelRatio);
  }

  _createMaterials() {
    this.geodesicUniforms = {
      uResolution: { value: new THREE.Vector2(1, 1) },
      uFovTan: { value: Math.tan(THREE.MathUtils.degToRad(21)) },
      uSpin: { value: 0.0 },
      uTime: { value: 0.0 },
      uDiskTemp: { value: 6400.0 },
      uDiskTurb: { value: 0.86 },
      uDiskIntensity: { value: 1.05 },
      uDiskOpacity: { value: 1.0 },
      uDiskRadiusFrac: { value: 1.0 },
      uStepScale: { value: 0.048 },
      uMaxSteps: { value: 440 },
      uSuperSample: { value: 4 },
      uNear: { value: 0.01 },
      uFar: { value: 400.0 },
      uPlungeFade: { value: 0.0 },
      uSkyBoost: { value: 1.0 },
      uBgDim: { value: 1.0 },
      uCamPosKerr: { value: new THREE.Vector3(0, -22, 3.2) },
      uTetrad0: { value: new THREE.Vector4(1, 0, 0, 0) },
      uTetrad1: { value: new THREE.Vector4(0, 1, 0, 0) },
      uTetrad2: { value: new THREE.Vector4(0, 0, 1, 0) },
      uTetrad3: { value: new THREE.Vector4(0, 0, 0, 1) },
      uFgColor: { value: null },
      uFgDepth: { value: null },
    };

    this.geodesicScene = new THREE.Scene();
    this.geodesicMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: GEODESIC_FRAG,
      uniforms: this.geodesicUniforms,
      depthTest: false,
      depthWrite: false,
    });
    this.geodesicScene.add(new THREE.Mesh(this.quadGeo, this.geodesicMat));

    this.prefilterUniforms = {
      uTex: { value: null },
      uThreshold: { value: 0.85 },
      uKnee: { value: 0.55 },
    };
    this.prefilterScene = new THREE.Scene();
    this.prefilterScene.add(new THREE.Mesh(this.quadGeo, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_PREFILTER_FRAG,
      uniforms: this.prefilterUniforms,
      depthTest: false,
      depthWrite: false,
    })));

    this.downUniforms = {
      uTex: { value: null },
      uTexelSize: { value: new THREE.Vector2(1, 1) },
    };
    this.downScene = new THREE.Scene();
    this.downScene.add(new THREE.Mesh(this.quadGeo, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_DOWNSAMPLE_FRAG,
      uniforms: this.downUniforms,
      depthTest: false,
      depthWrite: false,
    })));

    this.upUniforms = {
      uTex: { value: null },
      uBaseTex: { value: null },
      uTexelSize: { value: new THREE.Vector2(1, 1) },
      uStretchX: { value: 1.0 },
      uWeight: { value: 0.72 },
    };
    this.upScene = new THREE.Scene();
    this.upScene.add(new THREE.Mesh(this.quadGeo, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_UPSAMPLE_FRAG,
      uniforms: this.upUniforms,
      depthTest: false,
      depthWrite: false,
    })));

    this.compUniforms = {
      uScene: { value: null },
      uBloomTight: { value: null },
      uBloomWide: { value: null },
      uExposure: { value: 1.05 },
      uBloomStrength: { value: 0.48 },
    };
    this.compScene = new THREE.Scene();
    this.compScene.add(new THREE.Mesh(this.quadGeo, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: this.compUniforms,
      depthTest: false,
      depthWrite: false,
    })));
  }

  _disposeTargets() {
    if (!this.targets) return;
    this.targets.fg.dispose();
    this.targets.hdr.dispose();
    for (const t of this.targets.down) t.dispose();
    for (const t of this.targets.up) t.dispose();
    this.targets = null;
  }

  _allocateTargets(w, h) {
    this._disposeTargets();
    const down = [];
    const up = [];
    let bw = Math.max(4, Math.floor(w / 2));
    let bh = Math.max(4, Math.floor(h / 2));
    for (let i = 0; i < 5; i++) {
      down.push(makeHdrTarget(bw, bh, false, 0));
      up.push(makeHdrTarget(bw, bh, false, 0));
      bw = Math.max(4, Math.floor(bw / 2));
      bh = Math.max(4, Math.floor(bh / 2));
    }
    const fgScale = this.quality === 'cinema' || this.quality === 'high' ? 1.5 : 1.0;
    const fgW = Math.min(2880, Math.floor(w * fgScale));
    const fgH = Math.min(1620, Math.floor(h * fgScale));
    this.targets = {
      w,
      h,
      fg: makeHdrTarget(fgW, fgH, true, 0),
      hdr: makeHdrTarget(w, h, false, 0),
      down,
      up,
    };
  }

  setQuality(qualityName) {
    if (!QUALITY_PROFILES[qualityName]) return;
    this.quality = qualityName;
    this.resize(this.cssWidth, this.cssHeight, this.pixelRatio);
  }

  resize(width, height, pixelRatio = this.pixelRatio) {
    this.cssWidth = Math.max(64, Math.floor(width));
    this.cssHeight = Math.max(64, Math.floor(height));
    this.pixelRatio = pixelRatio;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(this.cssWidth, this.cssHeight, false);
    this.camera.aspect = this.cssWidth / this.cssHeight;
    this.camera.updateProjectionMatrix();

    const prof = QUALITY_PROFILES[this.quality] || QUALITY_PROFILES.high;
    const renderScale = Math.max(0.45, Math.min(1.0, prof.scale * this.adaptiveScale));
    const rw = Math.max(64, Math.floor(this.canvas.width * renderScale));
    const rh = Math.max(64, Math.floor(this.canvas.height * renderScale));
    this._allocateTargets(rw, rh);
  }

  getForegroundScene() {
    return this.foreground.scene;
  }

  renderState(state) {
    const a = clampSpin(state.spin ?? 0);
    const fov = state.fov ?? 42;
    if (Math.abs(this.camera.fov - fov) > 1e-4) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.set(state.camPos[0], state.camPos[1], state.camPos[2]);
    this.camera.up.set(state.camUp[0], state.camUp[1], state.camUp[2]);
    this.camera.lookAt(state.camTarget[0], state.camTarget[1], state.camTarget[2]);
    this.camera.updateMatrixWorld(true);

    const t = state.time ?? 0;
    const camR = Math.hypot(state.camPos[0], state.camPos[1], state.camPos[2]);
    this.foreground.update(t, a, camR);

    this.renderer.setRenderTarget(this.targets.fg);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear(true, true, false);
    this.renderer.render(this.foreground.scene, this.camera);

    const m = this.camera.matrixWorld.elements;
    const rightW = [m[0], m[1], m[2]];
    const upW = [m[4], m[5], m[6]];
    const fwdW = [-m[8], -m[9], -m[10]];

    const camPosK = worldToKerr([this.camera.position.x, this.camera.position.y, this.camera.position.z]);
    const rightK = worldToKerr(rightW);
    const upK = worldToKerr(upW);
    const fwdK = worldToKerr(fwdW);

    const uObs = observerFourVelocity(camPosK, a, state.infallBlend ?? 0);
    const [e0, e1, e2, e3] = buildCameraTetrad(camPosK, rightK, upK, fwdK, uObs, a);

    const prof = QUALITY_PROFILES[this.quality] || QUALITY_PROFILES.high;
    this.geodesicUniforms.uResolution.value.set(this.targets.w, this.targets.h);
    this.geodesicUniforms.uFovTan.value = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
    this.geodesicUniforms.uSpin.value = a;
    this.geodesicUniforms.uTime.value = t;
    this.geodesicUniforms.uDiskTemp.value = state.diskTemp ?? 6400;
    this.geodesicUniforms.uDiskTurb.value = state.diskTurb ?? 0.86;
    this.geodesicUniforms.uDiskIntensity.value = state.diskIntensity ?? 1.05;
    this.geodesicUniforms.uDiskOpacity.value = state.diskOpacity ?? 1.0;
    this.geodesicUniforms.uDiskRadiusFrac.value = state.diskRadiusFrac ?? 1.0;
    this.geodesicUniforms.uStepScale.value = state.stepScale ?? prof.stepScale;
    this.geodesicUniforms.uMaxSteps.value = state.maxSteps ?? prof.maxSteps;
    this.geodesicUniforms.uSuperSample.value = state.superSample ?? prof.superSample;
    this.geodesicUniforms.uNear.value = this.camera.near;
    this.geodesicUniforms.uFar.value = this.camera.far;
    this.geodesicUniforms.uPlungeFade.value = state.plungeFade ?? 0.0;
    this.geodesicUniforms.uSkyBoost.value = state.skyBoost ?? 1.0;
    this.geodesicUniforms.uBgDim.value = state.bgDim ?? 1.0;
    this.geodesicUniforms.uCamPosKerr.value.set(camPosK[0], camPosK[1], camPosK[2]);
    this.geodesicUniforms.uTetrad0.value.set(e0[0], e0[1], e0[2], e0[3]);
    this.geodesicUniforms.uTetrad1.value.set(e1[0], e1[1], e1[2], e1[3]);
    this.geodesicUniforms.uTetrad2.value.set(e2[0], e2[1], e2[2], e2[3]);
    this.geodesicUniforms.uTetrad3.value.set(e3[0], e3[1], e3[2], e3[3]);
    this.geodesicUniforms.uFgColor.value = this.targets.fg.texture;
    this.geodesicUniforms.uFgDepth.value = this.targets.fg.depthTexture;

    this.renderer.setRenderTarget(this.targets.hdr);
    this.renderer.render(this.geodesicScene, this.orthoCamera);

    this.prefilterUniforms.uTex.value = this.targets.hdr.texture;
    this.renderer.setRenderTarget(this.targets.down[0]);
    this.renderer.render(this.prefilterScene, this.orthoCamera);

    for (let i = 1; i < 5; i++) {
      const prev = this.targets.down[i - 1];
      this.downUniforms.uTex.value = prev.texture;
      this.downUniforms.uTexelSize.value.set(1 / prev.width, 1 / prev.height);
      this.renderer.setRenderTarget(this.targets.down[i]);
      this.renderer.render(this.downScene, this.orthoCamera);
    }

    let src = this.targets.down[4];
    for (let i = 3; i >= 0; i--) {
      const base = this.targets.down[i];
      this.upUniforms.uTex.value = src.texture;
      this.upUniforms.uBaseTex.value = base.texture;
      this.upUniforms.uTexelSize.value.set(1 / src.width, 1 / src.height);
      this.upUniforms.uStretchX.value = i >= 2 ? 2.1 : 1.15;
      this.upUniforms.uWeight.value = i >= 2 ? 0.85 : 0.65;
      this.renderer.setRenderTarget(this.targets.up[i]);
      this.renderer.render(this.upScene, this.orthoCamera);
      src = this.targets.up[i];
    }

    this.compUniforms.uScene.value = this.targets.hdr.texture;
    this.compUniforms.uBloomTight.value = this.targets.up[0].texture;
    this.compUniforms.uBloomWide.value = this.targets.up[2].texture;
    this.compUniforms.uExposure.value = state.exposure ?? 1.05;
    this.compUniforms.uBloomStrength.value = state.bloomStrength ?? 0.48;

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.compScene, this.orthoCamera);
  }
}
