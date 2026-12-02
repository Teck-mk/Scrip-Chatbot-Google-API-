import React, { useState } from 'react';
import { Archive, Check, Edit3, FolderKanban, Plus, Trash2, X } from 'lucide-react';
import type { ChatSession, ProjectItem } from '../../types/scrip';

interface ProjectsViewProps {
  projects: ProjectItem[];
  chats: ChatSession[];
  activeProjectId: string | null;
  onSelectProject: (id: string | null) => void;
  onCreateProject: (name: string, description: string, instructions: string) => Promise<void>;
  onUpdateProject: (project: ProjectItem) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onStartChatInProject: (projectId: string) => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  chats,
  activeProjectId,
  onSelectProject,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onStartChatInProject,
}) => {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const visibleProjects = projects.filter((p) => (showArchived ? p.archived : !p.archived));

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onCreateProject(name.trim(), description.trim(), instructions.trim());
    setName('');
    setDescription('');
    setInstructions('');
    setCreating(false);
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] pb-4">
          <div>
            <h1 className="text-2xl font-display font-semibold text-slate-900 dark:text-white tracking-tight">
              Projekte &amp; Arbeitsbereiche
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Getrennte Arbeitsbereiche mit eigenen Anweisungen, Chats, Dateien und Erinnerungen. Keine Vermischung zwischen Projekten.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className={`px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.08] text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showArchived
                  ? 'bg-[#2ea8ff]/15 text-[#38bdf8]'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {showArchived ? 'Aktive zeigen' : 'Archivierte zeigen'}
            </button>
            <button
              type="button"
              onClick={() => setCreating((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2ea8ff] text-slate-950 text-xs font-semibold hover:bg-[#52b8ff] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Neues Projekt</span>
            </button>
          </div>
        </div>

        {creating && (
          <form
            onSubmit={handleSubmitCreate}
            className="rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0c111c] p-5 space-y-4"
          >
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Neuen Arbeitsbereich anlegen
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Projektname</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="z. B. Primzahlverteilung & Riemann"
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#070b13] px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2ea8ff]"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Kurzbeschreibung</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Fokus, Ziel oder Kontext"
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#070b13] px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2ea8ff]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">
                Spezifische Projektanweisungen für Scrip
              </label>
              <textarea
                rows={3}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="z. B. Nutze konsequent analytische Zahlentheorie-Notation, führe alle Konvergenzkriterien explizit auf."
                className="w-full rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#070b13] px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2ea8ff]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="px-4 py-2 rounded-xl text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#2ea8ff] text-slate-950 text-xs font-semibold hover:bg-[#52b8ff]"
              >
                Projekt erstellen
              </button>
            </div>
          </form>
        )}

        {visibleProjects.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#0c111c] p-8 text-center text-sm text-slate-500">
            {showArchived
              ? 'Keine archivierten Projekte.'
              : 'Noch keine Projekte angelegt. Erstelle ein Projekt für isolierte Forschung, Code-Arbeit oder Studien.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleProjects.map((proj) => {
              const chatCount = chats.filter((c) => c.projectId === proj.id).length;
              const isSelected = activeProjectId === proj.id;
              return (
                <ProjectCard
                  key={proj.id}
                  project={proj}
                  chatCount={chatCount}
                  isSelected={isSelected}
                  isEditing={editingId === proj.id}
                  onStartEdit={() => setEditingId(proj.id)}
                  onCancelEdit={() => setEditingId(null)}
                  onSaveEdit={async (updated) => {
                    await onUpdateProject(updated);
                    setEditingId(null);
                  }}
                  onSelect={() => onSelectProject(isSelected ? null : proj.id)}
                  onArchiveToggle={() =>
                    void onUpdateProject({
                      ...proj,
                      archived: !proj.archived,
                      updatedAt: Date.now(),
                    })
                  }
                  onDelete={() => void onDeleteProject(proj.id)}
                  onNewChat={() => onStartChatInProject(proj.id)}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

const ProjectCard: React.FC<{
  project: ProjectItem;
  chatCount: number;
  isSelected: boolean;
  isEditing: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: (p: ProjectItem) => Promise<void>;
  onSelect: () => void;
  onArchiveToggle: () => void;
  onDelete: () => void;
  onNewChat: () => void;
}> = ({
  project,
  chatCount,
  isSelected,
  isEditing,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onSelect,
  onArchiveToggle,
  onDelete,
  onNewChat,
}) => {
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description);
  const [instructions, setInstructions] = useState(project.instructions);

  if (isEditing) {
    return (
      <div className="rounded-2xl border border-[#2ea8ff]/40 bg-white dark:bg-[#0c111c] p-5 space-y-3">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-sm text-slate-900 dark:text-white"
        />
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Beschreibung"
          className="w-full h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 text-xs text-slate-700 dark:text-slate-300"
        />
        <textarea
          rows={3}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="Projektanweisungen"
          className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070b13] px-3 py-2 text-xs text-slate-700 dark:text-slate-300"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancelEdit}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs text-slate-500"
          >
            <X className="w-3.5 h-3.5" />
            Abbrechen
          </button>
          <button
            type="button"
            onClick={() =>
              void onSaveEdit({
                ...project,
                name: name.trim() || project.name,
                description: description.trim(),
                instructions: instructions.trim(),
                updatedAt: Date.now(),
              })
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2ea8ff] text-slate-950 text-xs font-semibold"
          >
            <Check className="w-3.5 h-3.5" />
            Speichern
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
        isSelected
          ? 'border-[#2ea8ff]/60 bg-[#2ea8ff]/[0.05]'
          : 'border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0c111c]'
      }`}
    >
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-[#2ea8ff] shrink-0" />
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              {project.name}
            </h3>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onStartEdit}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white"
              aria-label="Projekt bearbeiten"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onArchiveToggle}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white"
              aria-label={project.archived ? 'Dearchivieren' : 'Archivieren'}
            >
              <Archive className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="p-1.5 rounded-md text-slate-400 hover:text-rose-400"
              aria-label="Projekt löschen"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {project.description && (
          <p className="text-xs text-slate-600 dark:text-slate-400">{project.description}</p>
        )}
        {project.instructions && (
          <p className="text-xs text-slate-500 dark:text-slate-500 line-clamp-2 font-mono">
            {project.instructions}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between pt-3 border-t border-slate-200/70 dark:border-white/[0.06]">
        <span className="text-xs text-slate-500 tabular-nums">
          {chatCount} Chat{chatCount === 1 ? '' : 's'} ·{' '}
          {new Date(project.updatedAt).toLocaleDateString('de-DE')}
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSelect}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.08] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] whitespace-nowrap shrink-0"
          >
            {isSelected ? 'Aktiv' : 'Auswählen'}
          </button>
          <button
            type="button"
            onClick={onNewChat}
            className="px-3 py-1.5 rounded-lg bg-[#2ea8ff] text-slate-950 text-xs font-semibold hover:bg-[#52b8ff] whitespace-nowrap shrink-0"
          >
            Chat starten
          </button>
        </div>
      </div>
    </div>
  );
};
