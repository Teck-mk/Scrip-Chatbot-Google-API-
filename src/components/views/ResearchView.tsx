import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  Download,
  ExternalLink,
  Microscope,
  Paperclip,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { parseFileOnServer, streamResearchReport } from '../../services/api';
import { MarkdownRenderer } from '../chat/MarkdownRenderer';
import type {
  AttachmentItem,
  MemoryItem,
  OrbState,
  ProjectItem,
  ResearchReport,
  ScienceDomain,
  ScripSettings,
} from '../../types/scrip';

interface ResearchViewProps {
  settings: ScripSettings;
  activeProject: ProjectItem | null;
  memories: MemoryItem[];
  reports: ResearchReport[];
  onSaveReport: (report: ResearchReport) => Promise<void>;
  onDeleteReport: (id: string) => Promise<void>;
  onOrbStateChange: (state: OrbState) => void;
}

export const ResearchView: React.FC<ResearchViewProps> = ({
  settings,
  activeProject,
  memories,
  reports,
  onSaveReport,
  onDeleteReport,
  onOrbStateChange,
}) => {
  const [question, setQuestion] = useState('');
  const [domain, setDomain] = useState<ScienceDomain>('interdisziplinaer');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [activeReport, setActiveReport] = useState<ResearchReport | null>(reports[0] || null);
  const [errorMsg, setErrorMsg] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleAttach = async (files: FileList) => {
    setErrorMsg('');
    onOrbStateChange('PROCESSING');
    try {
      const parsed: AttachmentItem[] = [];
      for (const f of Array.from(files)) {
        parsed.push(await parseFileOnServer(f));
      }
      setAttachments((prev) => [...prev, ...parsed]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Dateifehler');
    } finally {
      onOrbStateChange('IDLE');
    }
  };

  const handleStartResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || isRunning) return;

    setErrorMsg('');
    setIsRunning(true);
    setStatusLabel('Zerlegt Forschungsfrage');
    onOrbStateChange('THINKING');

    const controller = new AbortController();
    abortRef.current = controller;

    const reportId = crypto.randomUUID();
    let draft: ResearchReport = {
      id: reportId,
      question: question.trim(),
      scienceDomain: domain,
      content: '',
      sources: [],
      toolLogs: [],
      createdAt: Date.now(),
    };
    setActiveReport(draft);

    try {
      await streamResearchReport(
        {
          question: question.trim(),
          scienceDomain: domain,
          requestedModel: settings.proModel || settings.thinkingModel,
          fallbackModel: settings.fallbackModel,
          settings,
          project: activeProject,
          memories,
          attachments,
        },
        {
          onStatus: (label) => setStatusLabel(label),
          onChunk: (text) => {
            draft = { ...draft, content: draft.content + text };
            setActiveReport(draft);
          },
          onTool: (tool) => {
            draft = { ...draft, toolLogs: [...draft.toolLogs, tool] };
            setActiveReport(draft);
          },
          onSources: (sources) => {
            draft = { ...draft, sources };
            setActiveReport(draft);
          },
          onUsage: (usage) => {
            draft = { ...draft, usage };
            setActiveReport(draft);
          },
          onError: (msg) => {
            setErrorMsg(msg);
          },
          onDone: () => {
            if (draft.content.trim()) {
              void onSaveReport(draft);
            }
          },
        },
        controller.signal
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setErrorMsg(err instanceof Error ? err.message : 'Fehler bei der Untersuchung.');
      }
    } finally {
      setIsRunning(false);
      setStatusLabel('');
      onOrbStateChange('IDLE');
      abortRef.current = null;
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setIsRunning(false);
    setStatusLabel('');
    onOrbStateChange('IDLE');
  };

  const exportMarkdown = (rep: ResearchReport) => {
    const sourcesMd =
      rep.sources.length > 0
        ? `\n\n### Verifizierte Quellen\n${rep.sources.map((s) => `- [${s.title}](${s.uri})`).join('\n')}`
        : '';
    const md = `# Scrip Research Bericht\n\n**Fragestellung:** ${rep.question}\n**Bereich:** ${rep.scienceDomain}\n**Datum:** ${new Date(rep.createdAt).toLocaleString('de-DE')}\n\n---\n\n${rep.content}${sourcesMd}`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scrip-research-${rep.id.slice(0, 8)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] pb-4">
          <div>
            <h1 className="text-2xl font-display font-semibold text-slate-900 dark:text-white tracking-tight">
              Scrip Research
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Mehrstufige wissenschaftliche Untersuchung mit Google-Search-Quellenprüfung, numerischer Kontrolle und strukturiertem Bericht.
            </p>
          </div>
        </div>

        {/* Research Prompt Builder */}
        <form
          onSubmit={handleStartResearch}
          className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0c111c] p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label htmlFor="research-question" className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Forschungsfrage
            </label>
            <select
              value={domain}
              onChange={(e) => setDomain(e.target.value as ScienceDomain)}
              className="h-8 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#111827] px-2.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#2ea8ff]"
            >
              <option value="interdisziplinaer">Interdisziplinär (Mathematik · Physik · Philosophie)</option>
              <option value="mathematik">Mathematik</option>
              <option value="physik">Physik & Kosmologie</option>
              <option value="philosophie">Philosophie & Erkenntnistheorie</option>
            </select>
          </div>

          <textarea
            id="research-question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            rows={3}
            placeholder="z. B.: Lässt sich die Existenz einer ersten Ursache aus der Thermodynamik oder der Allgemeinen Relativitätstheorie zwingend ableiten?"
            className="w-full rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#080c14] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#2ea8ff]"
          />

          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-[#111827] px-2.5 py-1 text-xs"
                >
                  <span className="truncate max-w-[160px]">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((p) => p.filter((x) => x.id !== att.id))}
                    className="text-slate-400 hover:text-white"
                    aria-label="Anhang entfernen"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) void handleAttach(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.08] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0"
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span>Dokumente beifügen</span>
              </button>
              {isRunning && statusLabel && (
                <span className="text-xs text-[#0284c7] dark:text-[#38bdf8]">{statusLabel}…</span>
              )}
            </div>

            {isRunning ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500 text-white text-xs font-semibold hover:bg-rose-600 transition-colors whitespace-nowrap shrink-0"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Untersuchung stoppen</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!question.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2ea8ff] text-slate-950 text-xs font-semibold hover:bg-[#52b8ff] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
              >
                <Microscope className="w-4 h-4" />
                <span>Untersuchung starten</span>
              </button>
            )}
          </div>
        </form>

        {/* Split layout: Saved Reports List + Active Report Reader */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-4 space-y-2.5">
            <h2 className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Forschungsberichte ({reports.length})
            </h2>
            {reports.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-[#0a0f18] p-4 text-xs text-slate-500">
                Noch keine Berichte gespeichert. Starte oben eine Untersuchung.
              </div>
            ) : (
              <div className="space-y-2">
                {reports.map((rep) => {
                  const selected = activeReport?.id === rep.id;
                  return (
                    <div
                      key={rep.id}
                      onClick={() => setActiveReport(rep)}
                      className={`group cursor-pointer rounded-xl border p-3.5 transition-colors ${
                        selected
                          ? 'border-[#2ea8ff]/50 bg-[#2ea8ff]/[0.06]'
                          : 'border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#0c111c] hover:border-slate-300 dark:hover:border-white/15'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 line-clamp-2">
                          {rep.question}
                        </p>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void onDeleteReport(rep.id);
                            if (activeReport?.id === rep.id) setActiveReport(null);
                          }}
                          className="p-1 text-slate-400 hover:text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity"
                          aria-label="Bericht löschen"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                        <span>{rep.scienceDomain}</span>
                        <span aria-hidden="true">·</span>
                        <span>{new Date(rep.createdAt).toLocaleDateString('de-DE')}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </aside>

          <section className="lg:col-span-8">
            {activeReport ? (
              <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0c111c] p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-white/[0.06] pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <BookOpen className="w-3.5 h-3.5 text-[#2ea8ff]" />
                      <span>{activeReport.scienceDomain}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {new Date(activeReport.createdAt).toLocaleString('de-DE')}
                      </span>
                      {activeReport.usage?.model && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{activeReport.usage.model}</span>
                        </>
                      )}
                    </div>
                    <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-white">
                      {activeReport.question}
                    </h2>
                  </div>

                  {activeReport.content && (
                    <button
                      type="button"
                      onClick={() => exportMarkdown(activeReport)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.08] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Als Markdown</span>
                    </button>
                  )}
                </div>

                {activeReport.toolLogs.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-[#090d16] p-3 text-xs font-mono space-y-1">
                    <div className="flex items-center gap-1.5 text-slate-500 mb-1">
                      <Calculator className="w-3.5 h-3.5 text-[#2ea8ff]" />
                      <span>Numerische Prüfungen</span>
                    </div>
                    {activeReport.toolLogs.map((t, i) => (
                      <div key={i} className="text-slate-700 dark:text-slate-300">
                        {t.input} = <span className="text-[#38bdf8]">{t.output}</span>
                      </div>
                    ))}
                  </div>
                )}

                {activeReport.content ? (
                  <MarkdownRenderer content={activeReport.content} />
                ) : (
                  <p className="text-sm text-slate-500">
                    {statusLabel || 'Erstellt strukturierten Forschungsbericht'}…
                  </p>
                )}

                {activeReport.sources.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 dark:border-white/[0.06]">
                    <h3 className="text-xs font-medium text-slate-500 mb-2">
                      Gefundene Quellen
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activeReport.sources.map((src, i) => (
                        <a
                          key={i}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-white/[0.07] px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:border-[#2ea8ff]/40 transition-colors"
                        >
                          <span className="truncate">{src.title}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#0c111c] p-8 text-center text-sm text-slate-500">
                Wähle links einen gespeicherten Forschungsbericht aus oder starte oben eine neue wissenschaftliche Untersuchung.
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
