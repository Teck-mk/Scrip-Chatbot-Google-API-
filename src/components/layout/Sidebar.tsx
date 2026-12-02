import React, { useState } from 'react';
import {
  Archive,
  Check,
  Edit3,
  Files,
  FlaskConical,
  FolderKanban,
  History,
  Info,
  MessageSquare,
  Microscope,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import type { ActiveView, ChatSession, ProjectItem } from '../../types/scrip';

interface SidebarProps {
  open: boolean;
  onCloseMobile: () => void;
  onToggleCollapse: () => void;
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  chats: ChatSession[];
  activeChatId: string | null;
  projects: ProjectItem[];
  activeProjectId: string | null;
  onNewChat: () => void;
  onSelectChat: (chatId: string) => void;
  onRenameChat: (chatId: string, title: string) => Promise<void>;
  onArchiveChat: (chatId: string) => Promise<void>;
  onDeleteChat: (chatId: string) => Promise<void>;
  onOpenSettings: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  onCloseMobile,
  onToggleCollapse,
  activeView,
  onSelectView,
  chats,
  activeChatId,
  projects,
  activeProjectId,
  onNewChat,
  onSelectChat,
  onRenameChat,
  onArchiveChat,
  onDeleteChat,
  onOpenSettings,
}) => {
  const [showArchivedChats, setShowArchivedChats] = useState(false);
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const filteredChats = chats.filter((c) => {
    const matchArchive = showArchivedChats ? c.archived : !c.archived;
    if (!matchArchive) return false;
    if (activeProjectId) return c.projectId === activeProjectId;
    return true;
  });

  const activeProject = projects.find((p) => p.id === activeProjectId);

  const navItems: { id: ActiveView; label: string; icon: React.ReactNode }[] = [
    { id: 'search', label: 'Suche', icon: <Search className="w-4 h-4" /> },
    { id: 'projects', label: 'Projekte', icon: <FolderKanban className="w-4 h-4" /> },
    { id: 'files', label: 'Dateien', icon: <Files className="w-4 h-4" /> },
    { id: 'research', label: 'Scrip Research', icon: <Microscope className="w-4 h-4" /> },
    { id: 'labs', label: 'Scrip Labs', icon: <FlaskConical className="w-4 h-4" /> },
    { id: 'memory', label: 'Memory Timeline', icon: <History className="w-4 h-4" /> },
    { id: 'about', label: 'Über Scrip', icon: <Info className="w-4 h-4" /> },
  ];

  const sidebarContent = (
    <aside className="w-72 h-full flex flex-col border-r border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-[#070a11] text-slate-800 dark:text-slate-200 select-none">
      {/* Brand + Collapse */}
      <div className="flex items-center justify-between px-4 h-14 border-b border-slate-200 dark:border-white/[0.06] shrink-0">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="font-display font-semibold tracking-wider text-base text-slate-900 dark:text-white whitespace-nowrap"
        >
          SCRIP
        </button>
        <button
          type="button"
          onClick={() => {
            onToggleCollapse();
            onCloseMobile();
          }}
          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors"
          aria-label="Seitenleiste einklappen"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Action: Neuer Chat */}
      <div className="p-3">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-center gap-2 h-10 rounded-xl bg-[#2ea8ff] text-slate-950 text-xs font-semibold hover:bg-[#52b8ff] transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Neuer Chat</span>
        </button>
        {activeProject && (
          <p className="mt-2 px-1 text-[11px] text-[#0284c7] dark:text-[#38bdf8] truncate">
            Arbeitsbereich: {activeProject.name}
          </p>
        )}
      </div>

      {/* Navigation Sections */}
      <nav className="px-2.5 space-y-0.5 shrink-0">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#2ea8ff]/15 text-[#0284c7] dark:text-[#7dd3fc]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/[0.04]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Chat History */}
      <div className="mt-4 px-3 flex items-center justify-between text-[11px] text-slate-500">
        <span className="font-medium uppercase tracking-wider">
          {showArchivedChats ? 'Archiv' : 'Chatverlauf'}
        </span>
        <button
          type="button"
          onClick={() => setShowArchivedChats((v) => !v)}
          className="hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          {showArchivedChats ? 'Aktive' : 'Archiv'}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-1">
        {filteredChats.length === 0 ? (
          <p className="px-2 py-3 text-xs text-slate-500">
            {showArchivedChats ? 'Keine archivierten Chats.' : 'Noch keine gespeicherten Chats.'}
          </p>
        ) : (
          filteredChats.map((chat) => {
            const isSelected = activeView === 'chat' && activeChatId === chat.id;
            const isEditing = editingChatId === chat.id;

            return (
              <div
                key={chat.id}
                onClick={() => {
                  if (!isEditing) {
                    onSelectChat(chat.id);
                    onCloseMobile();
                  }
                }}
                className={`group flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-white dark:bg-[#11192a] text-slate-900 dark:text-white border border-slate-200 dark:border-white/[0.08]'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-white/[0.04] hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {isEditing ? (
                  <div
                    className="flex items-center gap-1 w-full"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && editTitle.trim()) {
                          void onRenameChat(chat.id, editTitle.trim());
                          setEditingChatId(null);
                        }
                      }}
                      className="flex-1 min-w-0 h-7 rounded border border-[#2ea8ff] bg-transparent px-1.5 text-xs focus:outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (editTitle.trim()) void onRenameChat(chat.id, editTitle.trim());
                        setEditingChatId(null);
                      }}
                      className="p-1 text-[#2ea8ff]"
                      aria-label="Speichern"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingChatId(null)}
                      className="p-1 text-slate-400"
                      aria-label="Abbrechen"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 min-w-0">
                      <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-65" />
                      <span className="text-xs truncate">{chat.title}</span>
                    </div>
                    <div
                      className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setEditingChatId(chat.id);
                          setEditTitle(chat.title);
                        }}
                        className="p-1 rounded hover:text-slate-900 dark:hover:text-white"
                        aria-label="Umbenennen"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onArchiveChat(chat.id)}
                        className="p-1 rounded hover:text-slate-900 dark:hover:text-white"
                        aria-label={chat.archived ? 'Dearchivieren' : 'Archivieren'}
                      >
                        <Archive className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteChat(chat.id)}
                        className="p-1 rounded hover:text-rose-400"
                        aria-label="Löschen"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Settings */}
      <div className="p-2.5 border-t border-slate-200 dark:border-white/[0.06] shrink-0">
        <button
          type="button"
          onClick={() => {
            onOpenSettings();
            onCloseMobile();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/[0.05] transition-colors"
        >
          <Settings className="w-4 h-4" />
          <span>Einstellungen</span>
        </button>
      </div>
    </aside>
  );

  if (!open) return null;

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden lg:block h-full shrink-0">{sidebarContent}</div>

      {/* Mobile / Tablet drawer */}
      <div className="lg:hidden fixed inset-0 z-40 flex">
        <div
          className="fixed inset-0 bg-black/60"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
        <div className="relative z-10 h-full">{sidebarContent}</div>
      </div>
    </>
  );
};
