import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.158.0/build/three.module.js';

// ============== Inline Shaders ==============

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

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

      float decay = pow(uFluidDecay, uFlowSpeed);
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

        me.xyw += (strengthFactor * uFlowSpeed) * falloff * vec3(m, 10.0);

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

const displayShader = `
  precision highp float;
  precision highp int;

  uniform float iTime;
  uniform vec2 iResolution;
  uniform sampler2D iFluid;
  uniform float uDistortionAmount;
  uniform vec3 uColor1;
  uniform vec3 uColor2;
  uniform vec3 uColor3;
  uniform vec3 uColor4;
  uniform float uColorIntensity;
  uniform float uSoftness;
  uniform float uIdleSpeed;

  varying vec2 vUv;

  void main() {
    vec2 fragCoord = vUv * iResolution;
    vec4 fluid = texture2D(iFluid, vUv);
    vec2 fluidVel = fluid.xy;

    float mr = min(iResolution.x, iResolution.y);
    vec2 uv = (fragCoord * 2.0 - iResolution.xy) / mr;

    uv += fluidVel * (0.5 * uDistortionAmount);
    float t = iTime * uIdleSpeed;
    float d = -t * 0.5;
    float a = 0.0;
    for (float i = 0.0; i < 8.0; ++i) {
      a += cos(i - d - a * uv.x);
      d += sin(uv.y * i + a);
    }
    d += t * 0.5;

    float mixer1 = mix(cos(uv.x * d) * 0.5 + 0.5, 0.5, clamp(uSoftness * 0.1, 0.0, 0.9));
    float mixer2 = mix(cos(uv.y * a) * 0.5 + 0.5, 0.5, clamp(uSoftness * 0.1, 0.0, 0.9));
    float mixer3 = mix(sin(d + a) * 0.5 + 0.5, 0.5, clamp(uSoftness * 0.1, 0.0, 0.9));

    vec3 col = mix(uColor1, uColor2, mixer1);
    col = mix(col, uColor3, mixer2);
    col = mix(col, uColor4, mixer3 * 0.4);

    gl_FragColor = vec4(col * uColorIntensity, 1.0);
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

// ============== Root & attributes ==============
  const componentEl = document.querySelector('[fc-fluid-gradient="component"]') || document.body;

  const guiEnabled = asBoolean(componentEl.getAttribute('fc-fluid-gradient-gui'), false);
  const guiPosAttr = componentEl.getAttribute('fc-fluid-gradient-gui-position') || 'top-right';
  const guiTitle   = componentEl.getAttribute('fc-fluid-gradient-gui-title') || 'Fluid Controls';

  const defaults = {
    brushSize:        15.0,
    brushStrength:    0.5,
    distortionAmount: 0.3,
    fluidDecay:       0.98,
    trailLength:      0.5,
    stopDecay:        0.85,
    color1:           '#000000',
    color2:           '#ba8e23',
    color3:           '#000000',
    color4:           '#94fa92',
    colorIntensity:   0.5,
    softness:         1.0,
    dprMax:           1.0,
    softResetFrames:  12,
    softResetStrength:0.25,
    flowSpeed:        0,
    idleSpeed: 				0.9,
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
  softResetFrames:  asNumber(attr('fc-fluid-gradient-soft-reset-frames'), defaults.softResetFrames),
  softResetStrength:asNumber(attr('fc-fluid-gradient-soft-reset-strength'),defaults.softResetStrength),
  flowSpeed:        asNumber(attr('fc-fluid-gradient-flow-speed'),        defaults.flowSpeed),
  idleSpeed: 				asNumber(attr('fc-fluid-gradient-idle-speed'),        defaults.idleSpeed),
};

const hoverEnabled = asBoolean(attr('fc-fluid-gradient-hover'), true);

const gradientCanvas = componentEl;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, config.dprMax));
gradientCanvas.appendChild(renderer.domElement);

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

function getCanvasSize() {
  const r = gradientCanvas.getBoundingClientRect();
  return { width: Math.max(1, r.width), height: Math.max(1, r.height) };
}

const rtOptions = {
  minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
  format: THREE.RGBAFormat, type: THREE.HalfFloatType,
  depthBuffer: false, stencilBuffer: false,
};
const fluidTarget1 = new THREE.WebGLRenderTarget(1, 1, rtOptions);
const fluidTarget2 = fluidTarget1.clone();
let currentFluidTarget = fluidTarget1;
let previousFluidTarget = fluidTarget2;

const fluidMaterial = new THREE.ShaderMaterial({
  uniforms: {
    iTime: { value: 0 }, iResolution: { value: new THREE.Vector2(1, 1) },
    iMouse: { value: new THREE.Vector4(0, 0, 0, 0) }, iFrame: { value: 0 },
    iPreviousFrame: { value: null }, uBrushSize: { value: config.brushSize },
    uBrushStrength: { value: config.brushStrength }, uFluidDecay: { value: config.fluidDecay },
    uTrailLength: { value: config.trailLength }, uStopDecay: { value: config.stopDecay },
    uSoftReset: { value: 0.0 }, uFlowSpeed: { value: config.flowSpeed },
  },
  vertexShader, fragmentShader: fluidShader,
});

const displayMaterial = new THREE.ShaderMaterial({
  uniforms: {
    iTime: { value: 0 }, iResolution: { value: new THREE.Vector2(1, 1) },
    iFluid: { value: null }, uDistortionAmount: { value: config.distortionAmount },
    uColor1: { value: new THREE.Vector3(...asColorLinear(config.color1)) },
    uColor2: { value: new THREE.Vector3(...asColorLinear(config.color2)) },
    uColor3: { value: new THREE.Vector3(...asColorLinear(config.color3)) },
    uColor4: { value: new THREE.Vector3(...asColorLinear(config.color4)) },
    uColorIntensity: { value: config.colorIntensity }, uSoftness: { value: config.softness },
    uIdleSpeed: { value: config.idleSpeed }, 
  },
  vertexShader, fragmentShader: displayShader,
});

// GUI and Animation Logic remains identical to original...
if (guiEnabled) {
  const { default: GUI } = await import('https://cdn.jsdelivr.net/npm/lil-gui@0.19/+esm');
  const gui = new GUI({ title: guiTitle });
  const el = gui.domElement;
  el.style.zIndex = '9999';
  const gBrush = gui.addFolder('Brush');
  gBrush.add(config, 'brushSize', 1, 200).onChange(v => fluidMaterial.uniforms.uBrushSize.value = v);
  // ... (Other GUI folders here)
}

function setRendererSize() {
  const { width, height } = getCanvasSize();
  renderer.setSize(width, height);
  fluidMaterial.uniforms.iResolution.value.set(width, height);
  displayMaterial.uniforms.iResolution.value.set(width, height);
  fluidTarget1.setSize(width, height);
  fluidTarget2.setSize(width, height);
}
setRendererSize();

const geometry = new THREE.PlaneGeometry(2, 2);
const fluidPlane = new THREE.Mesh(geometry, fluidMaterial);
const displayPlane = new THREE.Mesh(geometry, displayMaterial);

let mouseX = 0, mouseY = 0, lastMoveTime = 0;
if (hoverEnabled) {
  gradientCanvas.addEventListener('pointermove', (e) => {
    const r = gradientCanvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = r.height - (e.clientY - r.top);
    fluidMaterial.uniforms.iMouse.value.set(x, y, mouseX, mouseY);
    mouseX = x; mouseY = y;
    lastMoveTime = performance.now();
  });
}

let frameCount = 0;
function animate() {
  requestAnimationFrame(animate);
  const time = performance.now() * 0.001;
  fluidMaterial.uniforms.iTime.value = displayMaterial.uniforms.iTime.value = time;
  fluidMaterial.uniforms.iFrame.value = frameCount;

  if (performance.now() - lastMoveTime > 120) fluidMaterial.uniforms.iMouse.value.set(0, 0, 0, 0);

  fluidMaterial.uniforms.iPreviousFrame.value = previousFluidTarget.texture;
  renderer.setRenderTarget(currentFluidTarget);
  renderer.render(fluidPlane, camera);

  displayMaterial.uniforms.iFluid.value = currentFluidTarget.texture;
  renderer.setRenderTarget(null);
  renderer.render(displayPlane, camera);

  [currentFluidTarget, previousFluidTarget] = [previousFluidTarget, currentFluidTarget];
  frameCount++;
}

window.addEventListener('resize', setRendererSize);
animate();