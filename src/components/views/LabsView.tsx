import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Atom, BarChart3, Hash, Sigma } from 'lucide-react';

type LabTab = 'plotter' | 'primes' | 'physics' | 'probability';

// Safe client-side single-variable expression compiler (no eval/Function!)
function evalMathFn(expr: string, x: number): number {
  const cleaned = expr.trim().toLowerCase();
  if (!cleaned) return NaN;

  let pos = 0;
  const peek = () => cleaned[pos];
  const skipWs = () => {
    while (pos < cleaned.length && /\s/.test(cleaned[pos])) pos++;
  };

  const parseExpr = (): number => parseAddSub();

  const parseAddSub = (): number => {
    let left = parseMulDiv();
    skipWs();
    while (peek() === '+' || peek() === '-') {
      const op = cleaned[pos++];
      const right = parseMulDiv();
      left = op === '+' ? left + right : left - right;
      skipWs();
    }
    return left;
  };

  const parseMulDiv = (): number => {
    let left = parsePow();
    skipWs();
    while (peek() === '*' || peek() === '/') {
      const op = cleaned[pos++];
      const right = parsePow();
      left = op === '*' ? left * right : left / right;
      skipWs();
    }
    return left;
  };

  const parsePow = (): number => {
    const base = parseUnary();
    skipWs();
    if (peek() === '^') {
      pos++;
      return Math.pow(base, parsePow());
    }
    return base;
  };

  const parseUnary = (): number => {
    skipWs();
    if (peek() === '-') {
      pos++;
      return -parseUnary();
    }
    if (peek() === '+') {
      pos++;
      return parseUnary();
    }
    return parseAtom();
  };

  const parseAtom = (): number => {
    skipWs();
    if (peek() === '(') {
      pos++;
      const v = parseExpr();
      skipWs();
      if (peek() === ')') pos++;
      return v;
    }
    if (/[0-9.]/.test(peek() || '')) {
      let num = '';
      while (pos < cleaned.length && /[0-9.]/.test(cleaned[pos])) {
        num += cleaned[pos++];
      }
      return parseFloat(num);
    }
    if (/[a-z]/.test(peek() || '')) {
      let id = '';
      while (pos < cleaned.length && /[a-z0-9]/.test(cleaned[pos])) {
        id += cleaned[pos++];
      }
      skipWs();
      if (id === 'x') return x;
      if (id === 'pi') return Math.PI;
      if (id === 'e') return Math.E;
      if (peek() === '(') {
        pos++;
        const arg = parseExpr();
        skipWs();
        if (peek() === ')') pos++;
        switch (id) {
          case 'sin':
            return Math.sin(arg);
          case 'cos':
            return Math.cos(arg);
          case 'tan':
            return Math.tan(arg);
          case 'sqrt':
            return Math.sqrt(arg);
          case 'abs':
            return Math.abs(arg);
          case 'exp':
            return Math.exp(arg);
          case 'ln':
          case 'log':
            return Math.log(arg);
          default:
            return NaN;
        }
      }
    }
    return NaN;
  };

  try {
    const res = parseExpr();
    return Number.isFinite(res) ? res : NaN;
  } catch {
    return NaN;
  }
}

function isPrimeInt(n: number): boolean {
  if (n < 2) return false;
  if (n === 2 || n === 3) return true;
  if (n % 2 === 0 || n % 3 === 0) return false;
  for (let i = 5; i * i <= n; i += 6) {
    if (n % i === 0 || n % (i + 2) === 0) return false;
  }
  return true;
}

