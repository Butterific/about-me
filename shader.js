import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.158.0/build/three.module.js';

// ============== Shaders ==============

const fluidVertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// UV-space 4-step advection fluid sim with hardware wrapping & brush bounding cull
const fluidShader = `
  precision mediump float;

  uniform vec2 uTexelSize;
  uniform vec4 iMouse; // xy = current UV, zw = prev UV (z < 0 when inactive)
  uniform int iFrame;
  uniform sampler2D iPreviousFrame;
  uniform float uBrushRadiusSq;
  uniform float uInvBrushRadiusSq;
  uniform float uBrushStrength;
  uniform float uFluidDecay;
  uniform float uTrailLength;
  uniform float uFlowSpeed;

  varying vec2 vUv;

  float segDistSq(vec2 p, vec2 a, vec2 b) {
    vec2 ba = b - a;
    float h = clamp(dot(p - a, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    vec2 d = p - a - ba * h;
    return dot(d, d);
  }

  void main() {
    if (iFrame < 1) {
      gl_FragColor = vec4(0.0);
      return;
    }

    vec2 uv = vUv;
    vec2 advectScale = uFlowSpeed * uTexelSize;
    for (int i = 0; i < 4; i++) {
      uv -= advectScale * texture2D(iPreviousFrame, uv).xy;
    }

    vec3 me = texture2D(iPreviousFrame, uv).xyz;
    vec3 n  = texture2D(iPreviousFrame, uv + vec2(0.0, uTexelSize.y)).xyz;
    vec3 s  = texture2D(iPreviousFrame, uv - vec2(0.0, uTexelSize.y)).xyz;
    vec3 e  = texture2D(iPreviousFrame, uv + vec2(uTexelSize.x, 0.0)).xyz;
    vec3 w  = texture2D(iPreviousFrame, uv - vec2(uTexelSize.x, 0.0)).xyz;

    // Diffuse & pressure gradient (only .xyz used)
    vec3 avg = 0.25 * (n + s + e + w);
    me = mix(me, avg, vec3(0.18, 0.18, 0.9));
    me.xy += (40.0 * uFlowSpeed) * vec2(e.z - w.z, n.z - s.z) * uTexelSize;

    me.xy *= uFluidDecay;
    me.z  *= uTrailLength;

    if (iMouse.z > 0.0) {
      // Fast AABB reject before computing segment distance & exp()
      vec2 lo = min(iMouse.xy, iMouse.zw) - uBrushRadiusSq;
      vec2 hi = max(iMouse.xy, iMouse.zw) + uBrushRadiusSq;
      if (all(greaterThanEqual(vUv, lo)) && all(lessThanEqual(vUv, hi))) {
        float d2 = segDistSq(vUv, iMouse.xy, iMouse.zw);
        float falloff = exp(-d2 * uInvBrushRadiusSq);
        vec2 m = (iMouse.xy - iMouse.zw) / uTexelSize;
        float l = length(m);
        if (l > 8.0) m *= 8.0 / l;

        me.xy += (0.04 * uBrushStrength) * falloff * m;
        me.z  += (0.15 * uBrushStrength) * falloff;
      }
    }

    gl_FragColor = vec4(clamp(me, -0.35, 0.35), 0.0);
  }
`;

