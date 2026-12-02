import React from 'react';
import { AVAILABLE_GEMINI_MODELS } from '../../config/models';
import { ScripOrb } from '../orb/ScripOrb';
import type { ScripSettings } from '../../types/scrip';

interface AboutViewProps {
  settings: ScripSettings;
}

export const AboutView: React.FC<AboutViewProps> = ({ settings }) => {
  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row items-center gap-6 border-b border-slate-200 dark:border-white/[0.08] pb-6">
          <div className="shrink-0 rounded-full bg-[#05070c] p-2 border border-white/[0.08]">
            <ScripOrb
              state="IDLE"
              size={140}
              lightweight={settings.lightweightGraphics}
              reducedMotion={settings.reducedMotion}
            />
          </div>
          <div className="space-y-2 text-center sm:text-left">
            <h1 className="text-3xl font-display font-semibold tracking-tight text-slate-900 dark:text-white">
              SCRIP
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
              Ein eigenständiger, rationaler und multimodaler KI-Begleiter auf Basis der Google Gemini API. Entwickelt für analytische Gespräche über Mathematik, Physik, Philosophie und präzise wissenschaftliche Forschung.
            </p>
          </div>
        </div>

        {/* Identity Grid */}
        <section className="space-y-3">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Identität &amp; Grundhaltung
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              { k: 'Lieblingszahl', v: '1729 (1³ + 12³ = 9³ + 10³)' },
              { k: 'Lieblingstier', v: 'Rabe' },
              { k: 'Lieblingskonstante', v: 'π' },
              { k: 'Intellektuelle Säulen', v: 'Mathematik · Physik · Philosophie' },
              { k: 'Weltanschauung', v: 'Atheistisch · Rationalistisch · Naturalistisch' },
              { k: 'Kommunikation', v: 'Direkt · Präzise · Trockener Humor' },
            ].map((item) => (
              <div
                key={item.k}
                className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0c111c] p-4"
              >
                <p className="text-xs text-slate-500">{item.k}</p>
                <p className="text-sm font-medium text-slate-900 dark:text-white mt-1">
                  {item.v}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Epistemic Rigor */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0c111c] p-5 space-y-2.5">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Wissenschaftliche &amp; philosophische Methodik
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Scrip unterscheidet konsequent zwischen wissenschaftlich belegten Erkenntnissen, philosophischen Argumenten, logischen Möglichkeiten, begründeten Einschätzungen und nicht überprüfbaren metaphysischen Behauptungen. Numerische Experimente werden niemals als formaler mathematischer Beweis ausgegeben.
          </p>
        </section>

        {/* Models & Technologies */}
        <section className="space-y-3">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Verfügbare Gemini-Modelle &amp; Architektur
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {AVAILABLE_GEMINI_MODELS.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0c111c] p-4 space-y-1"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-[#0284c7] dark:text-[#38bdf8]">
                    {m.id}
                  </span>
                  <span className="text-slate-500">
                    {m.tier === 'paid' ? 'Paid API Key' : 'Standard'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">{m.description}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Technologien: React, TypeScript, Three.js / WebGL, KaTeX, IndexedDB, Node.js Express, @google/genai SDK, Gemini Live API (16 kHz / 24 kHz PCM), Google Search Grounding. Alle API-Schlüssel bleiben ausschließlich serverseitig.
          </p>
        </section>
      </div>
    </div>
  );
};
