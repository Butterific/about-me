import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.158.0/build/three.module.js';

// ============== Inline Shaders ==============

// 1. Pass-through vertex shader for the 2D offscreen fluid simulation
const fluidVertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// 2. Fluid simulation fragment shader (unchanged core, drives interactive ripples)
const fluidShader = `
  precision highp float;

  uniform float uSoftReset;
  uniform float iTime;
  uniform vec2 iResolution;
  uniform vec4 iMouse;
  uniform int iFrame;
  uniform sampler2D iPreviousFrame;
  uniform float uBrushSize;
  uniform float uBrushStrength;
  uniform float uFluidDecay;
  uniform float uTrailLength;
  uniform float uStopDecay;
  uniform float uFlowSpeed;

  varying vec2 vUv;
  vec2 ur, U;

  float ln(vec2 p, vec2 a, vec2 b) {
    return length(p - a - (b - a) * clamp(dot(p - a, b - a) / dot(b - a, b - a), 0.0, 1.0));
  }

  vec4 t(vec2 v, int a, int b) {
    return texture2D(iPreviousFrame, fract((v + vec2(float(a), float(b))) / ur));
  }

  vec4 t(vec2 v) {
    return texture2D(iPreviousFrame, fract(v / ur));
  }

  float area(vec2 a, vec2 b, vec2 c) {
    float A = length(b - c), B = length(c - a), C = length(a - b), s = 0.5 * (A + B + C);
    return sqrt(max(0.0, s * (s - A) * (s - B) * (s - C)));
  }

  void main() {
    U = vUv * iResolution;
    ur = iResolution.xy;

    if (iFrame < 1) {
      float w = 0.5 + sin(0.2 * U.x) * 0.5;
      float q = length(U - 0.5 * ur);
      gl_FragColor = vec4(0.1 * exp(-0.001 * q * q), 0.0, 0.0, w);
    } else {
      vec2 v = U, A = v + vec2(1,1), B = v + vec2(1,-1), C = v + vec2(-1,1), D = v + vec2(-1,-1);

      for (int i = 0; i < 8; i++) {
        v -= uFlowSpeed * t(v).xy;
        A -= uFlowSpeed * t(A).xy;
        B -= uFlowSpeed * t(B).xy;
        C -= uFlowSpeed * t(C).xy;
        D -= uFlowSpeed * t(D).xy;
      }

      vec4 me = t(v);
      vec4 n = t(v, 0, 1), e = t(v, 1, 0), s = t(v, 0, -1), wv = t(v, -1, 0);
      vec4 ne = 0.25 * (n + e + s + wv);
      me = mix(t(v), ne, vec4(0.15, 0.15, 0.95, 0.0));
      me.z -= uFlowSpeed * 0.01 * ((area(A, B, C) + area(B, C, D)) - 4.0);

      vec4 pr = vec4(e.z, wv.z, n.z, s.z);
      me.xy = me.xy + (100.0 * uFlowSpeed) * vec2(pr.x - pr.y, pr.z - pr.w) / ur;

      float decay = pow(uFluidDecay, max(uFlowSpeed, 0.001));
      me.xy *= decay;
      me.z  *= uTrailLength;

      if (iMouse.z > 0.0) {
        vec2 mousePos  = iMouse.xy;
        vec2 mousePrev = iMouse.zw;
        float q = ln(U, mousePos, mousePrev);
        vec2 m = mousePos - mousePrev;
        float l = length(m);
        if (l > 0.0) m = min(l, 10.0) * m / l;

        float brushSizeFactor = 1e-4 / uBrushSize;
        float strengthFactor  = 0.03 * uBrushStrength;
        float falloff = pow(exp(-brushSizeFactor * q * q * q), 0.5);

        me.xyw += (strengthFactor * max(uFlowSpeed, 0.5)) * falloff * vec3(m, 10.0);

        if (length(mousePos - mousePrev) < 2.0) {
          float influence = exp(-length(U - mousePos) * 0.01);
          float cursorDecay = mix(1.0, uStopDecay, influence);
          me.xy *= cursorDecay;
          me.z  *= cursorDecay;
        }
      }
      me = mix(me, vec4(0.0), uSoftReset);
      gl_FragColor = clamp(me, -0.4, 0.4);
    }
  }
`;

