import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { OrbState } from '../../types/scrip';

interface ScripOrbProps {
  state: OrbState;
  audioLevel?: number; // 0..1 real mic/TTS amplitude
  size?: number;
  lightweight?: boolean;
  reducedMotion?: boolean;
  className?: string;
  onClick?: () => void;
  ariaLabel?: string;
}

const STATE_LABELS: Record<OrbState, string> = {
  IDLE: 'Bereit',
  LISTENING: 'Hört zu',
  THINKING: 'Denkt nach',
  SPEAKING: 'Spricht',
  PROCESSING: 'Verarbeitet Daten',
};

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createSculptedRibbonGeometry(
  curveFn: (t: number) => THREE.Vector3,
  widthFn: (t: number) => number,
  twistFn: (t: number) => number,
  lengthSegments = 160,
  widthSegments = 18
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const normals: number[] = [];

  const pPrev = new THREE.Vector3();
  const pCurr = new THREE.Vector3();
  const pNext = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const radial = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const twistedDir = new THREE.Vector3();
  const vertexPos = new THREE.Vector3();

  for (let i = 0; i <= lengthSegments; i++) {
    const t = i / lengthSegments;
    const dt = 1 / lengthSegments;

    pCurr.copy(curveFn(t));
    pPrev.copy(curveFn(Math.max(0, t - dt)));
    pNext.copy(curveFn(Math.min(1, t + dt)));

    tangent.subVectors(pNext, pPrev).normalize();
    radial.copy(pCurr).normalize();
    binormal.crossVectors(tangent, radial).normalize();
    if (binormal.lengthSq() < 0.0001) {
      binormal.set(0, 1, 0);
    }
    normal.crossVectors(binormal, tangent).normalize();

    const width = widthFn(t);
    const twist = twistFn(t);
    const cosT = Math.cos(twist);
    const sinT = Math.sin(twist);

    for (let j = 0; j <= widthSegments; j++) {
      const v = j / widthSegments;
      const offset = (v - 0.5) * width;

      // Twist across binormal and radial normal for sculpted silk fold
      twistedDir
        .copy(binormal)
        .multiplyScalar(cosT)
        .addScaledVector(normal, sinT);

      // Subtle parabolic cup curvature across width
      const cup = -Math.pow(v - 0.5, 2) * 0.14;
      vertexPos
        .copy(pCurr)
        .addScaledVector(twistedDir, offset)
        .addScaledVector(radial, cup);

      // Keep strictly inside sphere boundary
      const len = vertexPos.length();
      if (len > 0.985) {
        vertexPos.multiplyScalar(0.985 / len);
      }

      positions.push(vertexPos.x, vertexPos.y, vertexPos.z);
      uvs.push(t, v);
      normals.push(radial.x, radial.y, radial.z);
    }
  }

  const stride = widthSegments + 1;
  for (let i = 0; i < lengthSegments; i++) {
    for (let j = 0; j < widthSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

const RIBBON_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveAmp;
  uniform float uWaveSpeed;
  uniform float uAudio;
  uniform float uSeed;

  varying vec2 vUv;
  varying vec3 vNormalDir;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec3 pos = position;

    float phase = uv.x * 7.5 - uTime * uWaveSpeed + uSeed * 6.2831;
    float harmonic = sin(phase) * 0.65 + cos(phase * 1.9 + uv.y * 3.1415) * 0.35;
    float edgeFade = sin(uv.x * 3.14159265);
    float disp = harmonic * (uWaveAmp + uAudio * 0.085) * edgeFade;

    pos += normalize(pos) * disp;
    // Slight breathing expansion during speech/listening
    pos *= 1.0 + uAudio * 0.032 * edgeFade;

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    vNormalDir = normalize(normalMatrix * normal);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const RIBBON_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uAudio;
  uniform float uThink;
  uniform float uProcess;
  uniform float uSeed;
  uniform vec3 uColorCore;
  uniform vec3 uColorMid;
  uniform vec3 uColorDeep;
  uniform vec3 uColorViolet;
  uniform float uOpacityScale;

  varying vec2 vUv;
  varying vec3 vNormalDir;
  varying vec3 vWorldPos;

  void main() {
    // Taper smoothly at ends and edges
    float endMask = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);

    // Asymmetric caustic ridge near one side of the ribbon (folded silk effect)
    float ridgeShift = 0.72 + 0.08 * sin(vUv.x * 6.0 - uTime * 1.1 + uSeed);
    float distToRidge = abs(vUv.y - ridgeShift);
    float causticCore = exp(-pow(distToRidge / 0.11, 2.0));
    float silkBody = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.78, vUv.y);

    // Secondary crisp highlight fold
    float foldLine = exp(-pow((vUv.y - 0.32) / 0.09, 2.0)) * 0.45;

    // Traveling light pulse along ribbon (stronger in THINKING / PROCESSING)
    float pulseWave = 0.5 + 0.5 * sin(vUv.x * 12.0 - uTime * (1.4 + uThink * 2.4 + uProcess * 2.0) + uSeed * 4.0);
    float scanBoost = mix(1.0, 0.65 + 0.85 * pulseWave, clamp(uThink * 0.7 + uProcess * 0.85, 0.0, 1.0));

    // View-dependent grazing sheen
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float grazing = pow(1.0 - abs(dot(viewDir, normalize(vNormalDir))), 1.5);

    vec3 col = mix(uColorDeep, uColorMid, smoothstep(0.08, 0.65, vUv.y));
    // Subtle violet fold undertone on shadow side
    float violetMask = smoothstep(0.55, 0.05, vUv.y) * (0.45 + 0.35 * sin(vUv.x * 5.0 + 1.2));
    col = mix(col, uColorViolet, violetMask * 0.58);
    // Electric-cyan to ice-white caustic crest
    col = mix(col, uColorCore, clamp(causticCore * 0.92 + grazing * 0.28, 0.0, 1.0));
    col += uColorMid * foldLine;

    float alpha = (silkBody * 0.38 + causticCore * 0.92 + foldLine * 0.4) * endMask;
    alpha *= uOpacityScale * (uIntensity + uAudio * 0.65) * scanBoost;

    gl_FragColor = vec4(col * (1.05 + uAudio * 0.45), clamp(alpha, 0.0, 1.0));
  }
`;

const SHELL_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SHELL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uRimBoost;
  uniform float uAudio;
  uniform float uListen;
  uniform float uThink;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    float ndotv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 4.2);
    float sharpEdge = pow(1.0 - ndotv, 9.5);

    // Directional light bias matching reference: brightest on right (+X) and bottom-left (-X, -Y)
    float rightBias = smoothstep(-0.35, 0.85, vLocalPos.x) * 0.95;
    float bottomLeftArc = smoothstep(0.15, -0.8, vLocalPos.x) * smoothstep(0.1, -0.85, vLocalPos.y);
    float topArc = smoothstep(-0.2, 0.95, vLocalPos.y) * 0.45;
    float rimPattern = clamp(0.28 + rightBias * 0.85 + bottomLeftArc * 0.8 + topArc, 0.22, 1.45);

    // Subtle organic shimmer along rim
    float angle = atan(vLocalPos.y, vLocalPos.x);
    float acousticRipple = 1.0 + sin(angle * 6.0 - uTime * 3.0) * (uListen * 0.15 + uAudio * 0.25);

    vec3 iceWhite = vec3(0.84, 0.96, 1.0);
    vec3 electricBlue = vec3(0.18, 0.65, 1.0);
    vec3 deepCobalt = vec3(0.08, 0.24, 0.66);
    vec3 violetHint = vec3(0.36, 0.20, 0.58);

    vec3 rimCol = mix(deepCobalt, electricBlue, smoothstep(0.1, 0.65, fresnel));
    rimCol = mix(rimCol, violetHint, smoothstep(0.3, -0.9, vLocalPos.y) * 0.28 * (1.0 - rightBias));
    rimCol = mix(rimCol, iceWhite, clamp(sharpEdge * 1.15, 0.0, 1.0));

    float alpha = (fresnel * 0.72 + sharpEdge * 0.85) * rimPattern * acousticRipple * (uRimBoost + uAudio * 0.45);
    // Subtle dark glass interior sheen
    float coreSheen = pow(ndotv, 2.0) * 0.03 * (0.5 + 0.5 * uThink);

    gl_FragColor = vec4(rimCol + electricBlue * coreSheen, clamp(alpha, 0.0, 1.0));
  }
`;

const VEIL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uAudio;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  void main() {
    float ndotv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
    vec3 p = vLocalPos * 2.2 + vec3(uTime * 0.09, -uTime * 0.06, uTime * 0.05);
    float n1 = noise(p);
    float n2 = noise(p * 2.1 + n1 * 1.4);
    float wisp = smoothstep(0.45, 0.85, n2);

    // Stronger gossamer mist in upper-left & lower-right curves
    float upperLeft = smoothstep(0.3, -0.9, vLocalPos.x) * smoothstep(-0.1, 0.85, vLocalPos.y);
    float veilMask = (0.35 + upperLeft * 0.85) * (1.0 - ndotv * 0.55);

    vec3 col = mix(vec3(0.06, 0.22, 0.58), vec3(0.24, 0.66, 0.98), n1);
    float alpha = wisp * veilMask * 0.22 * (uIntensity + uAudio * 0.45);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.42));
  }
