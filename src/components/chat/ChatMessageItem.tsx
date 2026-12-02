import React, { useState } from 'react';
import {
  Calculator,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  ExternalLink,
  FileText,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatMessage } from '../../types/scrip';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatMessageItemProps {
  message: ChatMessage;
  isStreaming?: boolean;
  statusLabel?: string;
  onCopy: (text: string) => void;
  onRegenerate?: () => void;
  onEdit?: (messageId: string, newContent: string) => void;
  onDelete: (messageId: string) => void;
  onRate?: (messageId: string, rating: 'up' | 'down' | null) => void;
}

export const ChatMessageItem: React.FC<ChatMessageItemProps> = ({
  message,
  isStreaming = false,
  statusLabel,
  onCopy,
  onRegenerate,
  onEdit,
  onDelete,
  onRate,
}) => {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [showTools, setShowTools] = useState(false);

  const isUser = message.role === 'user';

  const handleCopy = () => {
    onCopy(message.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleSaveEdit = () => {
    const trimmed = draft.trim();
    if (trimmed && onEdit) {
      onEdit(message.id, trimmed);
    }
    setEditing(false);
  };

  if (isUser) {
    return (
      <div className="group flex flex-col items-end gap-2 py-3">
        {message.attachments && message.attachments.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2 max-w-[85%]">
            {message.attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-[#0e1420] px-3 py-2 text-xs text-slate-700 dark:text-slate-300"
              >
                {att.previewUrl ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded object-cover"
                  />
                ) : (
                  <FileText className="w-4 h-4 text-[#2ea8ff] shrink-0" />
                )}
                <span className="max-w-[180px] truncate">{att.name}</span>
              </div>
            ))}
          </div>
        )}

        <div className="max-w-[85%] md:max-w-[74%] rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-[#101725] px-4 py-3 text-slate-900 dark:text-slate-100">
          {editing ? (
            <div className="space-y-2.5 min-w-[260px] sm:min-w-[380px]">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={3}
                className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#080b12] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#2ea8ff]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraft(message.content);
                    setEditing(false);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                  Abbrechen
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#2ea8ff] text-slate-950 rounded-lg hover:bg-[#52b8ff] transition-colors whitespace-nowrap shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  Speichern & Senden
                </button>
              </div>
            </div>
          ) : (
            <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{message.content}</p>
          )}
        </div>

        {!editing && (
          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-500 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            <span className="tabular-nums">
              {new Date(message.createdAt).toLocaleTimeString('de-DE', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
              aria-label="Nachricht kopieren"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#2ea8ff]" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  setDraft(message.content);
                  setEditing(true);
                }}
                className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
                aria-label="Nachricht bearbeiten"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onDelete(message.id)}
              className="inline-flex items-center gap-1 hover:text-rose-400 transition-colors"
              aria-label="Nachricht löschen"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  }

  // Assistant Message
  return (
    <div className="group py-4 border-b border-slate-200/70 dark:border-white/[0.05] last:border-b-0">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-display font-semibold tracking-wide text-slate-900 dark:text-white">
            SCRIP
          </span>
          {isStreaming && statusLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#0284c7] dark:text-[#38bdf8]">{statusLabel}</span>
            </>
          )}
          {!isStreaming && message.usage?.model && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{message.usage.model}</span>
              {message.usage.fallbackUsed && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Fallback aktiv</span>
                </>
              )}
            </>
          )}
        </div>
        <span className="text-xs text-slate-500 tabular-nums">
          {new Date(message.createdAt).toLocaleTimeString('de-DE', {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      </div>

      {message.toolLogs && message.toolLogs.length > 0 && (
        <div className="mb-3">
          <button
            type="button"
            onClick={() => setShowTools((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
          >
            {showTools ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            <Calculator className="w-3.5 h-3.5 text-[#2ea8ff]" />
            <span>
              {message.toolLogs.length} numerische Kontrolle
              {message.toolLogs.length > 1 ? 'n' : ''} durchgeführt
            </span>
          </button>
          {showTools && (
            <div className="mt-2 space-y-1.5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0a0f1a] p-3 text-xs font-mono">
              {message.toolLogs.map((log, idx) => (
                <div key={idx} className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-300">
                  <span className="text-slate-500">{log.input}</span>
                  <span aria-hidden="true">=</span>
                  <span className="text-[#0284c7] dark:text-[#38bdf8] font-medium">{log.output}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {message.isError ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">
          {message.content}
        </div>
      ) : message.content ? (
        <MarkdownRenderer content={message.content} />
      ) : (
        isStreaming && (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {statusLabel || 'Analysiert die Frage'}…
          </p>
        )
      )}

      {message.sources && message.sources.length > 0 && (
        <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-white/[0.06]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            Verifizierte Quellen (Google-Suche)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {message.sources.map((src, i) => (
              <a
                key={i}
                href={src.uri}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-white/[0.02] px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:border-[#2ea8ff]/40 transition-colors"
              >
                <span className="truncate">{src.title}</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </a>
            ))}
          </div>
        </div>
      )}

      {!isStreaming && message.content && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0"
              aria-label="Antwort kopieren"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#2ea8ff]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Kopiert' : 'Kopieren'}</span>
            </button>

            {onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0"
                aria-label="Erneut generieren"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Erneut</span>
              </button>
            )}

            {onRate && (
              <>
                <button
                  type="button"
                  onClick={() => onRate(message.id, message.rating === 'up' ? null : 'up')}
                  className={`p-1.5 rounded-lg transition-colors ${
                    message.rating === 'up'
                      ? 'text-[#2ea8ff] bg-[#2ea8ff]/10'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05]'
                  }`}
                  aria-label="Antwort positiv bewerten"
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRate(message.id, message.rating === 'down' ? null : 'down')}
                  className={`p-1.5 rounded-lg transition-colors ${
                    message.rating === 'down'
                      ? 'text-rose-400 bg-rose-500/10'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05]'
                  }`}
                  aria-label="Antwort negativ bewerten"
                >
                  <ThumbsDown className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => onDelete(message.id)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors"
              aria-label="Antwort löschen"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {message.usage && (
            <div className="flex items-center gap-2 text-xs font-mono text-slate-500 tabular-nums">
              {typeof message.usage.totalTokens === 'number' && message.usage.totalTokens > 0 && (
                <span>{message.usage.totalTokens.toLocaleString('de-DE')} Tokens</span>
              )}
              {typeof message.usage.thoughtsTokens === 'number' &&
                message.usage.thoughtsTokens > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{message.usage.thoughtsTokens.toLocaleString('de-DE')} Denk-Tokens</span>
                  </>
                )}
              {typeof message.usage.durationMs === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{(message.usage.durationMs / 1000).toFixed(1)} s</span>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