// 3. 3D Landscape Vertex Shader (procedural fBM terrain + fluid displacement)
const landscapeVertexShader = `
  uniform float iTime;
  uniform sampler2D iFluid;
  uniform float uDistortionAmount;
  uniform float uIdleSpeed;
  uniform float uTerrainHeight;

  varying vec2 vUv;
  varying float vElevation;
  varying vec3 vWorldPos;
  varying float vFluidEnergy;

  // Compact 2D value noise + fBM for rolling mountains
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      value += amp * noise(p);
      p = rot * p * 2.05;
      amp *= 0.5;
    }
    return value;
  }

  void main() {
    vUv = uv;

    // Sample fluid buffer to warp coordinates and lift terrain
    vec4 fluid = texture2D(iFluid, uv);
    float fluidWave = (fluid.x + fluid.y) * 1.5 + fluid.z * 2.0;
    vFluidEnergy = length(fluid.xy);

    // Slowly drift terrain forward along Z
    vec2 terrainCoord = uv * 5.0 + vec2(0.0, iTime * uIdleSpeed * 0.15);
    terrainCoord += fluid.xy * uDistortionAmount * 1.5;

    // Ridge-like mountain height
    float baseHeight = fbm(terrainCoord);
    float ridge = 1.0 - abs(baseHeight * 2.0 - 1.0);
    float elevation = mix(baseHeight, ridge * ridge, 0.45) * uTerrainHeight;

    // Add interactive fluid wave height
    elevation += fluidWave * uDistortionAmount * 2.5;

    vec3 displaced = position;
    // PlaneGeometry is rotated -PI/2 on X, so local Z is world Y (up)
    displaced.z += elevation;

    vElevation = elevation;
    vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldPosition.xyz;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

// 4. 3D Landscape Fragment Shader (elevation colors + directional lighting + fog)
const landscapeFragmentShader = `
  precision highp float;

  uniform vec3 uColor1; // Valley / low ground
  uniform vec3 uColor2; // Mid-slope
  uniform vec3 uColor3; // High ridge / shadow
  uniform vec3 uColor4; // Peak / fluid highlight
  uniform float uColorIntensity;
  uniform float uSoftness;
  uniform float uTerrainHeight;

  varying vec2 vUv;
  varying float vElevation;
  varying vec3 vWorldPos;
  varying float vFluidEnergy;

  void main() {
    // Reconstruct surface normal in world space using screen-space derivatives
    vec3 dx = dFdx(vWorldPos);
    vec3 dy = dFdy(vWorldPos);
    vec3 normal = normalize(cross(dx, dy));

    // Normalized height [0..1]
    float h = clamp(vElevation / max(uTerrainHeight, 0.001), 0.0, 1.0);
    float soft = clamp(uSoftness * 0.15, 0.02, 0.45);

    // Blend colors by elevation
    vec3 col = mix(uColor1, uColor2, smoothstep(0.15 - soft, 0.55 + soft, h));
    col = mix(col, uColor3, smoothstep(0.55 - soft, 0.85 + soft, h));
    col = mix(col, uColor4, smoothstep(0.75, 1.0, h) * 0.7 + clamp(vFluidEnergy * 2.0, 0.0, 0.6));

    // Simple directional sun + ambient light
    vec3 lightDir = normalize(vec3(0.5, 0.8, 0.4));
    float diff = max(dot(normal, lightDir), 0.0);
    float lighting = 0.35 + 0.65 * diff;
    col *= lighting * uColorIntensity * 1.6;

    // Distance fog fading into uColor1 at the horizon
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = smoothstep(5.0, 14.0, dist);
    col = mix(col, uColor1 * uColorIntensity, fogFactor);

    gl_FragColor = vec4(col, 1.0);
  }
