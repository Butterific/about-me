import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.158.0/build/three.module.js';

// ============== Shaders ==============

const fluidVertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Lighter 4-step advection fluid sim running at 256x256
const fluidShader = `
  precision highp float;

  uniform vec2 iResolution;
  uniform vec4 iMouse;
  uniform int iFrame;
  uniform sampler2D iPreviousFrame;
  uniform float uBrushSize;
  uniform float uBrushStrength;
  uniform float uFluidDecay;
  uniform float uTrailLength;
  uniform float uFlowSpeed;

  varying vec2 vUv;

  float ln(vec2 p, vec2 a, vec2 b) {
    vec2 ba = b - a;
    float h = clamp(dot(p - a, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
    return length(p - a - ba * h);
  }

  vec4 samplePrev(vec2 coord) {
    return texture2D(iPreviousFrame, fract(coord / iResolution));
  }

  void main() {
    vec2 U = vUv * iResolution;

    if (iFrame < 1) {
      gl_FragColor = vec4(0.0);
      return;
    }

    vec2 v = U;
    for (int i = 0; i < 4; i++) {
      v -= uFlowSpeed * samplePrev(v).xy;
    }

    vec4 me = samplePrev(v);
    vec4 n = samplePrev(v + vec2(0.0, 1.0));
    vec4 s = samplePrev(v - vec2(0.0, 1.0));
    vec4 e = samplePrev(v + vec2(1.0, 0.0));
    vec4 w = samplePrev(v - vec2(1.0, 0.0));

    // Diffuse & pressure gradient
    vec4 avg = 0.25 * (n + s + e + w);
    me = mix(me, avg, vec4(0.18, 0.18, 0.9, 0.0));
    me.xy += (40.0 * uFlowSpeed) * vec2(e.z - w.z, n.z - s.z) / iResolution;

    me.xy *= uFluidDecay;
    me.z  *= uTrailLength;

    if (iMouse.z > 0.0) {
      float q = ln(U, iMouse.xy, iMouse.zw);
      vec2 m = iMouse.xy - iMouse.zw;
      float l = length(m);
      if (l > 0.0) m = min(l, 8.0) * (m / l);

      float falloff = exp(-(q * q) / max(uBrushSize * uBrushSize, 1.0));
      me.xy += (0.04 * uBrushStrength) * falloff * m;
      me.z  += (0.15 * uBrushStrength) * falloff;
    }

    gl_FragColor = clamp(me, -0.35, 0.35);
  }
`;

// Smooth procedural hills + fluid ripple displacement + analytical finite-difference normals
const landscapeVertexShader = `
  uniform float iTime;
  uniform sampler2D iFluid;
  uniform float uDistortionAmount;
  uniform float uIdleSpeed;
  uniform float uTerrainHeight;

  varying float vElevation;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vFluidEnergy;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.02;
      a *= 0.5;
    }
    return v;
  }

  float getHeight(vec2 uv) {
    vec4 fluid = texture2D(iFluid, uv);
    vec2 p = uv * 3.8 + vec2(0.0, iTime * uIdleSpeed * 0.12);
    p += fluid.xy * uDistortionAmount * 0.6;

    float h = fbm(p);
    // Smooth rolling valleys and soft peaks
    h = smoothstep(0.15, 0.88, h) * uTerrainHeight;
    // Gentle fluid lift
    h += (fluid.z * 1.4 + (fluid.x + fluid.y) * 0.5) * uDistortionAmount;
    return h;
  }

  void main() {
    float h = getHeight(uv);
    vec4 fluid = texture2D(iFluid, uv);
    vFluidEnergy = clamp(length(fluid.xy) * 2.5 + abs(fluid.z), 0.0, 1.0);

    // Smooth normal via finite differences
    float eps = 0.008;
    float hL = getHeight(uv - vec2(eps, 0.0));
    float hR = getHeight(uv + vec2(eps, 0.0));
    float hD = getHeight(uv - vec2(0.0, eps));
    float hU = getHeight(uv + vec2(0.0, eps));
    // Plane is 16x16 world units, so eps in UV = eps * 16.0 in world space
    float stepWorld = eps * 16.0;
    vec3 localNormal = normalize(vec3(hL - hR, hD - hU, 2.0 * stepWorld));

    vec3 displaced = position;
    displaced.z += h;

    vElevation = h;
    vNormal = normalize(mat3(modelMatrix) * localNormal);

    vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

// Soft atmospheric twilight shading
const landscapeFragmentShader = `
  precision highp float;

  uniform vec3 uColor1; // Fog / deep valley
  uniform vec3 uColor2; // Mid-slope
  uniform vec3 uColor3; // High ridge
  uniform vec3 uColor4; // Subtle peak / ripple accent
  uniform float uColorIntensity;
  uniform float uTerrainHeight;

  varying float vElevation;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vFluidEnergy;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    float h = clamp(vElevation / max(uTerrainHeight, 0.001), 0.0, 1.0);

    // Layered elevation palette
    vec3 albedo = mix(uColor1, uColor2, smoothstep(0.1, 0.55, h));
    albedo = mix(albedo, uColor3, smoothstep(0.5, 0.92, h));
    albedo = mix(albedo, uColor4, vFluidEnergy * 0.35 + smoothstep(0.82, 1.0, h) * 0.25);

    // Soft wrap-around sun + cool sky ambient
    vec3 sunDir = normalize(vec3(-0.6, 0.45, -0.65));
    float diff = clamp((dot(N, sunDir) + 0.35) / 1.35, 0.0, 1.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

    vec3 col = albedo * (0.35 + 0.75 * diff) * uColorIntensity;
    col += uColor4 * fresnel * 0.18;

    // Seamless radial + distance fog into uColor1
    float dist = length(cameraPosition - vWorldPos);
    float fog = smoothstep(5.5, 13.5, dist);
    col = mix(col, uColor1, fog);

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
  color1:           attr('fc-fluid-gradient-color-1') || '#0d1321', // Deep twilight mist
  color2:           attr('fc-fluid-gradient-color-2') || '#1d2d44', // Slate foothills
  color3:           attr('fc-fluid-gradient-color-3') || '#3e5c76', // Cool mountain ridge
  color4:           attr('fc-fluid-gradient-color-4') || '#e0a96d', // Warm horizon / ripple highlight
  colorIntensity:   asNumber(attr('fc-fluid-gradient-color-intensity'), 1.1),
  dprMax:           asNumber(attr('fc-fluid-gradient-dpr-max'), 1.5),
  flowSpeed:        asNumber(attr('fc-fluid-gradient-flow-speed'), 0.4),
  idleSpeed:        asNumber(attr('fc-fluid-gradient-idle-speed'), 0.5),
  terrainHeight:    asNumber(attr('fc-fluid-gradient-terrain-height'), 1.8),
};

