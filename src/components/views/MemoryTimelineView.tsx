import React, { useMemo, useState } from 'react';
import { Check, Edit3, Plus, Trash2, X } from 'lucide-react';
import type { MemoryCategory, MemoryItem, ProjectItem } from '../../types/scrip';

interface MemoryTimelineViewProps {
  memories: MemoryItem[];
  projects: ProjectItem[];
  autoMemoryEnabled: boolean;
  onToggleAutoMemory: () => void;
  onAddMemory: (content: string, category: MemoryCategory, projectId?: string | null) => Promise<void>;
  onUpdateMemory: (memory: MemoryItem) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
  onClearAllMemories: () => Promise<void>;
}

const CATEGORY_LABELS: Record<MemoryCategory, string> = {
  interesse: 'Interesse',
  projekt: 'Projekt',
  technik: 'Technik',
  praeferenz: 'Präferenz',
  entscheidung: 'Entscheidung',
  ziel: 'Ziel',
};

export const MemoryTimelineView: React.FC<MemoryTimelineViewProps> = ({
  memories,
  projects,
  autoMemoryEnabled,
  onToggleAutoMemory,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onClearAllMemories,
}) => {
  const [filterCat, setFilterCat] = useState<'alle' | MemoryCategory>('alle');
  const [newContent, setNewContent] = useState('');
  const [newCat, setNewCat] = useState<MemoryCategory>('interesse');
  const [newProjectId, setNewProjectId] = useState<string>('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const base =
      filterCat === 'alle' ? memories : memories.filter((m) => m.category === filterCat);
    return [...base].sort((a, b) => b.createdAt - a.createdAt);
  }, [memories, filterCat]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim()) return;
    await onAddMemory(newContent.trim(), newCat, newProjectId || null);
    setNewContent('');
  };

  const projectName = (pid?: string | null) => {
    if (!pid) return 'Global';
    return projects.find((p) => p.id === pid)?.name || 'Projekt';
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] pb-4">
          <div>
            <h1 className="text-2xl font-display font-semibold text-slate-900 dark:text-white tracking-tight">
              Memory Timeline
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Chronologische Übersicht tatsächlich gespeicherter Informationen in IndexedDB. Scrips eigene Identität wird getrennt davon bewahrt.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoMemoryEnabled}
                onChange={onToggleAutoMemory}
                className="accent-[#2ea8ff]"
              />
              <span>Automatisch merken</span>
            </label>

            {memories.length > 0 && (
              confirmClear ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      void onClearAllMemories();
                      setConfirmClear(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-medium"
                  >
                    Wirklich alle löschen
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-2.5 py-1.5 rounded-lg text-xs text-slate-500"
                  >
                    Abbrechen
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.08] text-xs text-rose-400 hover:bg-rose-500/10 transition-colors"
                >
                  Alle löschen
                </button>
              )
            )}
          </div>
        </div>

        {/* Manual Memory Addition */}
        <form
          onSubmit={handleAdd}
          className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0c111c] p-4 flex flex-col sm:flex-row gap-3"
        >
          <input
            type="text"
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Neue Erinnerung hinzufügen (z. B. Bevorzugt formale Beweise in LaTeX)…"
            className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#070b13] px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#2ea8ff]"
          />
          <select
            value={newCat}
            onChange={(e) => setNewCat(e.target.value as MemoryCategory)}
            className="h-10 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#070b13] px-3 text-xs text-slate-800 dark:text-slate-200"
          >
            {(Object.keys(CATEGORY_LABELS) as MemoryCategory[]).map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
          <select
            value={newProjectId}
            onChange={(e) => setNewProjectId(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#070b13] px-3 text-xs text-slate-800 dark:text-slate-200"
          >
            <option value="">Global (Alle Chats)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                Projekt: {p.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!newContent.trim()}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-[#2ea8ff] text-slate-950 text-xs font-semibold hover:bg-[#52b8ff] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Speichern</span>
          </button>
        </form>

        {/* Category Filter Bar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterCat('alle')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filterCat === 'alle'
                ? 'bg-[#2ea8ff]/15 text-[#0284c7] dark:text-[#7dd3fc]'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.05]'
            }`}
          >
            Alle ({memories.length})
          </button>
          {(Object.keys(CATEGORY_LABELS) as MemoryCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCat(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filterCat === cat
                  ? 'bg-[#2ea8ff]/15 text-[#0284c7] dark:text-[#7dd3fc]'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.05]'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        {/* Chronological Timeline */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#0c111c] p-8 text-center text-sm text-slate-500">
            Keine Erinnerungen in dieser Ansicht vorhanden.
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((mem) => (
              <div
                key={mem.id}
                className="rounded-xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#0c111c] p-4 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[#0284c7] dark:text-[#38bdf8]">
                      {CATEGORY_LABELS[mem.category]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{projectName(mem.projectId)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {new Date(mem.createdAt).toLocaleString('de-DE')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(mem.id);
                        setEditDraft(mem.content);
                      }}
                      className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                      aria-label="Erinnerung bearbeiten"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteMemory(mem.id)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-400 transition-colors"
                      aria-label="Erinnerung löschen"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {editingId === mem.id ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="flex-1 h-9 rounded-lg border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#070b13] px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2ea8ff]"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (editDraft.trim()) {
                          await onUpdateMemory({
                            ...mem,
                            content: editDraft.trim(),
                            updatedAt: Date.now(),
                          });
                        }
                        setEditingId(null);
                      }}
                      className="p-2 rounded-lg bg-[#2ea8ff] text-slate-950"
                      aria-label="Speichern"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="p-2 rounded-lg text-slate-400"
                      aria-label="Abbrechen"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    {mem.content}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
