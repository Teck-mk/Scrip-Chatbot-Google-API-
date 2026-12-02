import React, { useState } from 'react';
import { FileCode, FileText, Image as ImageIcon, MessageSquare, Trash2 } from 'lucide-react';
import type { AttachmentItem } from '../../types/scrip';

interface FilesViewProps {
  files: AttachmentItem[];
  onDeleteFile: (id: string) => Promise<void>;
  onAnalyzeFileInChat: (file: AttachmentItem) => void;
}

export const FilesView: React.FC<FilesViewProps> = ({
  files,
  onDeleteFile,
  onAnalyzeFileInChat,
}) => {
  const [selectedFile, setSelectedFile] = useState<AttachmentItem | null>(files[0] || null);

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="border-b border-slate-200 dark:border-white/[0.08] pb-4">
          <h1 className="text-2xl font-display font-semibold text-slate-900 dark:text-white tracking-tight">
            Dateibibliothek
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Alle lokal indexierten Dokumente, Tabellen, Bilder und Quellcodedateien.
          </p>
        </div>

        {files.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#0c111c] p-8 text-center text-sm text-slate-500">
            Noch keine Dateien hochgeladen. Hänge Dateien direkt im Chat oder in Scrip Research an.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-2">
              {files.map((file) => {
                const active = selectedFile?.id === file.id;
                return (
                  <div
                    key={file.id}
                    onClick={() => setSelectedFile(file)}
                    className={`group cursor-pointer rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                      active
                        ? 'border-[#2ea8ff]/50 bg-[#2ea8ff]/[0.06]'
                        : 'border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#0c111c] hover:border-slate-300 dark:hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {file.kind === 'image' ? (
                        <ImageIcon className="w-4 h-4 text-[#2ea8ff] shrink-0" />
                      ) : file.kind === 'code' ? (
                        <FileCode className="w-4 h-4 text-[#38bdf8] shrink-0" />
                      ) : (
                        <FileText className="w-4 h-4 text-[#2ea8ff] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {file.name}
                        </p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          {file.kind} · {Math.max(1, Math.round(file.size / 1024))} KB ·{' '}
                          {new Date(file.createdAt).toLocaleDateString('de-DE')}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void onDeleteFile(file.id);
                        if (selectedFile?.id === file.id) setSelectedFile(null);
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity"
                      aria-label="Datei löschen"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-7">
              {selectedFile ? (
                <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0c111c] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-white/[0.06] pb-3">
                    <div>
                      <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white">
                        {selectedFile.name}
                      </h2>
                      <p className="text-xs text-slate-500 font-mono">
                        {selectedFile.mimeType} · {selectedFile.size.toLocaleString('de-DE')} Bytes
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAnalyzeFileInChat(selectedFile)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2ea8ff] text-slate-950 text-xs font-semibold hover:bg-[#52b8ff] transition-colors whitespace-nowrap shrink-0"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Im Chat untersuchen</span>
                    </button>
                  </div>

                  {selectedFile.previewUrl && (
                    <img
                      src={selectedFile.previewUrl}
                      alt={selectedFile.name}
                      referrerPolicy="no-referrer"
                      className="max-h-96 rounded-xl border border-white/[0.08] object-contain mx-auto"
                    />
                  )}

                  {selectedFile.extractedText && (
                    <pre className="max-h-96 overflow-auto rounded-xl border border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-[#070b13] p-4 text-xs font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                      {selectedFile.extractedText.slice(0, 12000)}
                    </pre>
                  )}

                  {selectedFile.kind === 'pdf' && !selectedFile.extractedText && (
                    <p className="text-xs text-slate-500">
                      PDF-Binärdokument gespeichert ({Math.round(selectedFile.size / 1024)} KB). Klicke auf „Im Chat untersuchen“, um Kapitel, Tabellen, Formeln und Seiten direkt durch Gemini analysieren zu lassen.
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#0c111c] p-8 text-center text-sm text-slate-500">
                  Wähle links eine Datei zur Vorschau aus.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