`;

// ============== Helpers ==============
const asNumber = (v, d) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : d;
};
const asBoolean = (v, d = false) => {
  if (v == null) return d;
  const s = String(v).toLowerCase().trim();
  return s === '1' || s === 'true' || s === 'yes' || s === 'on';
};
const asColorLinear = (hexOrCss, fallbackHex = '#ffffff') => {
  let c;
  try { c = new THREE.Color(hexOrCss || fallbackHex); }
  catch { c = new THREE.Color(fallbackHex); }
  c.convertSRGBToLinear();
  return [c.r, c.g, c.b];
};

// ============== Root & Attributes ==============
const componentEl = document.querySelector('[fc-fluid-gradient="component"]') || document.body;

const guiEnabled = asBoolean(componentEl.getAttribute('fc-fluid-gradient-gui'), false);
const guiTitle   = componentEl.getAttribute('fc-fluid-gradient-gui-title') || 'Landscape Controls';

const defaults = {
  brushSize:         15.0,
  brushStrength:     0.8,
  distortionAmount:  0.6,
  fluidDecay:        0.96,
  trailLength:       0.6,
  stopDecay:         0.85,
  color1:            '#0b1020', // Deep valley / fog
  color2:            '#ba8e23', // Foothills
  color3:            '#1a2234', // Mountain slopes
  color4:            '#94fa92', // Peaks / ripple glow
  colorIntensity:    1.0,
  softness:          1.0,
  dprMax:            1.5,
  flowSpeed:         0.5,
  idleSpeed:         0.6,
  terrainHeight:     2.2,
};

const attr = (name) => componentEl.getAttribute(name);

const config = {
  brushSize:        asNumber(attr('fc-fluid-gradient-brush-size'),        defaults.brushSize),
  brushStrength:    asNumber(attr('fc-fluid-gradient-brush-strength'),    defaults.brushStrength),
  distortionAmount: asNumber(attr('fc-fluid-gradient-distortion-amount'), defaults.distortionAmount),
  fluidDecay:       asNumber(attr('fc-fluid-gradient-fluid-decay'),       defaults.fluidDecay),
  trailLength:      asNumber(attr('fc-fluid-gradient-trail-length'),      defaults.trailLength),
  stopDecay:        asNumber(attr('fc-fluid-gradient-stop-decay'),        defaults.stopDecay),
  color1:           attr('fc-fluid-gradient-color-1') || defaults.color1,
  color2:           attr('fc-fluid-gradient-color-2') || defaults.color2,
  color3:           attr('fc-fluid-gradient-color-3') || defaults.color3,
  color4:           attr('fc-fluid-gradient-color-4') || defaults.color4,
  colorIntensity:   asNumber(attr('fc-fluid-gradient-color-intensity'),   defaults.colorIntensity),
  softness:         asNumber(attr('fc-fluid-gradient-softness'),          defaults.softness),
  dprMax:           asNumber(attr('fc-fluid-gradient-dpr-max'),           defaults.dprMax),
  flowSpeed:        asNumber(attr('fc-fluid-gradient-flow-speed'),        defaults.flowSpeed),
  idleSpeed:        asNumber(attr('fc-fluid-gradient-idle-speed'),        defaults.idleSpeed),
  terrainHeight:    asNumber(attr('fc-fluid-gradient-terrain-height'),    defaults.terrainHeight),
};

const hoverEnabled = asBoolean(attr('fc-fluid-gradient-hover'), true);

// ============== Renderer & Cameras ==============
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, config.dprMax));
componentEl.appendChild(renderer.domElement);

// Offscreen 2D fluid pass
const fluidCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const fluidScene = new THREE.Scene();

// Main 3D landscape pass
const scene = new THREE.Scene();
scene.background = new THREE.Color(config.color1);

const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
camera.position.set(0, 3.2, 6.2);
camera.lookAt(0, 0.4, 0);

function getCanvasSize() {
  const r = componentEl.getBoundingClientRect();
  return { width: Math.max(1, r.width), height: Math.max(1, r.height) };
}

// ============== Render Targets ==============
const rtOptions = {
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  format: THREE.RGBAFormat,
  type: THREE.HalfFloatType,
  depthBuffer: false,
  stencilBuffer: false,
};
const fluidTarget1 = new THREE.WebGLRenderTarget(1, 1, rtOptions);
const fluidTarget2 = fluidTarget1.clone();
let currentFluidTarget = fluidTarget1;
let previousFluidTarget = fluidTarget2;

// ============== Materials & Meshes ==============
const fluidMaterial = new THREE.ShaderMaterial({
  uniforms: {
    iTime: { value: 0 },
    iResolution: { value: new THREE.Vector2(1, 1) },
    iMouse: { value: new THREE.Vector4(0, 0, 0, 0) },
    iFrame: { value: 0 },
    iPreviousFrame: { value: null },
    uBrushSize: { value: config.brushSize },
    uBrushStrength: { value: config.brushStrength },
    uFluidDecay: { value: config.fluidDecay },
    uTrailLength: { value: config.trailLength },
    uStopDecay: { value: config.stopDecay },
    uSoftReset: { value: 0.0 },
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
    uSoftness: { value: config.softness },
    uIdleSpeed: { value: config.idleSpeed },
    uTerrainHeight: { value: config.terrainHeight },
  },
  vertexShader: landscapeVertexShader,
  fragmentShader: landscapeFragmentShader,
  side: THREE.DoubleSide,
});

// Fluid quad
fluidScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fluidMaterial));

// Subdivided 3D terrain plane
const terrainGeometry = new THREE.PlaneGeometry(14, 14, 200, 200);
const terrainMesh = new THREE.Mesh(terrainGeometry, landscapeMaterial);
terrainMesh.rotation.x = -Math.PI / 2;
scene.add(terrainMesh);

// ============== Optional GUI ==============
if (guiEnabled) {
  const { default: GUI } = await import('https://cdn.jsdelivr.net/npm/lil-gui@0.19/+esm');
  const gui = new GUI({ title: guiTitle });
  gui.domElement.style.zIndex = '9999';
  gui.add(config, 'terrainHeight', 0.2, 5.0).onChange(v => landscapeMaterial.uniforms.uTerrainHeight.value = v);
  gui.add(config, 'distortionAmount', 0, 2.0).onChange(v => landscapeMaterial.uniforms.uDistortionAmount.value = v);
  gui.add(config, 'idleSpeed', 0, 3.0).onChange(v => landscapeMaterial.uniforms.uIdleSpeed.value = v);
  gui.add(config, 'brushSize', 1, 100).onChange(v => fluidMaterial.uniforms.uBrushSize.value = v);
}

// ============== Resize ==============
function setRendererSize() {
  const { width, height } = getCanvasSize();
  renderer.setSize(width, height);

  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  fluidMaterial.uniforms.iResolution.value.set(width, height);
  fluidTarget1.setSize(width, height);
  fluidTarget2.setSize(width, height);
}
setRendererSize();

// ============== 3D Raycasted Mouse Interaction ==============
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let prevFluidX = 0, prevFluidY = 0, lastMoveTime = 0;

if (hoverEnabled) {
  componentEl.addEventListener('pointermove', (e) => {
    const r = componentEl.getBoundingClientRect();
    pointerNDC.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointerNDC.y = -((e.clientY - r.top) / r.height) * 2 + 1;

    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObject(terrainMesh);
    if (hits.length > 0 && hits[0].uv) {
      const { width, height } = getCanvasSize();
      const fx = hits[0].uv.x * width;
      const fy = hits[0].uv.y * height;
      fluidMaterial.uniforms.iMouse.value.set(fx, fy, prevFluidX, prevFluidY);
      prevFluidX = fx;
      prevFluidY = fy;
      lastMoveTime = performance.now();
    }
  });
}

// ============== Animation Loop ==============
let frameCount = 0;
function animate() {
  requestAnimationFrame(animate);
  const time = performance.now() * 0.001;

  fluidMaterial.uniforms.iTime.value = time;
  landscapeMaterial.uniforms.iTime.value = time;
  fluidMaterial.uniforms.iFrame.value = frameCount;

  if (performance.now() - lastMoveTime > 120) {
    fluidMaterial.uniforms.iMouse.value.set(0, 0, 0, 0);
  }

  // Pass 1: Update fluid simulation
  fluidMaterial.uniforms.iPreviousFrame.value = previousFluidTarget.texture;
  renderer.setRenderTarget(currentFluidTarget);
  renderer.render(fluidScene, fluidCamera);

  // Pass 2: Render 3D landscape using fluid texture
  landscapeMaterial.uniforms.iFluid.value = currentFluidTarget.texture;
  renderer.setRenderTarget(null);
  renderer.render(scene, camera);

  [currentFluidTarget, previousFluidTarget] = [previousFluidTarget, currentFluidTarget];
  frameCount++;
}

window.addEventListener('resize', setRendererSize);
animate();