// Single-pass analytical fBm derivatives + 4-tap fluid ripple normals
const landscapeVertexShader = `
  uniform float iTime;
  uniform sampler2D iFluid;
  uniform vec2 uFluidTexel;
  uniform float uDistortionAmount;
  uniform float uIdleSpeed;
  uniform float uTerrainHeight;

  varying float vH;
  varying float vFog;
  varying float vFluidEnergy;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  // Returns vec3(value, dValue/dx, dValue/dy)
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

  // 4-octave fBm with exact analytical gradient (replaces 5x fbm calls)
  vec3 fbmd(vec2 p) {
    float v = 0.0;
    vec2 grad = vec2(0.0);
    float a = 0.5;

    // Pre-scaled rotation matrix (rot * 2.02) and its transpose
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
    vec3 fluid = texture2D(iFluid, uv).xyz;
    vFluidEnergy = clamp(length(fluid.xy) * 2.5 + abs(fluid.z), 0.0, 1.0);

    vec2 p = uv * 3.8 + vec2(0.0, iTime * uIdleSpeed * 0.12) + fluid.xy * (uDistortionAmount * 0.6);
    vec3 n = fbmd(p);

    // Smoothstep height + chain-rule derivative
    float t = clamp((n.x - 0.15) * 1.369863, 0.0, 1.0); // 1.0 / (0.88 - 0.15)
    float hTerrain = t * t * (3.0 - 2.0 * t) * uTerrainHeight;
    float dhTerrain = (6.0 * t * (1.0 - t) * 1.369863) * uTerrainHeight * 3.8;
    vec2 gradUV = n.yz * dhTerrain;

    // Fluid height + 4-tap texel gradient
    float hFluid = (fluid.z * 1.4 + (fluid.x + fluid.y) * 0.5) * uDistortionAmount;
    vec3 fL = texture2D(iFluid, uv - vec2(uFluidTexel.x, 0.0)).xyz;
    vec3 fR = texture2D(iFluid, uv + vec2(uFluidTexel.x, 0.0)).xyz;
    vec3 fD = texture2D(iFluid, uv - vec2(0.0, uFluidTexel.y)).xyz;
    vec3 fU = texture2D(iFluid, uv + vec2(0.0, uFluidTexel.y)).xyz;

    float hFL = fL.z * 1.4 + (fL.x + fL.y) * 0.5;
    float hFR = fR.z * 1.4 + (fR.x + fR.y) * 0.5;
    float hFD = fD.z * 1.4 + (fD.x + fD.y) * 0.5;
    float hFU = fU.z * 1.4 + (fU.x + fU.y) * 0.5;
    gradUV += vec2(hFR - hFL, hFU - hFD) * (uDistortionAmount / (2.0 * uFluidTexel.x));

    float h = hTerrain + hFluid;
    vec3 displaced = vec3(position.xy, position.z + h);

    // Plane is 16x16 world units
    vec3 localNormal = normalize(vec3(-gradUV.x, -gradUV.y, 16.0));
    vNormal = normalize(mat3(modelMatrix) * localNormal);

    vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
    vec3 toCam = cameraPosition - worldPos.xyz;
    float dist = length(toCam);

    vViewDir = toCam / max(dist, 1e-5);
    vFog = smoothstep(5.5, 13.5, dist);
    vH = clamp(h / max(uTerrainHeight, 0.001), 0.0, 1.0);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

// Streamlined twilight shading using vertex-interpolated fog, view dir, and elevation
const landscapeFragmentShader = `
  precision mediump float;

  uniform vec3 uColor1;
  uniform vec3 uColor2;
  uniform vec3 uColor3;
  uniform vec3 uColor4;
  uniform float uColorIntensity;

  varying float vH;
  varying float vFog;
  varying float vFluidEnergy;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  // Pre-normalized vec3(-0.6, 0.45, -0.65)
  const vec3 SUN_DIR = vec3(-0.605406, 0.454054, -0.655856);

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewDir);

    vec3 albedo = mix(uColor1, uColor2, smoothstep(0.1, 0.55, vH));
    albedo = mix(albedo, uColor3, smoothstep(0.5, 0.92, vH));
    albedo = mix(albedo, uColor4, vFluidEnergy * 0.35 + smoothstep(0.82, 1.0, vH) * 0.25);

    float diff = clamp(dot(N, SUN_DIR) * 0.74074 + 0.25926, 0.0, 1.0);
    float fresnelBase = 1.0 - max(dot(N, V), 0.0);
    float fresnel = fresnelBase * fresnelBase * fresnelBase;

    vec3 col = albedo * (0.35 + 0.75 * diff) * uColorIntensity;
    col += uColor4 * fresnel * 0.18;
    col = mix(col, uColor1, vFog);

    gl_FragColor = vec4(col, 1.0);
  }