`;

export const ScripOrb: React.FC<ScripOrbProps> = ({
  state,
  audioLevel = 0,
  size = 320,
  lightweight = false,
  reducedMotion = false,
  className = '',
  onClick,
  ariaLabel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvas2dRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<OrbState>(state);
  const audioRef = useRef<number>(audioLevel);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    audioRef.current = Math.max(0, Math.min(1, audioLevel));
  }, [audioLevel]);

  const use2DFallback = lightweight || reducedMotion || webglFailed;

  // Lightweight / Reduced-Motion 2D Canvas Renderer (preserves exact crescent silk motif)
  useEffect(() => {
    if (!use2DFallback) return;
    const canvas = canvas2dRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    let rafId = 0;
    let phase = 0;

    const draw = () => {
      const currState = stateRef.current;
      const amp = audioRef.current;
      const speed =
        reducedMotion
          ? 0
          : currState === 'THINKING'
            ? 0.032
            : currState === 'SPEAKING'
              ? 0.038
              : currState === 'LISTENING'
                ? 0.022
                : currState === 'PROCESSING'
                  ? 0.028
                  : 0.011;
      phase += speed;

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const r = size * 0.36 * (1 + amp * 0.035);

      // Atmospheric right-shifted halo
      const halo = ctx.createRadialGradient(cx + r * 0.25, cy, r * 0.2, cx + r * 0.15, cy, r * 1.55);
      halo.addColorStop(0, 'rgba(26, 108, 224, 0.22)');
      halo.addColorStop(0.6, 'rgba(14, 56, 140, 0.08)');
      halo.addColorStop(1, 'rgba(5, 7, 12, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, size, size);

      // Dark sphere core
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#02050c';
      ctx.fill();
      ctx.clip();

      // Primary right-hand silk crescent ribbon
      const pulse = Math.sin(phase) * (r * 0.04);
      const grad1 = ctx.createLinearGradient(cx - r * 0.3, cy - r, cx + r, cy + r * 0.7);
      grad1.addColorStop(0, 'rgba(35, 95, 220, 0.15)');
      grad1.addColorStop(0.45, 'rgba(46, 168, 255, 0.55)');
      grad1.addColorStop(0.8, 'rgba(220, 245, 255, 0.92)');
      grad1.addColorStop(1, 'rgba(88, 50, 142, 0.5)');

      ctx.beginPath();
      ctx.moveTo(cx + r * 0.05, cy - r * 0.96);
      ctx.bezierCurveTo(
        cx + r * 1.05,
        cy - r * 0.45 + pulse,
        cx + r * 0.95,
        cy + r * 0.65 - pulse,
        cx - r * 0.45,
        cy + r * 0.85
      );
      ctx.bezierCurveTo(
        cx + r * 0.25,
        cy + r * 0.55,
        cx + r * 0.72,
        cy - r * 0.1,
        cx + r * 0.05,
        cy - r * 0.96
      );
      ctx.fillStyle = grad1;
      ctx.fill();

      // Upper-left gossamer veil
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.85, cy + r * 0.1);
      ctx.bezierCurveTo(
        cx - r * 0.65,
        cy - r * 0.75,
        cx + r * 0.1,
        cy - r * 0.65 - pulse,
        cx + r * 0.25,
        cy - r * 0.15
      );
      ctx.strokeStyle = 'rgba(72, 165, 255, 0.32)';
      ctx.lineWidth = r * 0.06;
      ctx.stroke();

      ctx.restore();

      // Outer crisp Fresnel rim
      const rim = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      rim.addColorStop(0, 'rgba(56, 189, 248, 0.45)');
      rim.addColorStop(0.5, 'rgba(186, 230, 253, 0.92)');
      rim.addColorStop(1, 'rgba(59, 130, 246, 0.65)');
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = rim;
      ctx.lineWidth = 2.2 + amp * 1.5;
      ctx.stroke();

      if (!reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, [use2DFallback, size, reducedMotion]);

  // High-Craft Three.js WebGL Sculptural Orb Renderer
  useEffect(() => {
    if (use2DFallback) return;
    const mount = containerRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size);
    renderer.setClearColor(0x000000, 0);

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = `${size}px`;
    renderer.domElement.style.height = `${size}px`;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
    camera.position.set(0, 0, 4.35);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    // Master Orb Group
    const orbGroup = new THREE.Group();
    scene.add(orbGroup);

    // 1. Background Off-Center Cobalt Atmospheric Halo (matches reference right-glow)
    const haloGeo = new THREE.PlaneGeometry(4.6, 4.6);
    const haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uStrength: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uStrength;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - vec2(0.56, 0.50);
          float d = length(p);
          float glow = exp(-d * 4.4) * 0.42 * uStrength;
          vec3 col = mix(vec3(0.04, 0.18, 0.48), vec3(0.10, 0.42, 0.85), exp(-d * 6.5));
          gl_FragColor = vec4(col * glow, glow);
        }
      `,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.set(0, 0, -1.2);
    scene.add(haloMesh);

    // 2. Dark Obsidian Core Occluder
    const coreGeo = new THREE.SphereGeometry(0.975, 48, 48);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x010308,
      transparent: true,
      opacity: 0.94,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    orbGroup.add(coreMesh);

    // 3. Inner Gossamer Nebula Veil
    const veilGeo = new THREE.SphereGeometry(0.955, 64, 64);
    const veilUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uAudio: { value: 0 },
    };
    const veilMat = new THREE.ShaderMaterial({
      uniforms: veilUniforms,
      vertexShader: SHELL_VERTEX_SHADER,
      fragmentShader: VEIL_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
    const veilMesh = new THREE.Mesh(veilGeo, veilMat);
    orbGroup.add(veilMesh);

    // 4. Sculpted Silk Light Ribbons (Faithful to reference S-curve crescent & inner folds)
    const colorCore = new THREE.Color(0xe6f7ff);
    const colorMid = new THREE.Color(0x28a4ff);
    const colorDeep = new THREE.Color(0x133fa6);
    const colorViolet = new THREE.Color(0x5a328e);

    const ribbonConfigs = [
      // Ribbon 1: Primary Iconic Right-to-Bottom-Left Crescent Fold
      {
        curve: (t: number) => {
          const theta = -0.35 + t * Math.PI * 1.48;
          const phi = 1.42 - t * 2.48 + Math.sin(t * Math.PI) * 0.42;
          const r = 0.94 + Math.sin(t * Math.PI * 2.0) * 0.025;
          return new THREE.Vector3(
            r * Math.cos(phi) * Math.sin(theta + 1.15),
            r * Math.sin(phi),
            r * Math.cos(phi) * Math.cos(theta + 1.15)
          ).normalize().multiplyScalar(r);
        },
        width: (t: number) => 0.34 * Math.sin(t * Math.PI) + 0.08,
        twist: (t: number) => 0.35 + t * 2.15,
        seed: 0.15,
        opacity: 1.0,
      },
      // Ribbon 2: Sharp Inner Crescent Caustic Crest (Brightest right-lower arc)
      {
        curve: (t: number) => {
          const a = -0.55 + t * 2.65;
          const x = Math.sin(a) * 0.92 + Math.cos(t * 3.14) * 0.14;
          const y = Math.cos(a) * 0.9 - t * 0.18;
          const z = Math.sin(t * Math.PI) * 0.38 + 0.12;
          return new THREE.Vector3(x, y, z).normalize().multiplyScalar(0.955);
        },
        width: (t: number) => 0.24 * Math.sin(t * Math.PI) + 0.06,
        twist: (t: number) => -0.25 + t * 1.8,
        seed: 0.42,
        opacity: 0.95,
      },
      // Ribbon 3: Lower-Right to Bottom-Center Folded Silk Wave
      {
        curve: (t: number) => {
          const x = 0.85 * Math.cos(t * 2.5 - 0.5) - 0.15 * t;
          const y = -0.25 - 0.68 * Math.sin(t * 2.2) + 0.15 * Math.cos(t * 4.0);
          const z = 0.45 * Math.sin(t * Math.PI) + 0.15;
          return new THREE.Vector3(x, y, z).normalize().multiplyScalar(0.92);
        },
        width: (t: number) => 0.32 * Math.sin(t * Math.PI) + 0.05,
        twist: (t: number) => 0.8 - t * 2.4,
        seed: 0.71,
        opacity: 0.82,
      },
      // Ribbon 4: Upper-Left Gossamer Veil Sweep
      {
        curve: (t: number) => {
          const x = -0.88 + t * 1.25;
          const y = 0.25 + Math.sin(t * Math.PI * 1.15) * 0.52 - t * 0.12;
          const z = 0.35 + Math.cos(t * Math.PI) * 0.28;
          return new THREE.Vector3(x, y, z).normalize().multiplyScalar(0.905);
        },
        width: (t: number) => 0.26 * Math.sin(t * Math.PI) + 0.04,
        twist: (t: number) => 0.4 + t * 1.4,
        seed: 0.93,
        opacity: 0.55,
      },
      // Ribbon 5: Deep Interior Counter-Arc
      {
        curve: (t: number) => {
          const x = -0.55 + t * 1.15;
          const y = 0.68 - t * 1.25 + Math.sin(t * Math.PI * 2.0) * 0.18;
          const z = -0.25 + Math.sin(t * Math.PI) * 0.65;
          return new THREE.Vector3(x, y, z).normalize().multiplyScalar(0.88);
        },
        width: (t: number) => 0.22 * Math.sin(t * Math.PI) + 0.04,
        twist: (t: number) => -0.6 + t * 2.1,
        seed: 1.37,
        opacity: 0.48,
      },
    ];

    const ribbonMaterials: THREE.ShaderMaterial[] = [];
    const ribbonMeshes: THREE.Mesh[] = [];
    const ribbonGeos: THREE.BufferGeometry[] = [];

    const ribbonGroup = new THREE.Group();
    orbGroup.add(ribbonGroup);

    for (const cfg of ribbonConfigs) {
      const geo = createSculptedRibbonGeometry(cfg.curve, cfg.width, cfg.twist, 140, 16);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uWaveAmp: { value: 0.018 },
          uWaveSpeed: { value: 0.7 },
          uIntensity: { value: 1.0 },
          uAudio: { value: 0 },
          uThink: { value: 0 },
          uProcess: { value: 0 },
          uSeed: { value: cfg.seed },
          uColorCore: { value: colorCore },
          uColorMid: { value: colorMid },
          uColorDeep: { value: colorDeep },
          uColorViolet: { value: colorViolet },
          uOpacityScale: { value: cfg.opacity },
        },
        vertexShader: RIBBON_VERTEX_SHADER,
        fragmentShader: RIBBON_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });

      const mesh = new THREE.Mesh(geo, mat);
      ribbonGroup.add(mesh);
      ribbonGeos.push(geo);
      ribbonMaterials.push(mat);
      ribbonMeshes.push(mesh);
    }

    // 5. Outer Fresnel Glass Shell (crisp glowing electric-blue boundary)
    const shellGeo = new THREE.SphereGeometry(1.0, 96, 96);
    const shellUniforms = {
      uTime: { value: 0 },
      uRimBoost: { value: 1.0 },
      uAudio: { value: 0 },
      uListen: { value: 0 },
      uThink: { value: 0 },
    };
    const shellMat = new THREE.ShaderMaterial({
      uniforms: shellUniforms,
      vertexShader: SHELL_VERTEX_SHADER,
      fragmentShader: SHELL_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
    const shellMesh = new THREE.Mesh(shellGeo, shellMat);
    orbGroup.add(shellMesh);

    // Pre-allocated animation state (zero GC in loop)
    let animTime = 0;
    let lastNow = performance.now();
    let smoothAudio = 0;
    let smoothListen = 0;
    let smoothThink = 0;
    let smoothSpeak = 0;
    let smoothProcess = 0;
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      const s = stateRef.current;
      const targetAudio = audioRef.current;

      // Frame-rate independent exponential damping across all 5 states
      smoothAudio = THREE.MathUtils.damp(smoothAudio, targetAudio, 12, dt);
      smoothListen = THREE.MathUtils.damp(smoothListen, s === 'LISTENING' ? 1 : 0, 5, dt);
      smoothThink = THREE.MathUtils.damp(smoothThink, s === 'THINKING' ? 1 : 0, 4, dt);
      smoothSpeak = THREE.MathUtils.damp(smoothSpeak, s === 'SPEAKING' ? 1 : 0, 7, dt);
      smoothProcess = THREE.MathUtils.damp(smoothProcess, s === 'PROCESSING' ? 1 : 0, 5, dt);

      const speedMult =
        1.0 +
        smoothListen * 0.45 +
        smoothThink * 1.15 +
        smoothSpeak * (0.9 + smoothAudio * 1.4) +
        smoothProcess * 0.95;

      animTime += dt * speedMult;

      // Subtle organic levitation & sculptural orientation
      orbGroup.position.y = Math.sin(animTime * 0.85) * 0.032;
      orbGroup.rotation.y =
        Math.sin(animTime * 0.24) * 0.18 +
        smoothThink * animTime * 0.28 +
        smoothProcess * animTime * 0.22;
      orbGroup.rotation.x = Math.cos(animTime * 0.19) * 0.09;
      orbGroup.rotation.z = Math.sin(animTime * 0.15) * 0.06;

      // Gentle scale breathing on speech/listening
      const breathScale = 1.0 + Math.sin(animTime * 1.2) * 0.012 + smoothAudio * 0.035;
      orbGroup.scale.setScalar(breathScale);

      // Update ribbon shaders
      const intensity =
        0.92 +
        smoothListen * 0.28 +
        smoothThink * 0.22 +
        smoothSpeak * 0.3 +
        smoothProcess * 0.24;

      const waveAmp = 0.016 + smoothThink * 0.012 + smoothSpeak * 0.018 + smoothProcess * 0.01;
      const waveSpeed = 0.65 + smoothThink * 0.85 + smoothSpeak * 1.1 + smoothProcess * 0.75;

      for (let i = 0; i < ribbonMaterials.length; i++) {
        const u = ribbonMaterials[i].uniforms;
        u.uTime.value = animTime;
        u.uWaveAmp.value = waveAmp;
        u.uWaveSpeed.value = waveSpeed;
        u.uIntensity.value = intensity;
        u.uAudio.value = smoothAudio;
        u.uThink.value = smoothThink;
        u.uProcess.value = smoothProcess;
      }

      // Subtle counter-rotation of inner ribbon layers during THINKING
      for (let i = 0; i < ribbonMeshes.length; i++) {
        const sign = i % 2 === 0 ? 1 : -1;
        ribbonMeshes[i].rotation.z = sign * (Math.sin(animTime * 0.22 + i) * 0.07 + smoothThink * animTime * 0.08);
      }

      shellUniforms.uTime.value = animTime;
      shellUniforms.uRimBoost.value = 0.95 + smoothListen * 0.35 + smoothThink * 0.18 + smoothSpeak * 0.25;
      shellUniforms.uAudio.value = smoothAudio;
      shellUniforms.uListen.value = smoothListen;
      shellUniforms.uThink.value = smoothThink;

      veilUniforms.uTime.value = animTime;
      veilUniforms.uIntensity.value = intensity;
      veilUniforms.uAudio.value = smoothAudio;

      haloMat.uniforms.uStrength.value = 1.0 + smoothListen * 0.3 + smoothSpeak * 0.35 + smoothAudio * 0.4;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      haloGeo.dispose();
      haloMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      veilGeo.dispose();
      veilMat.dispose();
      shellGeo.dispose();
      shellMat.dispose();
      for (const g of ribbonGeos) g.dispose();
      for (const m of ribbonMaterials) m.dispose();
      renderer.dispose();
      if (mount) mount.innerHTML = '';
    };
  }, [use2DFallback, size]);

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
      style={{ width: size, height: size }}
      onClick={onClick}
      role={onClick ? 'button' : 'img'}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      aria-label={ariaLabel || `SCRIP KI-Kugel — Status: ${STATE_LABELS[state]}`}
    >
      {use2DFallback ? (
        <canvas
          ref={canvas2dRef}
          style={{ width: size, height: size }}
          className="block"
        />
      ) : (
        <div
          ref={containerRef}
          style={{ width: size, height: size }}
          className="block"
        />
      )}
    </div>
  );
};
