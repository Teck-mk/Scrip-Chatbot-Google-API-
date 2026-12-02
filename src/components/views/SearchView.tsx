import React, { useMemo, useState } from 'react';
import { FileText, FolderKanban, MessageSquare, Search, Sparkles } from 'lucide-react';
import type {
  AttachmentItem,
  ChatMessage,
  ChatSession,
  MemoryItem,
  ProjectItem,
} from '../../types/scrip';

interface SearchViewProps {
  chats: ChatSession[];
  messages: ChatMessage[];
  projects: ProjectItem[];
  memories: MemoryItem[];
  files: AttachmentItem[];
  onOpenChat: (chatId: string) => void;
  onOpenProject: (projectId: string) => void;
}

export const SearchView: React.FC<SearchViewProps> = ({
  chats,
  messages,
  projects,
  memories,
  files,
  onOpenChat,
  onOpenProject,
}) => {
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    if (!q) {
      return {
        chats: [] as ChatSession[],
        messages: [] as ChatMessage[],
        projects: [] as ProjectItem[],
        memories: [] as MemoryItem[],
        files: [] as AttachmentItem[],
      };
    }

    return {
      chats: chats.filter((c) => c.title.toLowerCase().includes(q)),
      messages: messages.filter((m) => m.content.toLowerCase().includes(q)).slice(0, 30),
      projects: projects.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.instructions.toLowerCase().includes(q)
      ),
      memories: memories.filter((m) => m.content.toLowerCase().includes(q)),
      files: files.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          (f.extractedText && f.extractedText.toLowerCase().includes(q))
      ),
    };
  }, [q, chats, messages, projects, memories, files]);

  const totalHits =
    results.chats.length +
    results.messages.length +
    results.projects.length +
    results.memories.length +
    results.files.length;

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="border-b border-slate-200 dark:border-white/[0.08] pb-4">
          <h1 className="text-2xl font-display font-semibold text-slate-900 dark:text-white tracking-tight">
            Volltextsuche
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Durchsucht Gespräche, Nachrichten, Projekte, gespeicherte Erinnerungen und indexierte Dateiinhalte.
          </p>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Suchbegriff eingeben (z. B. 1729, Quantenfeld, Kosmologie, PDF)…"
            className="w-full h-12 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0c111c] pl-11 pr-4 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2ea8ff]"
          />
        </div>

        {q && (
          <p className="text-xs text-slate-500 tabular-nums">
            {totalHits} Treffer für „{query}“
          </p>
        )}

        {q && totalHits === 0 && (
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#0c111c] p-8 text-center text-sm text-slate-500">
            Keine passenden Einträge gefunden.
          </div>
        )}

        <div className="space-y-6">
          {results.projects.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Projekte ({results.projects.length})
              </h2>
              {results.projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onOpenProject(p.id)}
                  className="w-full text-left rounded-xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#0c111c] p-3.5 hover:border-[#2ea8ff]/40 transition-colors flex items-center gap-3"
                >
                  <FolderKanban className="w-4 h-4 text-[#2ea8ff] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{p.name}</p>
                    {p.description && (
                      <p className="text-xs text-slate-500 truncate">{p.description}</p>
                    )}
                  </div>
                </button>
              ))}
            </section>
          )}

          {results.chats.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Chats ({results.chats.length})
              </h2>
              {results.chats.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onOpenChat(c.id)}
                  className="w-full text-left rounded-xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#0c111c] p-3.5 hover:border-[#2ea8ff]/40 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <MessageSquare className="w-4 h-4 text-[#2ea8ff] shrink-0" />
                    <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {c.title}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 tabular-nums shrink-0">
                    {new Date(c.updatedAt).toLocaleDateString('de-DE')}
                  </span>
                </button>
              ))}
            </section>
          )}

          {results.messages.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Nachrichten ({results.messages.length})
              </h2>
              {results.messages.map((m) => {
                const parentChat = chats.find((c) => c.id === m.chatId);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onOpenChat(m.chatId)}
                    className="w-full text-left rounded-xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#0c111c] p-3.5 hover:border-[#2ea8ff]/40 transition-colors space-y-1"
                  >
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-medium text-[#38bdf8]">
                        {parentChat?.title || 'Chat'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{m.role === 'user' ? 'Du' : 'SCRIP'}</span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">
                      {m.content}
                    </p>
                  </button>
                );
              })}
            </section>
          )}

          {results.memories.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Erinnerungen ({results.memories.length})
              </h2>
              {results.memories.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#0c111c] p-3.5 flex items-center gap-3"
                >
                  <Sparkles className="w-4 h-4 text-[#2ea8ff] shrink-0" />
                  <p className="text-sm text-slate-800 dark:text-slate-200">{m.content}</p>
                </div>
              ))}
            </section>
          )}

          {results.files.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Dateien ({results.files.length})
              </h2>
              {results.files.map((f) => (
                <div
                  key={f.id}
                  className="rounded-xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#0c111c] p-3.5 flex items-center gap-3"
                >
                  <FileText className="w-4 h-4 text-[#2ea8ff] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {f.name}
                    </p>
                    {f.extractedText && (
                      <p className="text-xs text-slate-500 truncate">
                        {f.extractedText.slice(0, 140)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