`;

// ============== Config & Setup ==============
const asNumber = (v, d) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : d);
const asBoolean = (v, d = false) =>
  v == null ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase().trim());
const asColorLinear = (hex, fallback = '#ffffff') => {
  const c = new THREE.Color(hex || fallback);
  c.convertSRGBToLinear();
  return [c.r, c.g, c.b];
};

const componentEl = document.querySelector('[fc-fluid-gradient="component"]') || document.body;
const attr = (name) => componentEl.getAttribute(name);

const config = {
  brushSize:        asNumber(attr('fc-fluid-gradient-brush-size'), 18.0),
  brushStrength:    asNumber(attr('fc-fluid-gradient-brush-strength'), 0.6),
  distortionAmount: asNumber(attr('fc-fluid-gradient-distortion-amount'), 0.5),
  fluidDecay:       asNumber(attr('fc-fluid-gradient-fluid-decay'), 0.95),
  trailLength:      asNumber(attr('fc-fluid-gradient-trail-length'), 0.92),
  color1:           attr('fc-fluid-gradient-color-1') || '#0d1321',
  color2:           attr('fc-fluid-gradient-color-2') || '#1d2d44',
  color3:           attr('fc-fluid-gradient-color-3') || '#3e5c76',
  color4:           attr('fc-fluid-gradient-color-4') || '#e0a96d',
  colorIntensity:   asNumber(attr('fc-fluid-gradient-color-intensity'), 1.1),
  dprMax:           asNumber(attr('fc-fluid-gradient-dpr-max'), 1.5),
  flowSpeed:        asNumber(attr('fc-fluid-gradient-flow-speed'), 0.4),
  idleSpeed:        asNumber(attr('fc-fluid-gradient-idle-speed'), 0.5),
  terrainHeight:    asNumber(attr('fc-fluid-gradient-terrain-height'), 1.8),
};

const hoverEnabled = asBoolean(attr('fc-fluid-gradient-hover'), true);

// ============== Renderer & Scene ==============
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  stencil: false,
  powerPreference: 'high-performance',
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, config.dprMax));
componentEl.appendChild(renderer.domElement);

const fluidCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const fluidScene = new THREE.Scene();

const scene = new THREE.Scene();
scene.background = new THREE.Color(config.color1);

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50);
camera.position.set(0, 2.8, 6.8);
camera.lookAt(0, 0.35, 0);

const FLUID_RES = 256;
const rtOptions = {
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  wrapS: THREE.RepeatWrapping,
  wrapT: THREE.RepeatWrapping,
  format: THREE.RGBAFormat,
  type: THREE.HalfFloatType,
  depthBuffer: false,
  stencilBuffer: false,
};
let currentFluidTarget = new THREE.WebGLRenderTarget(FLUID_RES, FLUID_RES, rtOptions);
let previousFluidTarget = currentFluidTarget.clone();

// Precompute UV-space brush constants
const brushRadiusUV = Math.max(config.brushSize, 1.0) / FLUID_RES;
const brushRadiusSqUV = brushRadiusUV * brushRadiusUV;

const fluidMaterial = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  uniforms: {
    uTexelSize: { value: new THREE.Vector2(1 / FLUID_RES, 1 / FLUID_RES) },
    iMouse: { value: new THREE.Vector4(0, 0, -1, -1) },
    iFrame: { value: 0 },
    iPreviousFrame: { value: null },
    uBrushRadiusSq: { value: brushRadiusSqUV },
    uInvBrushRadiusSq: { value: 1.0 / brushRadiusSqUV },
    uBrushStrength: { value: config.brushStrength },
    uFluidDecay: { value: config.fluidDecay },
    uTrailLength: { value: config.trailLength },
    uFlowSpeed: { value: config.flowSpeed },
  },
  vertexShader: fluidVertexShader,
  fragmentShader: fluidShader,
});

const landscapeMaterial = new THREE.ShaderMaterial({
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
  },
  vertexShader: landscapeVertexShader,
  fragmentShader: landscapeFragmentShader,
});

const fluidQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fluidMaterial);
fluidScene.add(fluidQuad);

const TERRAIN_SIZE = 16;
const terrainGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, 128, 128);
const terrainMesh = new THREE.Mesh(terrainGeo, landscapeMaterial);
terrainMesh.rotation.x = -Math.PI / 2;
scene.add(terrainMesh);

// ============== Resize ==============
let rect = componentEl.getBoundingClientRect();
function setRendererSize() {
  rect = componentEl.getBoundingClientRect();
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  renderer.setSize(width, height, false);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
setRendererSize();

const resizeObserver = new ResizeObserver(setRendererSize);
resizeObserver.observe(componentEl);

// ============== O(1) Mathematical Plane Raycasting ==============
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPoint = new THREE.Vector3();
let prevU = -1, prevV = -1, lastMoveTime = -Infinity;
let fluidActive = true;

function onPointerMove(e) {
  pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointerNDC, camera);
  if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
    const u = hitPoint.x / TERRAIN_SIZE + 0.5;
    const v = 0.5 - hitPoint.z / TERRAIN_SIZE;
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
      if (prevU < 0) {
        prevU = u;
        prevV = v;
      }
      fluidMaterial.uniforms.iMouse.value.set(u, v, prevU, prevV);
      prevU = u;
      prevV = v;
      lastMoveTime = performance.now();
      fluidActive = true;
    }
  }
}

if (hoverEnabled) {
  componentEl.addEventListener('pointermove', onPointerMove, { passive: true });
}

// ============== Visibility & Animation Loop ==============
let frameCount = 0;
let isVisible = true;
let isPageVisible = !document.hidden;
let rafId = null;

// Estimate frames until fluid decays below perceptual threshold (~0.002)
const maxDecay = Math.max(config.fluidDecay, config.trailLength);
const fluidSleepMs = maxDecay < 0.999
  ? Math.ceil(Math.log(0.002) / Math.log(maxDecay)) * (1000 / 60)
  : Infinity;

function animate(now) {
  rafId = null;
  if (!isVisible || !isPageVisible) return;
  rafId = requestAnimationFrame(animate);

  landscapeMaterial.uniforms.iTime.value = now * 0.001;

  if (now - lastMoveTime > 100) {
    fluidMaterial.uniforms.iMouse.value.set(0, 0, -1, -1);
    prevU = -1;
    prevV = -1;
  }

  // Run fluid pass only while ripples are active (or on frame 0 clear)
  if (fluidActive || frameCount === 0) {
    fluidMaterial.uniforms.iFrame.value = frameCount;
    fluidMaterial.uniforms.iPreviousFrame.value = previousFluidTarget.texture;

    renderer.setRenderTarget(currentFluidTarget);
    renderer.render(fluidScene, fluidCamera);
    renderer.setRenderTarget(null);

    landscapeMaterial.uniforms.iFluid.value = currentFluidTarget.texture;
    [currentFluidTarget, previousFluidTarget] = [previousFluidTarget, currentFluidTarget];
    frameCount++;

    if (now - lastMoveTime > fluidSleepMs) {
      fluidActive = false;
    }
  }

  renderer.render(scene, camera);
}

function startLoop() {
  if (rafId === null && isVisible && isPageVisible) {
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

// Optional cleanup helper for SPA / component unmounts
export function destroyFluidGradient() {
  if (rafId !== null) cancelAnimationFrame(rafId);
  resizeObserver.disconnect();
  intersectionObserver.disconnect();
  document.removeEventListener('visibilitychange', onVisibilityChange);
  componentEl.removeEventListener('pointermove', onPointerMove);
  currentFluidTarget.dispose();
  previousFluidTarget.dispose();
  fluidMaterial.dispose();
  landscapeMaterial.dispose();
  fluidQuad.geometry.dispose();
  terrainGeo.dispose();
  renderer.dispose();
}