export const LabsView: React.FC = () => {
  const [tab, setTab] = useState<LabTab>('plotter');

  // Tab 1: Function Plotter state
  const [fnExpr, setFnExpr] = useState('sin(x) * exp(-0.08 * x^2) + 0.3 * cos(3 * x)');
  const [fnExpr2, setFnExpr2] = useState('0.5 * cos(x)');
  const [xRange, setXRange] = useState(10);
  const [showDerivative, setShowDerivative] = useState(true);
  const [probeX, setProbeX] = useState<number | null>(null);
  const plotCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Tab 2: Primes & 1729 state
  const [ulamSize, setUlamSize] = useState(81);
  const [taxicabTarget, setTaxicabTarget] = useState(1729);
  const ulamCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Tab 3: Physics Damped Oscillator + Double Slit state
  const [omega0, setOmega0] = useState(2.8);
  const [damping, setDamping] = useState(0.22);
  const [slitSep, setSlitSep] = useState(4.5);
  const physicsCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Tab 4: Probability Distribution state
  const [binomN, setBinomN] = useState(24);
  const [binomP, setBinomP] = useState(0.5);

  // Draw Function Plotter
  useEffect(() => {
    if (tab !== 'plotter') return;
    const canvas = plotCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 820;
    const h = 400;
    canvas.width = w;
    canvas.height = h;

    ctx.fillStyle = '#070b13';
    ctx.fillRect(0, 0, w, h);

    const xMin = -xRange;
    const xMax = xRange;
    const yMin = -3.5;
    const yMax = 3.5;

    const toPx = (x: number) => ((x - xMin) / (xMax - xMin)) * w;
    const toPy = (y: number) => h - ((y - yMin) / (yMax - yMin)) * h;

    // Grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    const step = xRange > 12 ? 2 : 1;
    for (let gx = Math.ceil(xMin); gx <= Math.floor(xMax); gx += step) {
      const px = toPx(gx);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
    }
    for (let gy = -3; gy <= 3; gy += 1) {
      const py = toPy(gy);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, toPy(0));
    ctx.lineTo(w, toPy(0));
    ctx.moveTo(toPx(0), 0);
    ctx.lineTo(toPx(0), h);
    ctx.stroke();

    const plotCurve = (expr: string, color: string, dashed = false) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      if (dashed) ctx.setLineDash([5, 5]);
      ctx.beginPath();
      let started = false;
      for (let px = 0; px <= w; px += 1.5) {
        const x = xMin + (px / w) * (xMax - xMin);
        const y = evalMathFn(expr, x);
        if (Number.isFinite(y) && Math.abs(y) < 30) {
          const py = toPy(y);
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();
      ctx.restore();
    };

    // Derivative f'(x)
    if (showDerivative) {
      ctx.save();
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      let started = false;
      const eps = 0.002;
      for (let px = 0; px <= w; px += 2) {
        const x = xMin + (px / w) * (xMax - xMin);
        const dy = (evalMathFn(fnExpr, x + eps) - evalMathFn(fnExpr, x - eps)) / (2 * eps);
        if (Number.isFinite(dy) && Math.abs(dy) < 30) {
          const py = toPy(dy);
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    if (fnExpr2.trim()) plotCurve(fnExpr2, '#38bdf8', true);
    plotCurve(fnExpr, '#2ea8ff', false);

    if (probeX !== null) {
      const px = toPx(probeX);
      const y = evalMathFn(fnExpr, probeX);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
      if (Number.isFinite(y)) {
        ctx.fillStyle = '#e6f7ff';
        ctx.beginPath();
        ctx.arc(px, toPy(y), 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, [tab, fnExpr, fnExpr2, xRange, showDerivative, probeX]);

  // Numerical Riemann Integral & Probe readouts
  const integralValue = useMemo(() => {
    const steps = 400;
    const a = -xRange / 2;
    const b = xRange / 2;
    const h = (b - a) / steps;
    let sum = 0;
    for (let i = 0; i < steps; i++) {
      const y = evalMathFn(fnExpr, a + (i + 0.5) * h);
      if (Number.isFinite(y)) sum += y * h;
    }
    return sum;
  }, [fnExpr, xRange]);

  // Draw Ulam Spiral
  const primeStats = useMemo(() => {
    const maxN = ulamSize * ulamSize;
    let count = 0;
    for (let n = 2; n <= maxN; n++) {
      if (isPrimeInt(n)) count++;
    }
    return {
      maxN,
      count,
      pntEstimate: maxN > 2 ? maxN / Math.log(maxN) : 0,
    };
  }, [ulamSize]);

  useEffect(() => {
    if (tab !== 'primes') return;
    const canvas = ulamCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dim = 380;
    canvas.width = dim;
    canvas.height = dim;
    ctx.fillStyle = '#070b13';
    ctx.fillRect(0, 0, dim, dim);

    const n = ulamSize;
    const cell = dim / n;
    let x = Math.floor(n / 2);
    let y = Math.floor(n / 2);
    let dx = 1;
    let dy = 0;
    let stepLen = 1;
    let stepsDone = 0;
    let turnCount = 0;

    for (let num = 1; num <= n * n; num++) {
      if (isPrimeInt(num)) {
        ctx.fillStyle = num === 1729 ? '#f59e0b' : '#38bdf8';
        ctx.fillRect(x * cell, y * cell, Math.max(1.4, cell - 0.5), Math.max(1.4, cell - 0.5));
      } else if (num === 1729) {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(x * cell, y * cell, Math.max(3, cell), Math.max(3, cell));
      }

      x += dx;
      y += dy;
      stepsDone++;
      if (stepsDone === stepLen) {
        stepsDone = 0;
        const tmp = dx;
        dx = -dy;
        dy = tmp;
        turnCount++;
        if (turnCount % 2 === 0) stepLen++;
      }
    }
  }, [tab, ulamSize]);

  // Taxicab sum-of-two-cubes decomposition
  const cubePairs = useMemo(() => {
    const pairs: Array<[number, number]> = [];
    const target = Math.max(2, Math.floor(taxicabTarget));
    const limit = Math.cbrt(target);
    for (let a = 1; a <= limit; a++) {
      const rem = target - a * a * a;
      const b = Math.round(Math.cbrt(rem));
      if (b >= a && a * a * a + b * b * b === target) {
        pairs.push([a, b]);
      }
    }
    return pairs;
  }, [taxicabTarget]);

  // Physics simulation canvas
  useEffect(() => {
    if (tab !== 'physics') return;
    const canvas = physicsCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 820;
    const h = 360;
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = '#070b13';
    ctx.fillRect(0, 0, w, h);

    // Left half: Damped Harmonic Oscillator x(t)
    const leftW = w * 0.56;
    ctx.strokeStyle = 'rgba(148,163,184,0.2)';
    ctx.beginPath();
    ctx.moveTo(20, h / 2);
    ctx.lineTo(leftW - 20, h / 2);
    ctx.stroke();

    ctx.strokeStyle = '#2ea8ff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let px = 0; px <= leftW - 40; px++) {
      const t = (px / (leftW - 40)) * 12;
      const xVal = Math.exp(-damping * t) * Math.cos(omega0 * t);
      const py = h / 2 - xVal * (h * 0.36);
      if (px === 0) ctx.moveTo(20 + px, py);
      else ctx.lineTo(20 + px, py);
    }
    ctx.stroke();

    // Envelope
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    for (let px = 0; px <= leftW - 40; px++) {
      const t = (px / (leftW - 40)) * 12;
      const env = Math.exp(-damping * t);
      const py = h / 2 - env * (h * 0.36);
      if (px === 0) ctx.moveTo(20 + px, py);
      else ctx.lineTo(20 + px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Right half: Double-slit Interference Intensity I(theta) = cos^2(pi*d*sin/lambda) * sinc^2
    const rightStart = leftW + 20;
    const rightW = w - rightStart - 20;
    ctx.strokeStyle = 'rgba(148,163,184,0.2)';
    ctx.beginPath();
    ctx.moveTo(rightStart, h - 36);
    ctx.lineTo(rightStart + rightW, h - 36);
    ctx.stroke();

    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let px = 0; px <= rightW; px++) {
      const theta = ((px / rightW) - 0.5) * 1.4;
      const beta = Math.PI * slitSep * Math.sin(theta);
      const alpha = beta * 0.22;
      const sinc = Math.abs(alpha) < 1e-4 ? 1 : Math.sin(alpha) / alpha;
      const intensity = Math.pow(Math.cos(beta), 2) * Math.pow(sinc, 2);
      const py = h - 36 - intensity * (h - 80);
      if (px === 0) ctx.moveTo(rightStart + px, py);
      else ctx.lineTo(rightStart + px, py);
    }
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px JetBrains Mono, monospace';
    ctx.fillText('Gedämpfter Oszillator x(t)', 20, 24);
    ctx.fillText('Doppelspalt-Intensität I(θ)', rightStart, 24);
  }, [tab, omega0, damping, slitSep]);

  // Tab 4: Binomial distribution & Shannon Entropy
  const binomBars = useMemo(() => {
    const logFact = (k: number) => {
      let s = 0;
      for (let i = 2; i <= k; i++) s += Math.log(i);
      return s;
    };
    const probs: number[] = [];
    let entropy = 0;
    for (let k = 0; k <= binomN; k++) {
      const logC = logFact(binomN) - logFact(k) - logFact(binomN - k);
      const p = Math.exp(
        logC + k * Math.log(Math.max(1e-9, binomP)) + (binomN - k) * Math.log(Math.max(1e-9, 1 - binomP))
      );
      probs.push(p);
      if (p > 1e-12) entropy -= p * Math.log2(p);
    }
    const maxP = Math.max(...probs, 0.01);
    return { probs, maxP, entropy, mean: binomN * binomP, variance: binomN * binomP * (1 - binomP) };
  }, [binomN, binomP]);

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] pb-4">
          <div>
            <h1 className="text-2xl font-display font-semibold text-slate-900 dark:text-white tracking-tight">
              Scrip Labs
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Interaktive mathematische und physikalische Experimente mit Echtzeit-Parametersteuerung.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0d1320]">
            {[
              { id: 'plotter' as LabTab, label: 'Funktionsplotter', icon: <Sigma className="w-3.5 h-3.5" /> },
              { id: 'primes' as LabTab, label: 'Primzahlen & 1729', icon: <Hash className="w-3.5 h-3.5" /> },
              { id: 'physics' as LabTab, label: 'Physik-Simulation', icon: <Atom className="w-3.5 h-3.5" /> },
              { id: 'probability' as LabTab, label: 'Wahrscheinlichkeit', icon: <BarChart3 className="w-3.5 h-3.5" /> },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'bg-white dark:bg-[#172136] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* TAB 1: FUNCTION PLOTTER */}
        {tab === 'plotter' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0c111c] p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1.5">
                  f(x) — Primärfunktion
                </label>
                <input
                  type="text"
                  value={fnExpr}
                  onChange={(e) => setFnExpr(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#2ea8ff]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1.5">
                  g(x) — Vergleichsfunktion
                </label>
                <input
                  type="text"
                  value={fnExpr2}
                  onChange={(e) => setFnExpr2(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#2ea8ff]"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-500 mb-1">
                  <span>Intervall [-{xRange}, +{xRange}]</span>
                  <span className="font-mono tabular-nums">{xRange}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={25}
                  step={1}
                  value={xRange}
                  onChange={(e) => setXRange(Number(e.target.value))}
                  className="w-full accent-[#2ea8ff]"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showDerivative}
                  onChange={(e) => setShowDerivative(e.target.checked)}
                  className="accent-[#2ea8ff]"
                />
                <span>Erste Ableitung f'(x) überlagern</span>
              </label>

              <div className="pt-3 border-t border-slate-200 dark:border-white/[0.06] space-y-1.5 text-xs font-mono tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-500">∫ f(x) dx auf [-{xRange / 2}, {xRange / 2}]:</span>
                  <span className="text-[#38bdf8]">{integralValue.toFixed(4)}</span>
                </div>
                {probeX !== null && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">f({probeX.toFixed(2)}):</span>
                    <span className="text-slate-900 dark:text-white">
                      {evalMathFn(fnExpr, probeX).toFixed(4)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-[#070b13] p-4 overflow-hidden">
              <canvas
                ref={plotCanvasRef}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const relX = (e.clientX - rect.left) / rect.width;
                  setProbeX(-xRange + relX * (2 * xRange));
                }}
                onMouseLeave={() => setProbeX(null)}
                className="w-full h-auto cursor-crosshair rounded-xl"
              />
            </div>
          </div>
        )}

        {/* TAB 2: PRIMES & 1729 */}
        {tab === 'primes' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0c111c] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                  Ulam-Primzahlspirale
                </h2>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  1 bis {primeStats.maxN.toLocaleString('de-DE')}
                </span>
              </div>
              <input
                type="range"
                min={25}
                max={151}
                step={2}
                value={ulamSize}
                onChange={(e) => setUlamSize(Number(e.target.value))}
                className="w-full accent-[#2ea8ff]"
              />
              <div className="flex justify-center">
                <canvas ref={ulamCanvasRef} className="rounded-xl border border-white/[0.08]" />
              </div>
              <div className="flex flex-wrap justify-between gap-2 text-xs font-mono text-slate-500 tabular-nums">
                <span>Primzahlen π(N): {primeStats.count.toLocaleString('de-DE')}</span>
                <span>N / ln(N): {Math.round(primeStats.pntEstimate).toLocaleString('de-DE')}</span>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0c111c] p-5 space-y-4">
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                Hardy-Ramanujan &amp; Kubik-Zerlegung
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Untersuche Darstellungen als Summe zweier positiver Kuben <span className="font-mono">n = a³ + b³</span>. Die Zahl 1729 ist die kleinste Taxicab-Zahl Ta(2).
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={2}
                  max={200000}
                  value={taxicabTarget}
                  onChange={(e) => setTaxicabTarget(Number(e.target.value))}
                  className="w-36 h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#2ea8ff]"
                />
                {[1729, 4104, 13832, 20683, 32832].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTaxicabTarget(preset)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-mono tabular-nums transition-colors ${
                      taxicabTarget === preset
                        ? 'bg-[#2ea8ff]/20 text-[#38bdf8]'
                        : 'bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-[#080c14] p-4 space-y-2 font-mono text-sm tabular-nums">
                {cubePairs.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Keine Zerlegung in zwei positive Kuben für {taxicabTarget}.
                  </p>
                ) : (
                  cubePairs.map(([a, b], idx) => (
                    <div key={idx} className="text-slate-800 dark:text-slate-200">
                      {taxicabTarget} = <span className="text-[#38bdf8]">{a}³</span> +{' '}
                      <span className="text-[#38bdf8]">{b}³</span> ({a * a * a} + {b * b * b})
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PHYSICS SIMULATION */}
        {tab === 'physics' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0c111c] p-5">
              <div>
                <div className="flex justify-between text-xs text-slate-500 mb-1">
                  <span>Kreisfrequenz ω₀</span>
                  <span className="font-mono tabular-nums">{omega0.toFixed(2)} rad/s</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={8}
                  step={0.1}
                  value={omega0}
                  onChange={(e) => setOmega0(Number(e.target.value))}
                  className="w-full accent-[#2ea8ff]"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-500 mb-1">
                  <span>Dämpfung γ</span>
                  <span className="font-mono tabular-nums">{damping.toFixed(2)} s⁻¹</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.2}
                  step={0.02}
                  value={damping}
                  onChange={(e) => setDamping(Number(e.target.value))}
                  className="w-full accent-[#2ea8ff]"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-500 mb-1">
                  <span>Spaltverhältnis d / λ</span>
                  <span className="font-mono tabular-nums">{slitSep.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={0.2}
                  value={slitSep}
                  onChange={(e) => setSlitSep(Number(e.target.value))}
                  className="w-full accent-[#2ea8ff]"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-[#070b13] p-4">
              <canvas ref={physicsCanvasRef} className="w-full h-auto rounded-xl" />
            </div>
          </div>
        )}

        {/* TAB 4: PROBABILITY & SHANNON ENTROPY */}
        {tab === 'probability' && (
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0c111c] p-5 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <div className="flex justify-between text-xs text-slate-500 mb-1">
                  <span>Versuchsanzahl n</span>
                  <span className="font-mono tabular-nums">{binomN}</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={48}
                  step={1}
                  value={binomN}
                  onChange={(e) => setBinomN(Number(e.target.value))}
                  className="w-full accent-[#2ea8ff]"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-500 mb-1">
                  <span>Erfolgswahrscheinlichkeit p</span>
                  <span className="font-mono tabular-nums">{binomP.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.95}
                  step={0.01}
                  value={binomP}
                  onChange={(e) => setBinomP(Number(e.target.value))}
                  className="w-full accent-[#2ea8ff]"
                />
              </div>
            </div>

            <div className="h-56 flex items-end gap-1 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-[#070b13] p-4">
              {binomBars.probs.map((p, k) => (
                <div
                  key={k}
                  className="flex-1 bg-[#2ea8ff]/80 hover:bg-[#7dd3fc] rounded-t transition-colors"
                  style={{ height: `${Math.max(2, (p / binomBars.maxP) * 100)}%` }}
                  title={`k = ${k}: P(X=${k}) = ${(p * 100).toFixed(2)}%`}
                />
              ))}
            </div>

            <div className="flex flex-wrap gap-6 text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
              <span>Erwartungswert μ = {binomBars.mean.toFixed(2)}</span>
              <span>Varianz σ² = {binomBars.variance.toFixed(2)}</span>
              <span>Shannon-Entropie H(X) = {binomBars.entropy.toFixed(3)} bit</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
