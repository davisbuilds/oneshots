import { VERT, HEAD } from './common.js';

const T = globalThis.THREE;

const triangle = () => {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  return g;
};

export class Screen {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new T.Scene();
    this.camera = new T.Camera();
    this.mesh = new T.Mesh(triangle());
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  draw(material, target, layer = 0) {
    this.mesh.material = material;
    this.renderer.setRenderTarget(target, layer);
    this.renderer.render(this.scene, this.camera);
  }
}

export function pass(fragment, uniforms, { blend = 'none', vertex = VERT, defines = {} } = {}) {
  const m = new T.RawShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: `precision highp float;\n${vertex}`,
    fragmentShader: HEAD + fragment,
    uniforms,
    defines,
    depthTest: false,
    depthWrite: false,
  });
  if (blend === 'over') {
    m.blending = T.CustomBlending;
    m.blendSrc = T.OneFactor;
    m.blendDst = T.SrcAlphaFactor;
    m.blendSrcAlpha = T.ZeroFactor;
    m.blendDstAlpha = T.OneFactor;
  } else if (blend === 'add') {
    m.blending = T.CustomBlending;
    m.blendSrc = T.OneFactor;
    m.blendDst = T.OneFactor;
    m.blendSrcAlpha = T.ZeroFactor;
    m.blendDstAlpha = T.OneFactor;
  } else {
    m.blending = T.NoBlending;
  }
  return m;
}

export function target(w, h, { type = T.HalfFloatType, filter = T.LinearFilter, depth = false, wrap = T.ClampToEdgeWrapping } = {}) {
  const rt = new T.WebGLRenderTarget(w, h, {
    type, format: T.RGBAFormat, minFilter: filter, magFilter: filter, depthBuffer: depth, stencilBuffer: false, generateMipmaps: false,
  });
  rt.texture.wrapS = wrap;
  rt.texture.wrapT = wrap;
  rt.texture.colorSpace = T.NoColorSpace;
  return rt;
}

export function volume(w, h, d, { type = T.HalfFloatType, repeat = false } = {}) {
  const rt = new T.WebGL3DRenderTarget(w, h, d, { depthBuffer: false, stencilBuffer: false });
  const t = rt.texture;
  t.type = type;
  t.format = T.RGBAFormat;
  t.minFilter = T.LinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = false;
  const wrap = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
  t.wrapS = wrap;
  t.wrapT = wrap;
  t.wrapR = wrap;
  return rt;
}
