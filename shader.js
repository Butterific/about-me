// ==========================================
// NOTE TO HACKCLUB REVIEWRS: THIS FILE WAS FULLY AI GENERATED
// ==========================================
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.158.0/build/three.module.js';

// ============== Shaders ==============

const fluidVertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// 4-step advection fluid sim with hardware wrapping, brush AABB cull & 8-bit fallback encoding
const fluidShader = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif

  uniform vec2 iResolution;
  uniform vec2 uTexelSize;
  uniform vec4 iMouse;
  uniform int iFrame;
  uniform sampler2D iPreviousFrame;
  uniform float uBrushSize;
  uniform float uBrushStrength;
  uniform float uFluidDecay;
  uniform float uTrailLength;
  uniform float uFlowSpeed;

  varying vec2 vUv;

  const float ZERO_BIAS = 128.0 / 255.0;
  const float RANGE_SCALE = 0.7;

  vec3 readFluid(sampler2D tex, vec2 uv) {
    vec3 raw = texture2D(tex, uv).xyz;
    #if USE_BYTE_ENCODING
      return (raw - ZERO_BIAS) * RANGE_SCALE;
    #else
      return raw;
    #endif
  }

  vec4 writeFluid(vec3 val) {
    vec3 clamped = clamp(val, -0.35, 0.35);
    #if USE_BYTE_ENCODING
      return vec4(clamp(clamped / RANGE_SCALE + ZERO_BIAS, 0.0, 1.0), 1.0);
    #else
      return vec4(clamped, 0.0);
    #endif
  }

  float segDistSq(vec2 p, vec2 a, vec2 b) {
    vec2 ba = b - a;
    float h = clamp(dot(p - a, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
    vec2 d = p - a - ba * h;
    return dot(d, d);
  }

  void main() {
    if (iFrame < 2) {
      gl_FragColor = writeFluid(vec3(0.0));
      return;
    }

    vec2 uv = vUv;
    vec2 advectScale = uFlowSpeed * uTexelSize;
    for (int i = 0; i < 4; i++) {
      uv -= advectScale * readFluid(iPreviousFrame, uv).xy;
    }

    vec3 me = readFluid(iPreviousFrame, uv);
    vec3 n  = readFluid(iPreviousFrame, uv + vec2(0.0, uTexelSize.y));
    vec3 s  = readFluid(iPreviousFrame, uv - vec2(0.0, uTexelSize.y));
    vec3 e  = readFluid(iPreviousFrame, uv + vec2(uTexelSize.x, 0.0));
    vec3 w  = readFluid(iPreviousFrame, uv - vec2(uTexelSize.x, 0.0));

    // Diffuse & pressure gradient
    vec3 avg = 0.25 * (n + s + e + w);
    me = mix(me, avg, vec3(0.18, 0.18, 0.9));
    me.xy += (40.0 * uFlowSpeed) * vec2(e.z - w.z, n.z - s.z) * uTexelSize;

    me.xy *= uFluidDecay;
    me.z  *= uTrailLength;

    if (iMouse.z >= 0.0) {
      vec2 U = vUv * iResolution;
      float margin = uBrushSize * 2.5;
      vec2 lo = min(iMouse.xy, iMouse.zw) - margin;
      vec2 hi = max(iMouse.xy, iMouse.zw) + margin;

      if (all(greaterThanEqual(U, lo)) && all(lessThanEqual(U, hi))) {
        float d2 = segDistSq(U, iMouse.xy, iMouse.zw);
        vec2 m = iMouse.xy - iMouse.zw;
        float l = length(m);
        if (l > 8.0) m *= 8.0 / l;

        float falloff = exp(-d2 / max(uBrushSize * uBrushSize, 1.0));
        me.xy += (0.04 * uBrushStrength) * falloff * m;
        me.z  += (0.15 * uBrushStrength) * falloff;
      }
    }

    gl_FragColor = writeFluid(me);
  }
`;

// Instanced square grid with precision-safe fBm, fluid ripples & pointer/touch hover
const gridVertexShader = `
  attribute vec2 aCellUv;

  uniform float iTime;
  uniform sampler2D iFluid;
  uniform vec2 uFluidTexel;
  uniform float uDistortionAmount;
  uniform float uIdleSpeed;
  uniform float uTerrainHeight;
  uniform float uGridSize;
  uniform float uTerrainSize;
  uniform float uTileSize;
  uniform vec2 uHoverUV;
  uniform float uHoverActive;
  uniform float uHoverRadius;
  uniform float uHoverLift;

  varying float vH;
  varying float vFog;
  varying float vFluidEnergy;
  varying float vHover;
  varying float vHoverExact;
  varying float vIsTop;
  varying float vHeightFrac;
  varying vec2 vLocalXZ;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  const float ZERO_BIAS = 128.0 / 255.0;
  const float RANGE_SCALE = 0.7;

  vec3 readFluid(sampler2D tex, vec2 uv) {
    vec3 raw = texture2D(tex, uv).xyz;
    #if USE_BYTE_ENCODING
      return (raw - ZERO_BIAS) * RANGE_SCALE;
    #else
      return raw;
    #endif
  }

  // Sin-free hash avoids precision banding on mobile GPUs
  float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec3 noised(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u  = f * f * (3.0 - 2.0 * f);
    vec2 du = 6.0 * f * (1.0 - f);

    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));

    float k1 = b - a;
    float k2 = c - a;
    float k3 = a - b - c + d;

    return vec3(
      a + k1 * u.x + k2 * u.y + k3 * u.x * u.y,
      du.x * (k1 + k3 * u.y),
      du.y * (k2 + k3 * u.x)
    );
  }

  vec3 fbmd(vec2 p) {
    float v = 0.0;
    vec2 grad = vec2(0.0);
    float a = 0.5;

    const mat2 M  = mat2(1.616, 1.212, -1.212, 1.616);
    const mat2 MT = mat2(1.616, -1.212, 1.212, 1.616);
    mat2 T = mat2(1.0, 0.0, 0.0, 1.0);

    for (int i = 0; i < 4; i++) {
      vec3 n = noised(p);
      v += a * n.x;
      grad += a * (T * n.yz);
      p = M * p;
      T = MT * T;
      a *= 0.5;
    }
    return vec3(v, grad);
  }

  void main() {
    vec2 cellUv = aCellUv;

    vec3 fluid = readFluid(iFluid, cellUv);
    vFluidEnergy = clamp(length(fluid.xy) * 2.5 + abs(fluid.z), 0.0, 1.0);

    vec2 p = cellUv * 3.8 + vec2(0.0, iTime * uIdleSpeed * 0.12) + fluid.xy * (uDistortionAmount * 0.6);
    vec3 n = fbmd(p);

    float t = clamp((n.x - 0.15) * 1.369863, 0.0, 1.0);
    float hTerrain = t * t * (3.0 - 2.0 * t) * uTerrainHeight;
    float dhTerrain = (6.0 * t * (1.0 - t) * 1.369863) * uTerrainHeight * 3.8;
    vec2 gradUV = n.yz * dhTerrain;

    float hFluid = (fluid.z * 1.4 + (fluid.x + fluid.y) * 0.5) * uDistortionAmount;
    vec3 fL = readFluid(iFluid, cellUv - vec2(uFluidTexel.x, 0.0));
    vec3 fR = readFluid(iFluid, cellUv + vec2(uFluidTexel.x, 0.0));
    vec3 fD = readFluid(iFluid, cellUv - vec2(0.0, uFluidTexel.y));
    vec3 fU = readFluid(iFluid, cellUv + vec2(0.0, uFluidTexel.y));

    float hFL = fL.z * 1.4 + (fL.x + fL.y) * 0.5;
    float hFR = fR.z * 1.4 + (fR.x + fR.y) * 0.5;
    float hFD = fD.z * 1.4 + (fD.x + fD.y) * 0.5;
    float hFU = fU.z * 1.4 + (fU.x + fU.y) * 0.5;
    gradUV += vec2(hFR - hFL, hFU - hFD) * (uDistortionAmount / (2.0 * uFluidTexel.x));

    // Direct hover on the exact square under cursor/finger + soft neighbor halo
    vec2 hoveredCell = (floor(uHoverUV * uGridSize) + 0.5) / uGridSize;
    float exactDist = length((cellUv - hoveredCell) * uGridSize);
    float isHovered = (1.0 - smoothstep(0.0, 0.55, exactDist)) * uHoverActive;

    vec2 hoverDelta = (cellUv - uHoverUV) * uGridSize;
    float hoverHalo = exp(-dot(hoverDelta, hoverDelta) / max(uHoverRadius * uHoverRadius, 0.01)) * uHoverActive;

    vHoverExact = isHovered;
    vHover = clamp(isHovered * 0.75 + hoverHalo * 0.55, 0.0, 1.0);

    float hHover = (isHovered * 0.45 + hoverHalo * 0.55) * uHoverLift;
    float h = hTerrain + hFluid + hHover;

    const float baseFloor = -0.35;
    float heightSpan = max(0.08, h - baseFloor);
    float scaleXZ = 1.0 + isHovered * 0.06;

    vec3 tileCenter = vec3(
      (cellUv.x - 0.5) * uTerrainSize,
      baseFloor,
      (0.5 - cellUv.y) * uTerrainSize
    );

    vec3 localPos = vec3(
      position.x * scaleXZ,
      position.y * heightSpan,
      position.z * scaleXZ
    );

    vec4 worldPos = modelMatrix * vec4(tileCenter + localPos, 1.0);

    float isTop = step(0.5, normal.y);
    vec3 waveNormal = normalize(vec3(-gradUV.x, uTerrainSize, gradUV.y));
    vec3 shadedNormal = isTop > 0.5 ? normalize(mix(normal, waveNormal, 0.55)) : normal;
    vNormal = normalize(mat3(modelMatrix) * shadedNormal);

    vec3 toCam = cameraPosition - worldPos.xyz;
    float dist = length(toCam);

    vViewDir = toCam / max(dist, 1e-5);
    vFog = smoothstep(5.5, 14.5, dist);
    vH = clamp(h / max(uTerrainHeight, 0.001), 0.0, 1.0);
    vIsTop = isTop;
    vHeightFrac = position.y;
    vLocalXZ = position.xz / max(uTileSize * 0.5, 1e-4);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

// Soft atmospheric twilight shading with crisp square bevels & hover highlight
const gridFragmentShader = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif

  uniform vec3 uColor1;
  uniform vec3 uColor2;
  uniform vec3 uColor3;
  uniform vec3 uColor4;
  uniform float uColorIntensity;

  varying float vH;
  varying float vFog;
  varying float vFluidEnergy;
  varying float vHover;
  varying float vHoverExact;
  varying float vIsTop;
  varying float vHeightFrac;
  varying vec2 vLocalXZ;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  const vec3 SUN_DIR = vec3(-0.605406, 0.454054, -0.655856);

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewDir);

    vec3 albedo = mix(uColor1, uColor2, smoothstep(0.1, 0.55, vH));
    albedo = mix(albedo, uColor3, smoothstep(0.5, 0.92, vH));
    albedo = mix(albedo, uColor4, vFluidEnergy * 0.35 + smoothstep(0.82, 1.0, vH) * 0.25);

    albedo = mix(albedo, uColor4, vHover * 0.45 + vHoverExact * 0.3);

    float diff = clamp(dot(N, SUN_DIR) * 0.74074 + 0.25926, 0.0, 1.0);
    float fresnelBase = 1.0 - max(dot(N, V), 0.0);
    float fresnel = fresnelBase * fresnelBase * fresnelBase;

    float sideAO = mix(mix(0.45, 1.0, vHeightFrac), 1.0, vIsTop);

    vec3 col = albedo * (0.35 + 0.75 * diff) * uColorIntensity * sideAO;
    col += uColor4 * fresnel * (0.18 + 0.25 * vHover);

    vec2 edge = abs(vLocalXZ);
    float border = smoothstep(0.76, 0.98, max(edge.x, edge.y)) * vIsTop;
    vec3 borderColor = mix(uColor3, uColor4, 0.4 + 0.6 * vHover);
    col += borderColor * border * (0.10 + 0.55 * vHoverExact + 0.18 * vHover);

    col += uColor4 * vHoverExact * vIsTop * 0.14;

    col = mix(col, uColor1, vFog);

    gl_FragColor = vec4(col, 1.0);
  }