const hoverEnabled = asBoolean(attr('fc-fluid-gradient-hover'), true);

// ============== Renderer & Scene ==============
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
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

// Fixed low-res fluid targets (huge performance win + smoother ripples)
const FLUID_RES = 256;
const rtOptions = {
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  format: THREE.RGBAFormat,
  type: THREE.HalfFloatType,
  depthBuffer: false,
  stencilBuffer: false,
};
let currentFluidTarget = new THREE.WebGLRenderTarget(FLUID_RES, FLUID_RES, rtOptions);
let previousFluidTarget = currentFluidTarget.clone();

const fluidMaterial = new THREE.ShaderMaterial({
  uniforms: {
    iResolution: { value: new THREE.Vector2(FLUID_RES, FLUID_RES) },
    iMouse: { value: new THREE.Vector4(0, 0, 0, 0) },
    iFrame: { value: 0 },
    iPreviousFrame: { value: null },
    uBrushSize: { value: config.brushSize },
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
    iFluid: { value: null },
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

fluidScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fluidMaterial));

// 128x128 segments is plenty with smooth analytical normals
const TERRAIN_SIZE = 16;
const terrainMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, 128, 128),
  landscapeMaterial
);
terrainMesh.rotation.x = -Math.PI / 2;
scene.add(terrainMesh);

// ============== Resize ==============
function setRendererSize() {
  const r = componentEl.getBoundingClientRect();
  const width = Math.max(1, r.width);
  const height = Math.max(1, r.height);
  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
setRendererSize();
window.addEventListener('resize', setRendererSize);

// ============== O(1) Mathematical Plane Raycasting ==============
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPoint = new THREE.Vector3();
let prevFX = 0, prevFY = 0, lastMoveTime = 0;

if (hoverEnabled) {
  componentEl.addEventListener('pointermove', (e) => {
    const r = componentEl.getBoundingClientRect();
    pointerNDC.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointerNDC.y = -((e.clientY - r.top) / r.height) * 2 + 1;

    raycaster.setFromCamera(pointerNDC, camera);
    if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
      const u = hitPoint.x / TERRAIN_SIZE + 0.5;
      const v = 0.5 - hitPoint.z / TERRAIN_SIZE;
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
        const fx = u * FLUID_RES;
        const fy = v * FLUID_RES;
        fluidMaterial.uniforms.iMouse.value.set(fx, fy, prevFX, prevFY);
        prevFX = fx;
        prevFY = fy;
        lastMoveTime = performance.now();
      }
    }
  });
}

// ============== Animation Loop ==============
let frameCount = 0;
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();

  landscapeMaterial.uniforms.iTime.value = now * 0.001;
  fluidMaterial.uniforms.iFrame.value = frameCount;

  if (now - lastMoveTime > 100) {
    fluidMaterial.uniforms.iMouse.value.set(0, 0, 0, 0);
  }

  fluidMaterial.uniforms.iPreviousFrame.value = previousFluidTarget.texture;
  renderer.setRenderTarget(currentFluidTarget);
  renderer.render(fluidScene, fluidCamera);

  landscapeMaterial.uniforms.iFluid.value = currentFluidTarget.texture;
  renderer.setRenderTarget(null);
  renderer.render(scene, camera);

  [currentFluidTarget, previousFluidTarget] = [previousFluidTarget, currentFluidTarget];
  frameCount++;
}
animate();