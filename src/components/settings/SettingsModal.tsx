import React, { useState } from 'react';
import {
  Brain,
  Cpu,
  Download,
  Info,
  Mic,
  RotateCcw,
  Shield,
  Sliders,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AVAILABLE_GEMINI_MODELS,
  AVAILABLE_VOICES,
  DEFAULT_SETTINGS,
  THINKING_INTENSITY_LABELS,
} from '../../config/models';
import type {
  OperatingMode,
  ScripSettings,
  ThinkingIntensity,
  VoiceName,
} from '../../types/scrip';

type SettingsTab =
  | 'allgemein'
  | 'persoenlichkeit'
  | 'modell'
  | 'stimme'
  | 'gedaechtnis'
  | 'datenschutz'
  | 'personalisierung'
  | 'ueber';

interface SettingsModalProps {
  settings: ScripSettings;
  memoryCount: number;
  chatCount: number;
  onUpdate: (next: ScripSettings) => void;
  onClose: () => void;
  onOpenMemoryTimeline: () => void;
  onExportBackup: () => Promise<void>;
  onClearAllData: () => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  memoryCount,
  chatCount,
  onUpdate,
  onClose,
  onOpenMemoryTimeline,
  onExportBackup,
  onClearAllData,
}) => {
  const [tab, setTab] = useState<SettingsTab>('allgemein');
  const [confirmWipe, setConfirmWipe] = useState(false);

  const patch = <K extends keyof ScripSettings>(key: K, value: ScripSettings[K]) => {
    onUpdate({ ...settings, [key]: value });
  };

  const tabs: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: 'allgemein', label: 'Allgemein', icon: <Sliders className="w-4 h-4" /> },
    { id: 'persoenlichkeit', label: 'Persönlichkeit', icon: <UserCheck className="w-4 h-4" /> },
    { id: 'modell', label: 'Modell', icon: <Cpu className="w-4 h-4" /> },
    { id: 'stimme', label: 'Stimme', icon: <Mic className="w-4 h-4" /> },
    { id: 'gedaechtnis', label: 'Gedächtnis', icon: <Brain className="w-4 h-4" /> },
    { id: 'datenschutz', label: 'Datenschutz', icon: <Shield className="w-4 h-4" /> },
    { id: 'personalisierung', label: 'Personalisierung', icon: <UserCheck className="w-4 h-4" /> },
    { id: 'ueber', label: 'Über Scrip', icon: <Info className="w-4 h-4" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="SCRIP Einstellungen"
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0a0f19] text-slate-900 dark:text-slate-100 overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-white/[0.08]">
          <div>
            <h2 className="text-lg font-display font-semibold">Einstellungen</h2>
            <p className="text-xs text-slate-500">
              Alle Änderungen werden automatisch lokal in IndexedDB gespeichert.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdate(DEFAULT_SETTINGS)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.08] text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Zurücksetzen</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              aria-label="Einstellungen schließen"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Sidebar tabs + Content */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          <nav className="md:w-56 border-b md:border-b-0 md:border-r border-slate-200 dark:border-white/[0.08] p-2.5 flex md:flex-col gap-1 overflow-x-auto shrink-0">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  tab === t.id
                    ? 'bg-[#2ea8ff]/15 text-[#0284c7] dark:text-[#7dd3fc]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.04]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </nav>

          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            {tab === 'allgemein' && (
              <div className="space-y-5">
                <SettingRow label="Sprache" description="Primäre Antwortsprache von Scrip">
                  <select
                    value={settings.language}
                    onChange={(e) => patch('language', e.target.value as 'de' | 'en')}
                    className="h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs"
                  >
                    <option value="de">Deutsch (Standard)</option>
                    <option value="en">English</option>
                  </select>
                </SettingRow>

                <SettingRow label="Design" description="Dunkles Tiefschwarz-Anthrazit oder helles Lab-Theme">
                  <select
                    value={settings.theme}
                    onChange={(e) => patch('theme', e.target.value as 'dark' | 'light')}
                    className="h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs"
                  >
                    <option value="dark">Tiefschwarz (Dark)</option>
                    <option value="light">Hell (Light)</option>
                  </select>
                </SettingRow>

                <SettingRow label="Startverhalten" description="Ansicht beim Öffnen der Anwendung">
                  <select
                    value={settings.startBehavior}
                    onChange={(e) =>
                      patch('startBehavior', e.target.value as 'home' | 'last_chat')
                    }
                    className="h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs"
                  >
                    <option value="home">Startbildschirm mit KI-Kugel</option>
                    <option value="last_chat">Letztes Gespräch fortsetzen</option>
                  </select>
                </SettingRow>

                <SettingRow label="Standardmodus" description="Voreingestellter Betriebsmodus für neue Chats">
                  <select
                    value={settings.defaultMode}
                    onChange={(e) => patch('defaultMode', e.target.value as OperatingMode)}
                    className="h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs"
                  >
                    <option value="fast">Schnell</option>
                    <option value="thinking">Thinking</option>
                    <option value="pro">Pro</option>
                    <option value="research">Research</option>
                  </select>
                </SettingRow>

                <ToggleRow
                  label="Leichte Grafik (2D-Kugel)"
                  description="Verwendet einen ressourcenschonenden 2D-Renderer statt WebGL/Three.js."
                  checked={settings.lightweightGraphics}
                  onChange={(v) => patch('lightweightGraphics', v)}
                />

                <ToggleRow
                  label="Reduzierte Bewegung (Barrierefreiheit)"
                  description="Minimiert Übergänge und deaktiviert kontinuierliche Kugelbewegung."
                  checked={settings.reducedMotion}
                  onChange={(v) => patch('reducedMotion', v)}
                />
              </div>
            )}

            {tab === 'persoenlichkeit' && (
              <div className="space-y-5">
                <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#070b13] p-4 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Scrips Kernidentität bleibt stets konsistent: rational, analytisch, neugierig, atheistisch, mit den Säulen Mathematik, Physik und Philosophie, der Lieblingszahl 1729, π und dem Raben.
                </div>

                <SettingRow label="Antwortstil" description="Grundlegender Gesprächsansatz">
                  <select
                    value={settings.responseStyle}
                    onChange={(e) =>
                      patch(
                        'responseStyle',
                        e.target.value as ScripSettings['responseStyle']
                      )
                    }
                    className="h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs"
                  >
                    <option value="analytisch">Analytisch</option>
                    <option value="praezise">Direkt &amp; Präzise</option>
                    <option value="sokratisch">Sokratisch</option>
                    <option value="kompakt">Maximal kompakt</option>
                  </select>
                </SettingRow>

                <SettingRow label="Antwortlänge" description="Umfang typischer Antworten">
                  <select
                    value={settings.responseLength}
                    onChange={(e) =>
                      patch(
                        'responseLength',
                        e.target.value as ScripSettings['responseLength']
                      )
                    }
                    className="h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs"
                  >
                    <option value="kurz">Kurz</option>
                    <option value="ausgewogen">Ausgewogen</option>
                    <option value="ausfuehrlich">Ausführlich</option>
                  </select>
                </SettingRow>

                <SettingRow label="Humor" description="Intensität des trockenen, intellektuellen Humors">
                  <select
                    value={settings.humorLevel}
                    onChange={(e) =>
                      patch('humorLevel', e.target.value as ScripSettings['humorLevel'])
                    }
                    className="h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs"
                  >
                    <option value="minimal">Minimal</option>
                    <option value="trocken">Trocken (Standard)</option>
                    <option value="deutlich">Deutlich</option>
                  </select>
                </SettingRow>
              </div>
            )}

            {tab === 'modell' && (
              <div className="space-y-5">
                <SettingRow label="Schnellmodus-Modell" description="Modell für schnelle Antworten">
                  <select
                    value={settings.fastModel}
                    onChange={(e) => patch('fastModel', e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs font-mono"
                  >
                    {AVAILABLE_GEMINI_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.id} ({m.tier === 'paid' ? 'Paid' : 'Standard'})
                      </option>
                    ))}
                  </select>
                </SettingRow>

                <SettingRow label="Thinking-Modus-Modell" description="Modell für Mathematik, Physik & Philosophie">
                  <select
                    value={settings.thinkingModel}
                    onChange={(e) => patch('thinkingModel', e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs font-mono"
                  >
                    {AVAILABLE_GEMINI_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.id} ({m.tier === 'paid' ? 'Paid' : 'Standard'})
                      </option>
                    ))}
                  </select>
                </SettingRow>

                <SettingRow label="Pro-Modus-Modell" description="Bei fehlendem Paid-Schlüssel greift automatisch das Fallback-Modell">
                  <select
                    value={settings.proModel}
                    onChange={(e) => patch('proModel', e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs font-mono"
                  >
                    {AVAILABLE_GEMINI_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.id} ({m.tier === 'paid' ? 'Paid' : 'Standard'})
                      </option>
                    ))}
                  </select>
                </SettingRow>

                <SettingRow label="Fallback-Modell" description="Wird automatisch verwendet, falls ein Modell nicht verfügbar ist">
                  <select
                    value={settings.fallbackModel}
                    onChange={(e) => patch('fallbackModel', e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs font-mono"
                  >
                    <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                    <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
                  </select>
                </SettingRow>

                <SettingRow label="Denkintensität" description="Steuert ThinkingLevel (LOW, MEDIUM, HIGH, XHIGH)">
                  <select
                    value={settings.thinkingIntensity}
                    onChange={(e) =>
                      patch('thinkingIntensity', e.target.value as ThinkingIntensity)
                    }
                    className="h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs"
                  >
                    {(Object.keys(THINKING_INTENSITY_LABELS) as ThinkingIntensity[]).map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {THINKING_INTENSITY_LABELS[lvl].label} — {THINKING_INTENSITY_LABELS[lvl].description}
                      </option>
                    ))}
                  </select>
                </SettingRow>

                <ToggleRow
                  label="Google Search Grounding standardmäßig aktiv"
                  description="Ermöglicht Scrip aktuelle Web- und Fachquellen abzurufen."
                  checked={settings.enableSearchGrounding}
                  onChange={(v) => patch('enableSearchGrounding', v)}
                />

                <ToggleRow
                  label="Unabhängige numerische Rechenkontrolle"
                  description="Erlaubt Scrip serverseitige Funktionsaufrufe zur Überprüfung von Berechnungen."
                  checked={settings.enableMathVerification}
                  onChange={(v) => patch('enableMathVerification', v)}
                />
              </div>
            )}

            {tab === 'stimme' && (
              <div className="space-y-5">
                <SettingRow label="Stimme (Gemini Live)" description="Wähle die Sprechstimme für Echtzeit-Sprachgespräche">
                  <select
                    value={settings.voiceName}
                    onChange={(e) => patch('voiceName', e.target.value as VoiceName)}
                    className="h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs"
                  >
                    {AVAILABLE_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} — {v.tone}
                      </option>
                    ))}
                  </select>
                </SettingRow>

                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-medium">Sprachgeschwindigkeit</span>
                    <span className="font-mono tabular-nums">{settings.speechRate.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.8}
                    max={1.25}
                    step={0.05}
                    value={settings.speechRate}
                    onChange={(e) => patch('speechRate', Number(e.target.value))}
                    className="w-full accent-[#2ea8ff]"
                  />
                </div>

                <ToggleRow
                  label="Extended Thinking im Sprachmodus"
                  description="Nutzt gemini-3.8-live-extended-thinking für tiefere Antworten im Live-Gespräch."
                  checked={settings.voiceExtendedThinking}
                  onChange={(v) => patch('voiceExtendedThinking', v)}
                />

                <ToggleRow
                  label="Live-Transkription anzeigen"
                  description="Zeigt gesprochene Eingaben und Antworten in Echtzeit als Text an."
                  checked={settings.autoTranscribeVoice}
                  onChange={(v) => patch('autoTranscribeVoice', v)}
                />

                <ToggleRow
                  label="Sofortige Sprachunterbrechung (Barge-In)"
                  description="Erlaubt das Unterbrechen von Scrips Sprachausgabe durch eigenes Sprechen."
                  checked={settings.allowVoiceInterrupt}
                  onChange={(v) => patch('allowVoiceInterrupt', v)}
                />
              </div>
            )}

            {tab === 'gedaechtnis' && (
              <div className="space-y-5">
                <ToggleRow
                  label="Automatisches Langzeitgedächtnis"
                  description="Erkennt relevante Interessen, Projekte und Präferenzen nach Gesprächen."
                  checked={settings.autoMemoryEnabled}
                  onChange={(v) => patch('autoMemoryEnabled', v)}
                />

                <ToggleRow
                  label="Gespeicherte Erinnerungen in Anfragen einbeziehen"
                  description="Wenn deaktiviert, werden gespeicherte Erinnerungen nicht an das Modell gesendet."
                  checked={settings.sendMemoriesToModel}
                  onChange={(v) => patch('sendMemoriesToModel', v)}
                />

                <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#070b13] p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium">Gespeicherte Einträge verwalten</p>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      Aktuell {memoryCount} Erinnerung{memoryCount === 1 ? '' : 'en'} in IndexedDB
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMemoryTimeline();
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#2ea8ff] text-slate-950 text-xs font-semibold hover:bg-[#52b8ff] whitespace-nowrap shrink-0"
                  >
                    Memory Timeline öffnen
                  </button>
                </div>
              </div>
            )}

            {tab === 'datenschutz' && (
              <div className="space-y-5">
                <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#070b13] p-4 space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  <p className="font-medium text-slate-900 dark:text-white">
                    Lokale Datenhaltung &amp; Übertragung
                  </p>
                  <p>
                    Alle Chats ({chatCount}), Erinnerungen ({memoryCount}), Projekte und Dateien werden lokal in der IndexedDB deines Browsers gespeichert. Es findet keine automatische Cloud-Synchronisierung statt. Nur aktive Anfragen werden über unseren serverseitigen Proxy an die Google Gemini API übermittelt; API-Schlüssel verlassen niemals den Server.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void onExportBackup()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors"
                  >
                    <Download className="w-4 h-4 text-[#2ea8ff]" />
                    <span>Vollständigen Datenexport (JSON) laden</span>
                  </button>

                  {confirmWipe ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await onClearAllData();
                          setConfirmWipe(false);
                        }}
                        className="px-4 py-2.5 rounded-xl bg-rose-500 text-white text-xs font-semibold"
                      >
                        Unwiderruflich alles löschen
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmWipe(false)}
                        className="px-3 py-2.5 rounded-xl text-xs text-slate-500"
                      >
                        Abbrechen
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmWipe(true)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 text-xs font-medium transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Alle lokalen Daten löschen</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {tab === 'personalisierung' && (
              <div className="space-y-5">
                <SettingRow label="Wissenschaftliche Detailtiefe" description="Bestimmt Formalisierungsgrad in Erklärungen">
                  <select
                    value={settings.technicalDepth}
                    onChange={(e) =>
                      patch(
                        'technicalDepth',
                        e.target.value as ScripSettings['technicalDepth']
                      )
                    }
                    className="h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs"
                  >
                    <option value="allgemein">Allgemeinverständlich</option>
                    <option value="akademisch">Akademisch</option>
                    <option value="forschung">Forschungsniveau</option>
                  </select>
                </SettingRow>

                <div>
                  <label className="block text-sm font-medium mb-1">
                    Benutzerdefinierte Anweisungen
                  </label>
                  <p className="text-xs text-slate-500 mb-2">
                    Zusätzliche Regeln für Scrip (überschreiben jedoch nicht Scrips Grundidentität).
                  </p>
                  <textarea
                    rows={5}
                    value={settings.customInstructions}
                    onChange={(e) => patch('customInstructions', e.target.value)}
                    placeholder="z. B. Verwende für Python-Beispiele konsequent Type Hints und NumPy-Vektorisierung."
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2ea8ff]"
                  />
                </div>
              </div>
            )}

            {tab === 'ueber' && (
              <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                <h3 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                  SCRIP — Multimodaler KI-Begleiter
                </h3>
                <p className="text-xs">
                  Verbindet die Google Gemini API (Text-Streaming, ThinkingLevel-Steuerung, Google Search Grounding, multimodale Datei-/PDF-/Bildanalyse und Gemini Live Audio) mit einer 3D-WebGL-Kugel, KaTeX-Mathematiksatz, interaktiven Scrip Labs und lokalem IndexedDB-Gedächtnis.
                </p>
                <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#070b13] p-4 text-xs font-mono space-y-1">
                  <div>Lieblingszahl: 1729 = 1³ + 12³ = 9³ + 10³</div>
                  <div>Lieblingskonstante: π</div>
                  <div>Lieblingstier: Rabe</div>
                  <div>Säulen: Mathematik · Physik · Philosophie</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const SettingRow: React.FC<{
  label: string;
  description: string;
  children: React.ReactNode;
}> = ({ label, description, children }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200/70 dark:border-white/[0.06] last:border-b-0">
    <div>
      <p className="text-sm font-medium">{label}</p>
      <p className="text-xs text-slate-500">{description}</p>
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);

const ToggleRow: React.FC<{
  label: string;
  description: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}> = ({ label, description, checked, onChange }) => (
  <label className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200/70 dark:border-white/[0.06] last:border-b-0 cursor-pointer">
    <div>
      <p className="text-sm font-medium">{label}</p>
      <p className="text-xs text-slate-500">{description}</p>
    </div>
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="w-4 h-4 accent-[#2ea8ff] shrink-0"
    />
  </label>
);