`;

// ============== Config & Mobile Detection ==============
const asNumber = (v, d) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : d);
const asBoolean = (v, d = false) =>
  v == null ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase().trim());
const asColorLinear = (hex, fallback = '#ffffff') => {
  const c = new THREE.Color(hex || fallback);
  c.convertSRGBToLinear();
  return [c.r, c.g, c.b];
};

const isMobile =
  (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) ||
  /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

const componentEl = document.querySelector('[fc-fluid-gradient="component"]') || document.body;
const attr = (name) => componentEl.getAttribute(name);

const desktopGridSize = Math.max(4, Math.min(128, Math.round(asNumber(attr('fc-fluid-gradient-grid-size'), 48))));
const mobileGridSize = Math.max(
  4,
  Math.min(64, Math.round(asNumber(attr('fc-fluid-gradient-mobile-grid-size'), Math.min(desktopGridSize, 30))))
);

const config = {
  brushSize:        asNumber(attr('fc-fluid-gradient-brush-size'), 18.0),
  brushStrength:    asNumber(attr('fc-fluid-gradient-brush-strength'), 0.6),
  distortionAmount: asNumber(attr('fc-fluid-gradient-distortion-amount'), 0.5),
  fluidDecay:       asNumber(attr('fc-fluid-gradient-fluid-decay'), 0.95),
  trailLength:      asNumber(attr('fc-fluid-gradient-trail-length'), 0.92),
  color1:           attr('fc-fluid-gradient-color-1') || '#0d1321',
  color2:           attr('fc-fluid-gradient-color-2') || '#1d2d44',
  color3:           attr('fc-fluid-gradient-color-3') || '#3e5c76',
  color4:           attr('fc-fluid-gradient-color-4') || '#4dff3d',
  colorIntensity:   asNumber(attr('fc-fluid-gradient-color-intensity'), 1.1),
  dprMax:           asNumber(attr('fc-fluid-gradient-dpr-max'), isMobile ? 1.25 : 1.5),
  flowSpeed:        asNumber(attr('fc-fluid-gradient-flow-speed'), 0.4),
  idleSpeed:        asNumber(attr('fc-fluid-gradient-idle-speed'), 0.5),
  terrainHeight:    asNumber(attr('fc-fluid-gradient-terrain-height'), 1.5),
  gridSize:         isMobile ? mobileGridSize : desktopGridSize,
  tileGap:          Math.max(0.04, Math.min(0.6, asNumber(attr('fc-fluid-gradient-tile-gap'), 0.18))),
  hoverRadius:      asNumber(attr('fc-fluid-gradient-hover-radius'), 2.6),
  hoverLift:        asNumber(attr('fc-fluid-gradient-hover-lift'), 0.55),
  touchAction:      attr('fc-fluid-gradient-touch-action') || 'pan-y',
};

const hoverEnabled = asBoolean(attr('fc-fluid-gradient-hover'), true);

// ============== Renderer & Capability Probing ==============
const renderer = new THREE.WebGLRenderer({
  antialias: !isMobile,
  stencil: false,
  powerPreference: isMobile ? 'default' : 'high-performance',
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, config.dprMax));

renderer.domElement.style.display = 'block';
renderer.domElement.style.width = '100%';
renderer.domElement.style.height = '100%';
renderer.domElement.style.touchAction = config.touchAction;
componentEl.appendChild(renderer.domElement);

// Test real HalfFloat FBO renderability (prevents black/broken fluid on iOS Safari & older mobile GPUs)
function supportsHalfFloatRenderTarget(glRenderer) {
  try {
    const gl = glRenderer.getContext();
    const isWebGL2 = glRenderer.capabilities.isWebGL2;
    const colorBufExt = isWebGL2
      ? gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
      : gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('OES_texture_half_float');
    if (!colorBufExt) return false;
    if (!isWebGL2 && !gl.getExtension('OES_texture_half_float_linear')) return false;

    const testRT = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });
    glRenderer.setRenderTarget(testRT);
    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    glRenderer.setRenderTarget(null);
    testRT.dispose();
    return complete;
  } catch {
    return false;
  }
}

const useHalfFloat = supportsHalfFloatRenderTarget(renderer);
const useByteEncoding = !useHalfFloat;

const fluidCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const fluidScene = new THREE.Scene();

const scene = new THREE.Scene();
scene.background = new THREE.Color(config.color1);

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 60);
camera.position.set(0, 3.2, 6.8);
camera.lookAt(0, 0.35, 0);

const FLUID_RES = isMobile ? 128 : 256;
const rtOptions = {
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  wrapS: THREE.RepeatWrapping,
  wrapT: THREE.RepeatWrapping,
  format: THREE.RGBAFormat,
  type: useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
  depthBuffer: false,
  stencilBuffer: false,
};
let currentFluidTarget = new THREE.WebGLRenderTarget(FLUID_RES, FLUID_RES, rtOptions);
let previousFluidTarget = currentFluidTarget.clone();

const fluidMaterial = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  defines: { USE_BYTE_ENCODING: useByteEncoding ? 1 : 0 },
  uniforms: {
    iResolution: { value: new THREE.Vector2(FLUID_RES, FLUID_RES) },
    uTexelSize: { value: new THREE.Vector2(1 / FLUID_RES, 1 / FLUID_RES) },
    iMouse: { value: new THREE.Vector4(0, 0, -1, -1) },
    iFrame: { value: 0 },
    iPreviousFrame: { value: null },
    // Scale brush size with fluid resolution so visual footprint matches desktop
    uBrushSize: { value: config.brushSize * (FLUID_RES / 256) },
    uBrushStrength: { value: config.brushStrength },
    uFluidDecay: { value: config.fluidDecay },
    uTrailLength: { value: config.trailLength },
    uFlowSpeed: { value: config.flowSpeed },
  },
  vertexShader: fluidVertexShader,
  fragmentShader: fluidShader,
});

const TERRAIN_SIZE = 16;
const GRID_SIZE = config.gridSize;
const TILE_SIZE = (TERRAIN_SIZE / GRID_SIZE) * (1 - config.tileGap);
const INSTANCE_COUNT = GRID_SIZE * GRID_SIZE;

const gridMaterial = new THREE.ShaderMaterial({
  defines: { USE_BYTE_ENCODING: useByteEncoding ? 1 : 0 },
  uniforms: {
    iTime: { value: 0 },
    iFluid: { value: currentFluidTarget.texture },
    uFluidTexel: { value: new THREE.Vector2(1 / FLUID_RES, 1 / FLUID_RES) },
    uDistortionAmount: { value: config.distortionAmount },
    uColor1: { value: new THREE.Vector3(...asColorLinear(config.color1)) },
    uColor2: { value: new THREE.Vector3(...asColorLinear(config.color2)) },
    uColor3: { value: new THREE.Vector3(...asColorLinear(config.color3)) },
    uColor4: { value: new THREE.Vector3(...asColorLinear(config.color4)) },
    uColorIntensity: { value: config.colorIntensity },
    uIdleSpeed: { value: config.idleSpeed },
    uTerrainHeight: { value: config.terrainHeight },
    uGridSize: { value: GRID_SIZE },
    uTerrainSize: { value: TERRAIN_SIZE },
    uTileSize: { value: TILE_SIZE },
    uHoverUV: { value: new THREE.Vector2(-10, -10) },
    uHoverActive: { value: 0 },
    uHoverRadius: { value: config.hoverRadius },
    uHoverLift: { value: config.hoverLift },
  },
  vertexShader: gridVertexShader,
  fragmentShader: gridFragmentShader,
});

const fluidQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fluidMaterial);
fluidScene.add(fluidQuad);

// Strip unseen bottom (-Y) faces to save ~17% vertex/triangle work on mobile GPUs
function createOpenBoxGeometry(size) {
  const geo = new THREE.BoxGeometry(size, 1, size);
  geo.translate(0, 0.5, 0);
  const idxAttr = geo.getIndex();
  const normAttr = geo.getAttribute('normal');
  if (idxAttr && normAttr) {
    const kept = [];
    for (let i = 0; i < idxAttr.count; i += 3) {
      const a = idxAttr.getX(i);
      if (normAttr.getY(a) > -0.5) {
        kept.push(a, idxAttr.getX(i + 1), idxAttr.getX(i + 2));
      }
    }
    geo.setIndex(kept);
    geo.clearGroups();
  }
  return geo;
}

const tileGeo = createOpenBoxGeometry(TILE_SIZE);
const cellUvs = new Float32Array(INSTANCE_COUNT * 2);
const gridMesh = new THREE.InstancedMesh(tileGeo, gridMaterial, INSTANCE_COUNT);
gridMesh.frustumCulled = false;

const identityMatrix = new THREE.Matrix4();
let idx = 0;
for (let iz = 0; iz < GRID_SIZE; iz++) {
  const v = (iz + 0.5) / GRID_SIZE;
  for (let ix = 0; ix < GRID_SIZE; ix++) {
    const u = (ix + 0.5) / GRID_SIZE;
    cellUvs[idx * 2] = u;
    cellUvs[idx * 2 + 1] = v;
    gridMesh.setMatrixAt(idx, identityMatrix);
    idx++;
  }
}
gridMesh.instanceMatrix.needsUpdate = true;
tileGeo.setAttribute('aCellUv', new THREE.InstancedBufferAttribute(cellUvs, 2));
scene.add(gridMesh);

// ============== Responsive Resize & Portrait Camera Framing ==============
function setRendererSize() {
  const rect = componentEl.getBoundingClientRect();
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  const aspect = width / height;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, config.dprMax));
  renderer.setSize(width, height, false);

  // Pull camera slightly back & widen FOV on narrow portrait viewports
  const portrait = aspect < 1 ? Math.min(1, (1 - aspect) / 0.55) : 0;
  camera.fov = 45 + portrait * 14;
  camera.position.set(0, 3.2 + portrait * 1.1, 6.8 + portrait * 1.4);
  camera.lookAt(0, 0.35, 0);
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
}
setRendererSize();

const resizeObserver = new ResizeObserver(setRendererSize);
resizeObserver.observe(componentEl);
window.addEventListener('resize', setRendererSize, { passive: true });
window.visualViewport?.addEventListener('resize', setRendererSize, { passive: true });

// ============== O(1) Mathematical Plane Raycasting (Mouse + Touch) ==============
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(config.terrainHeight * 0.35));
const hitPoint = new THREE.Vector3();

let prevFX = -1;
let prevFY = -1;
let lastMoveTime = -Infinity;
let tapHoldUntil = 0;
let fluidActive = true;
let hoverActive = 0;
let targetHoverActive = 0;

function interactAt(clientX, clientY, isTouch) {
  const rect = componentEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointerNDC, camera);
  if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
    const u = hitPoint.x / TERRAIN_SIZE + 0.5;
    const v = 0.5 - hitPoint.z / TERRAIN_SIZE;
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
      gridMaterial.uniforms.uHoverUV.value.set(u, v);
      // Slightly wider glow on touch so the effect peeks clearly around a fingertip
      gridMaterial.uniforms.uHoverRadius.value = isTouch ? config.hoverRadius * 1.35 : config.hoverRadius;
      targetHoverActive = 1;

      const fx = u * FLUID_RES;
      const fy = v * FLUID_RES;
      if (prevFX < 0) {
        prevFX = fx;
        prevFY = fy;
      }
      fluidMaterial.uniforms.iMouse.value.set(fx, fy, prevFX, prevFY);
      prevFX = fx;
      prevFY = fy;
      lastMoveTime = performance.now();
      fluidActive = true;
      return;
    }
  }

  targetHoverActive = 0;
  prevFX = -1;
  prevFY = -1;
}

function clearInteraction(withTapHold = false) {
  prevFX = -1;
  prevFY = -1;
  fluidMaterial.uniforms.iMouse.value.set(0, 0, -1, -1);
  if (!withTapHold || performance.now() >= tapHoldUntil) {
    targetHoverActive = 0;
  }
}

// Mouse / Pen events (ignore touch here to avoid duplicate firing)
function onPointerMove(e) {
  if (e.pointerType === 'touch') return;
  interactAt(e.clientX, e.clientY, false);
}

function onPointerLeave(e) {
  if (e.pointerType === 'touch') return;
  clearInteraction(false);
}

// Passive Touch events (continue working cleanly during vertical page scroll on iOS/Android)
function onTouchStart(e) {
  if (!e.touches.length) return;
  const t = e.touches[0];
  prevFX = -1;
  prevFY = -1;
  tapHoldUntil = performance.now() + 240;
  interactAt(t.clientX, t.clientY, true);
}

function onTouchMove(e) {
  if (!e.touches.length) return;
  const t = e.touches[0];
  interactAt(t.clientX, t.clientY, true);
}

function onTouchEnd() {
  clearInteraction(true);
}

if (hoverEnabled) {
  componentEl.addEventListener('pointermove', onPointerMove, { passive: true });
  componentEl.addEventListener('pointerleave', onPointerLeave, { passive: true });
  componentEl.addEventListener('touchstart', onTouchStart, { passive: true });
  componentEl.addEventListener('touchmove', onTouchMove, { passive: true });
  componentEl.addEventListener('touchend', onTouchEnd, { passive: true });
  componentEl.addEventListener('touchcancel', onTouchEnd, { passive: true });
}

// ============== Context Loss, Visibility & Animation Loop ==============
let frameCount = 0;
let isVisible = true;
let isPageVisible = !document.hidden;
let contextLost = false;
let rafId = null;
let lastFrameTime = performance.now();

const maxDecay = Math.max(config.fluidDecay, config.trailLength);
const fluidSleepMs = maxDecay < 0.999
  ? Math.ceil(Math.log(0.002) / Math.log(maxDecay)) * (1000 / 60)
  : Infinity;

function onContextLost(e) {
  e.preventDefault();
  contextLost = true;
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

function onContextRestored() {
  contextLost = false;
  frameCount = 0;
  fluidActive = true;
  setRendererSize();
  startLoop();
}

renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

function animate(now) {
  rafId = null;
  if (!isVisible || !isPageVisible || contextLost) return;
  rafId = requestAnimationFrame(animate);

  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) * 0.001));
  lastFrameTime = now;

  // Release brief touch-tap hold once elapsed
  if (tapHoldUntil > 0 && now >= tapHoldUntil) {
    tapHoldUntil = 0;
    if (prevFX < 0) targetHoverActive = 0;
  }

  hoverActive += (targetHoverActive - hoverActive) * Math.min(1, dt * 12);
  if (Math.abs(hoverActive - targetHoverActive) < 0.001) hoverActive = targetHoverActive;

  gridMaterial.uniforms.iTime.value = now * 0.001;
  gridMaterial.uniforms.uHoverActive.value = hoverActive;

  if (now - lastMoveTime > 100) {
    fluidMaterial.uniforms.iMouse.value.set(0, 0, -1, -1);
    prevFX = -1;
    prevFY = -1;
  }

  if (fluidActive || frameCount < 2) {
    fluidMaterial.uniforms.iFrame.value = frameCount;
    fluidMaterial.uniforms.iPreviousFrame.value = previousFluidTarget.texture;

    renderer.setRenderTarget(currentFluidTarget);
    renderer.render(fluidScene, fluidCamera);
    renderer.setRenderTarget(null);

    gridMaterial.uniforms.iFluid.value = currentFluidTarget.texture;
    [currentFluidTarget, previousFluidTarget] = [previousFluidTarget, currentFluidTarget];
    frameCount++;

    if (frameCount >= 2 && now - lastMoveTime > fluidSleepMs) {
      fluidActive = false;
    }
  }

  renderer.render(scene, camera);
}

function startLoop() {
  if (rafId === null && isVisible && isPageVisible && !contextLost) {
    lastFrameTime = performance.now();
    rafId = requestAnimationFrame(animate);
  }
}

const intersectionObserver = new IntersectionObserver(
  ([entry]) => {
    isVisible = entry.isIntersecting;
    if (isVisible) startLoop();
  },
  { threshold: 0.01 }
);
intersectionObserver.observe(componentEl);

function onVisibilityChange() {
  isPageVisible = !document.hidden;
  if (isPageVisible) startLoop();
}
document.addEventListener('visibilitychange', onVisibilityChange);

startLoop();

export function destroyFluidGradient() {
  if (rafId !== null) cancelAnimationFrame(rafId);
  resizeObserver.disconnect();
  intersectionObserver.disconnect();
  document.removeEventListener('visibilitychange', onVisibilityChange);
  window.removeEventListener('resize', setRendererSize);
  window.visualViewport?.removeEventListener('resize', setRendererSize);
  componentEl.removeEventListener('pointermove', onPointerMove);
  componentEl.removeEventListener('pointerleave', onPointerLeave);
  componentEl.removeEventListener('touchstart', onTouchStart);
  componentEl.removeEventListener('touchmove', onTouchMove);
  componentEl.removeEventListener('touchend', onTouchEnd);
  componentEl.removeEventListener('touchcancel', onTouchEnd);
  renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
  renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
  currentFluidTarget.dispose();
  previousFluidTarget.dispose();
  fluidMaterial.dispose();
  gridMaterial.dispose();
  fluidQuad.geometry.dispose();
  tileGeo.dispose();
  renderer.dispose();
  renderer.domElement.remove();
}