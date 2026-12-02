import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  Atom,
  BookOpen,
  Compass,
  FileText,
  Globe,
  Mic,
  Paperclip,
  Sigma,
  Square,
  X,
} from 'lucide-react';
import { SUPPORTED_FILE_EXTENSIONS } from '../../config/models';
import type {
  AttachmentItem,
  OperatingMode,
  ScienceDomain,
  ThinkingIntensity,
} from '../../types/scrip';

interface InputComposerProps {
  value: string;
  onChange: (val: string) => void;
  onSend: () => void;
  onStop: () => void;
  isStreaming: boolean;
  isProcessingFiles: boolean;
  attachments: AttachmentItem[];
  onFilesSelected: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  mode: OperatingMode;
  onModeChange: (m: OperatingMode) => void;
  thinkingIntensity: ThinkingIntensity;
  onThinkingIntensityChange: (t: ThinkingIntensity) => void;
  scienceDomain: ScienceDomain;
  onScienceDomainChange: (d: ScienceDomain) => void;
  useSearch: boolean;
  onToggleSearch: () => void;
  onStartVoiceMode: () => void;
  compact?: boolean;
}

export const InputComposer: React.FC<InputComposerProps> = ({
  value,
  onChange,
  onSend,
  onStop,
  isStreaming,
  isProcessingFiles,
  attachments,
  onFilesSelected,
  onRemoveAttachment,
  mode,
  onModeChange,
  thinkingIntensity,
  onThinkingIntensityChange,
  scienceDomain,
  onScienceDomainChange,
  useSearch,
  onToggleSearch,
  onStartVoiceMode,
  compact = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const acceptString = SUPPORTED_FILE_EXTENSIONS.map((ext) => `.${ext}`).join(',');

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isStreaming && (value.trim() || attachments.length > 0)) {
        onSend();
      }
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  const domainOptions: { id: ScienceDomain; label: string; icon: React.ReactNode }[] = [
    { id: 'allgemein', label: 'Allgemein', icon: <Compass className="w-3.5 h-3.5" /> },
    { id: 'mathematik', label: 'Mathematik', icon: <Sigma className="w-3.5 h-3.5" /> },
    { id: 'physik', label: 'Physik', icon: <Atom className="w-3.5 h-3.5" /> },
    { id: 'philosophie', label: 'Philosophie', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'interdisziplinaer', label: 'Synthese', icon: <Compass className="w-3.5 h-3.5" /> },
  ];

  const canSend = !isStreaming && !isProcessingFiles && (value.trim().length > 0 || attachments.length > 0);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`w-full rounded-2xl border transition-colors ${
        dragging
          ? 'border-[#2ea8ff] bg-[#2ea8ff]/[0.06]'
          : 'border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0c111c]'
      }`}
    >
      {/* Top Control Strip: Operating Mode + Thinking Intensity + Science Domain */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 pt-2.5 pb-2 border-b border-slate-200/70 dark:border-white/[0.06]">
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.04]">
          {(['fast', 'thinking', 'pro', 'research'] as OperatingMode[]).map((m) => {
            const labels: Record<OperatingMode, string> = {
              fast: 'Schnell',
              thinking: 'Thinking',
              pro: 'Pro',
              research: 'Research',
            };
            const active = mode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => onModeChange(m)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-[#172136] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {labels[m]}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Thinking Depth Selector */}
          <label className="sr-only" htmlFor="thinking-depth-select">
            Denktiefe
          </label>
          <select
            id="thinking-depth-select"
            value={thinkingIntensity}
            onChange={(e) => onThinkingIntensityChange(e.target.value as ThinkingIntensity)}
            className="h-7 rounded-md border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#111827] px-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-[#2ea8ff]"
            title="Denkintensität wählen"
          >
            <option value="schnell">Denktiefe: Schnell</option>
            <option value="normal">Denktiefe: Normal</option>
            <option value="tiefgehend">Denktiefe: Tiefgehend</option>
            <option value="maximal">Denktiefe: Maximal</option>
          </select>

          {/* Science Domain Selector */}
          <div className="hidden sm:flex items-center gap-1">
            {domainOptions.map((dom) => {
              const active = scienceDomain === dom.id;
              return (
                <button
                  key={dom.id}
                  type="button"
                  onClick={() => onScienceDomainChange(dom.id)}
                  className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#2ea8ff]/15 text-[#0284c7] dark:text-[#7dd3fc] font-medium'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {dom.icon}
                  <span>{dom.label}</span>
                </button>
              );
            })}
          </div>
          <select
            aria-label="Wissenschaftsbereich"
            value={scienceDomain}
            onChange={(e) => onScienceDomainChange(e.target.value as ScienceDomain)}
            className="sm:hidden h-7 rounded-md border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#111827] px-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-[#2ea8ff]"
          >
            {domainOptions.map((dom) => (
              <option key={dom.id} value={dom.id}>
                {dom.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Attached Files Preview */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 px-3.5 pt-3">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#121a2a] pl-2.5 pr-1.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
            >
              {att.previewUrl ? (
                <img
                  src={att.previewUrl}
                  alt={att.name}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded object-cover"
                />
              ) : (
                <FileText className="w-4 h-4 text-[#2ea8ff] shrink-0" />
              )}
              <span className="max-w-[160px] truncate">{att.name}</span>
              <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                {Math.max(1, Math.round(att.size / 1024))} KB
              </span>
              <button
                type="button"
                onClick={() => onRemoveAttachment(att.id)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                aria-label={`${att.name} entfernen`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Main Textarea */}
      <div className="px-4 pt-3 pb-1">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={compact ? 2 : 3}
          placeholder={
            mode === 'research'
              ? 'Formuliere eine wissenschaftliche Forschungsfrage für Scrip Research…'
              : 'Frage Scrip nach Mathematik, Physik, Philosophie, Code oder hänge Dateien an…'
          }
          className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none max-h-48"
        />
      </div>

      {/* Bottom Action Bar */}
      <div className="flex items-center justify-between gap-2 px-3 pb-3 pt-1">
        <div className="flex items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={acceptString}
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onFilesSelected(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isProcessingFiles}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            title="Dateien anhängen (PDF, DOCX, XLSX, Code, Bilder)"
          >
            <Paperclip className="w-4 h-4" />
            <span className="hidden sm:inline">
              {isProcessingFiles ? 'Verarbeitet…' : 'Datei'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleSearch}
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              useSearch
                ? 'bg-[#2ea8ff]/15 text-[#0284c7] dark:text-[#7dd3fc]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]'
            }`}
            title="Google Search Grounding für aktuelle Informationen ein-/ausschalten"
          >
            <Globe className="w-4 h-4" />
            <span className="hidden sm:inline">Web-Suche</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onStartVoiceMode}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#2ea8ff]/50 hover:text-[#0284c7] dark:hover:text-[#7dd3fc] transition-colors whitespace-nowrap shrink-0"
            title="Echtzeit-Sprachmodus (Gemini Live) starten"
          >
            <Mic className="w-4 h-4" />
            <span>Voice</span>
          </button>

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl bg-rose-500 text-white text-xs font-medium hover:bg-rose-600 transition-colors whitespace-nowrap shrink-0"
              aria-label="Generierung stoppen"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stopp</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSend}
              disabled={!canSend}
              className="inline-flex items-center justify-center h-9 w-9 rounded-xl bg-[#2ea8ff] text-slate-950 hover:bg-[#52b8ff] disabled:opacity-35 disabled:hover:bg-[#2ea8ff] transition-colors shrink-0"
              aria-label="Nachricht senden"
            >
              <ArrowUp className="w-4 h-4 stroke-[2.25]" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
