import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Menu,
  Mic,
  PanelLeftOpen,
  Settings as SettingsIcon,
  Share2,
} from 'lucide-react';
import { DEFAULT_SETTINGS } from './config/models';
import {
  clearAllUserData,
  deleteChat,
  deleteFileItem,
  deleteMemory,
  deleteMessage,
  deleteProject,
  deleteReport,
  exportFullBackup,
  formatChatAsMarkdown,
  formatChatAsTxt,
  listAllMessages,
  listChats,
  listFiles,
  listMemories,
  listMessages,
  listProjects,
  listReports,
  loadSettings,
  saveChat,
  saveFileItem,
  saveMemory,
  saveMessage,
  saveProject,
  saveReport,
  saveSettings,
} from './services/db';
import {
  checkApiHealth,
  extractMemoriesFromTurn,
  parseFileOnServer,
  streamChatCompletion,
} from './services/api';
import { ScripOrb } from './components/orb/ScripOrb';
import { ChatMessageItem } from './components/chat/ChatMessageItem';
import { InputComposer } from './components/chat/InputComposer';
import { VoiceModeOverlay } from './components/voice/VoiceModeOverlay';
import { Sidebar } from './components/layout/Sidebar';
import { SettingsModal } from './components/settings/SettingsModal';
import { ResearchView } from './components/views/ResearchView';
import { LabsView } from './components/views/LabsView';
import { MemoryTimelineView } from './components/views/MemoryTimelineView';
import { ProjectsView } from './components/views/ProjectsView';
import { FilesView } from './components/views/FilesView';
import { SearchView } from './components/views/SearchView';
import { AboutView } from './components/views/AboutView';
import type {
  ActiveView,
  AttachmentItem,
  ChatMessage,
  ChatSession,
  MemoryCategory,
  MemoryItem,
  OperatingMode,
  OrbState,
  ProjectItem,
  ResearchReport,
  ScienceDomain,
  ScripSettings,
  ThinkingIntensity,
} from './types/scrip';

export default function App() {
  const [settings, setSettings] = useState<ScripSettings>(DEFAULT_SETTINGS);
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [allMessages, setAllMessages] = useState<ChatMessage[]>([]);
  const [activeMessages, setActiveMessages] = useState<ChatMessage[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [files, setFiles] = useState<AttachmentItem[]>([]);
  const [reports, setReports] = useState<ResearchReport[]>([]);

  const [activeView, setActiveView] = useState<ActiveView>('chat');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => window.innerWidth >= 1024);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Composer state
  const [inputText, setInputText] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [mode, setMode] = useState<OperatingMode>(DEFAULT_SETTINGS.defaultMode);
  const [thinkingIntensity, setThinkingIntensity] = useState<ThinkingIntensity>(
    DEFAULT_SETTINGS.thinkingIntensity
  );
  const [scienceDomain, setScienceDomain] = useState<ScienceDomain>('allgemein');
  const [useSearch, setUseSearch] = useState<boolean>(DEFAULT_SETTINGS.enableSearchGrounding);

  // Streaming & Orb state
  const [isStreaming, setIsStreaming] = useState(false);
  const [isProcessingFiles, setIsProcessingFiles] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [orbState, setOrbState] = useState<OrbState>('IDLE');
  const [apiHasKey, setApiHasKey] = useState(true);

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  // Load persisted data from IndexedDB on boot
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [
        loadedSettings,
        loadedChats,
        loadedAllMsgs,
        loadedProjects,
        loadedMemories,
        loadedFiles,
        loadedReports,
        health,
      ] = await Promise.all([
        loadSettings(),
        listChats(),
        listAllMessages(),
        listProjects(),
        listMemories(),
        listFiles(),
        listReports(),
        checkApiHealth(),
      ]);
      if (!mounted) return;
      setSettings(loadedSettings);
      setMode(loadedSettings.defaultMode);
      setThinkingIntensity(loadedSettings.thinkingIntensity);
      setUseSearch(loadedSettings.enableSearchGrounding);
      setChats(loadedChats);
      setAllMessages(loadedAllMsgs);
      setProjects(loadedProjects);
      setMemories(loadedMemories);
      setFiles(loadedFiles);
      setReports(loadedReports);
      setApiHasKey(health.hasApiKey);

      if (loadedSettings.startBehavior === 'last_chat' && loadedChats.length > 0) {
        const latest = loadedChats.find((c) => !c.archived);
        if (latest) {
          setActiveChatId(latest.id);
          setMode(latest.mode);
          setScienceDomain(latest.scienceDomain);
          const msgs = await listMessages(latest.id);
          if (mounted) setActiveMessages(msgs);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Sync dark/light mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Scroll chat to bottom when messages update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length, isStreaming]);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  );

  const activeProject = useMemo(
    () => projects.find((p) => p.id === (activeChat?.projectId ?? activeProjectId)) || null,
    [projects, activeChat, activeProjectId]
  );

  // Scope memories to global + active project (strictly isolated across projects!)
  const scopedMemories = useMemo(() => {
    const targetProjectId = activeProject?.id || null;
    return memories.filter((m) => !m.projectId || (targetProjectId && m.projectId === targetProjectId));
  }, [memories, activeProject]);

  const handleUpdateSettings = async (next: ScripSettings) => {
    setSettings(next);
    await saveSettings(next);
  };

  const handleNewChat = (projectIdOverride?: string | null) => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    setOrbState('IDLE');
    setActiveChatId(null);
    setActiveMessages([]);
    setAttachments([]);
    setInputText('');
    setActiveView('chat');
    if (projectIdOverride !== undefined) {
      setActiveProjectId(projectIdOverride);
    }
    setMode(settings.defaultMode);
    setThinkingIntensity(settings.thinkingIntensity);
  };

  const handleSelectChat = async (chatId: string) => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    setOrbState('IDLE');
    const chat = chats.find((c) => c.id === chatId);
    setActiveChatId(chatId);
    setActiveView('chat');
    if (chat) {
      setMode(chat.mode);
      setScienceDomain(chat.scienceDomain);
      if (chat.projectId) setActiveProjectId(chat.projectId);
    }
    const msgs = await listMessages(chatId);
    setActiveMessages(msgs);
  };

  const handleFilesSelected = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;

    setIsProcessingFiles(true);
    setOrbState('PROCESSING');
    setStatusLabel('Verarbeitet Dateien');

    try {
      const added: AttachmentItem[] = [];
      for (const file of arr) {
        const parsed = await parseFileOnServer(file);
        parsed.projectId = activeProject?.id || undefined;
        parsed.chatId = activeChatId || undefined;
        await saveFileItem(parsed);
        added.push(parsed);
      }
      setAttachments((prev) => [...prev, ...added]);
      setFiles((prev) => [...added, ...prev]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Datei konnte nicht verarbeitet werden.');
    } finally {
      setIsProcessingFiles(false);
      setStatusLabel('');
      setOrbState('IDLE');
    }
  };

  const getRequestedModelForMode = (targetMode: OperatingMode): string => {
    if (targetMode === 'fast') return settings.fastModel;
    if (targetMode === 'pro' || targetMode === 'research') return settings.proModel;
    return settings.thinkingModel;
  };

  const runAssistantTurn = async (
    chatSession: ChatSession,
    conversation: ChatMessage[],
    turnAttachments?: AttachmentItem[]
  ) => {
    setIsStreaming(true);
    setOrbState('THINKING');
    setStatusLabel('Analysiert die Frage');

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const assistantMsgId = crypto.randomUUID();
    let assistantMsg: ChatMessage = {
      id: assistantMsgId,
      chatId: chatSession.id,
      role: 'assistant',
      content: '',
      createdAt: Date.now(),
      toolLogs: [],
      sources: [],
    };

    setActiveMessages([...conversation, assistantMsg]);

    try {
      await streamChatCompletion(
        {
          messages: conversation,
          attachments: turnAttachments,
          mode: chatSession.mode,
          scienceDomain: chatSession.scienceDomain,
          thinkingIntensity,
          requestedModel: getRequestedModelForMode(chatSession.mode),
          fallbackModel: settings.fallbackModel,
          settings,
          project: activeProject,
          memories: scopedMemories,
          useSearch: useSearch || chatSession.mode === 'research',
          useMathTool: settings.enableMathVerification,
        },
        {
          onStatus: (label) => setStatusLabel(label),
          onChunk: (text) => {
            assistantMsg = { ...assistantMsg, content: assistantMsg.content + text };
            setActiveMessages([...conversation, assistantMsg]);
          },
          onTool: (tool) => {
            assistantMsg = {
              ...assistantMsg,
              toolLogs: [...(assistantMsg.toolLogs || []), tool],
            };
            setActiveMessages([...conversation, assistantMsg]);
          },
          onSources: (sources) => {
            assistantMsg = { ...assistantMsg, sources };
            setActiveMessages([...conversation, assistantMsg]);
          },
          onUsage: (usage) => {
            assistantMsg = { ...assistantMsg, usage };
            setActiveMessages([...conversation, assistantMsg]);
          },
          onError: (message) => {
            assistantMsg = {
              ...assistantMsg,
              content: message,
              isError: true,
            };
            setActiveMessages([...conversation, assistantMsg]);
          },
          onDone: () => {},
        },
        controller.signal
      );

      if (!assistantMsg.content.trim() && !controller.signal.aborted) {
        assistantMsg = {
          ...assistantMsg,
          content: 'Keine Antwort vom Modell erhalten. Bitte versuche es erneut.',
          isError: true,
        };
        setActiveMessages([...conversation, assistantMsg]);
      }

      if (assistantMsg.content.trim()) {
        await saveMessage(assistantMsg);
        setAllMessages((prev) => {
          const idx = prev.findIndex((m) => m.id === assistantMsg.id);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = assistantMsg;
            return copy;
          }
          return [...prev, assistantMsg];
        });

        const updatedChat: ChatSession = {
          ...chatSession,
          updatedAt: Date.now(),
        };
        await saveChat(updatedChat);
        setChats((prev) =>
          [updatedChat, ...prev.filter((c) => c.id !== updatedChat.id)].sort(
            (a, b) => b.updatedAt - a.updatedAt
          )
        );

        // Background auto-memory extraction
        const lastUser = [...conversation].reverse().find((m) => m.role === 'user');
        if (settings.autoMemoryEnabled && lastUser && !assistantMsg.isError) {
          void extractMemoriesFromTurn({
            userMessage: lastUser.content,
            assistantMessage: assistantMsg.content,
            existingMemories: scopedMemories.map((m) => m.content),
          }).then(async (extracted) => {
            if (extracted.length === 0) return;
            const createdItems: MemoryItem[] = [];
            for (const item of extracted) {
              const mem: MemoryItem = {
                id: crypto.randomUUID(),
                content: item.content,
                category: item.category,
                projectId: chatSession.projectId || null,
                sourceChatId: chatSession.id,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              };
              await saveMemory(mem);
              createdItems.push(mem);
            }
            setMemories((prev) => [...createdItems, ...prev]);
          });
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        const errMsg: ChatMessage = {
          ...assistantMsg,
          content: err instanceof Error ? err.message : 'Verbindungsfehler.',
          isError: true,
        };
        setActiveMessages([...conversation, errMsg]);
      } else if (assistantMsg.content.trim()) {
        await saveMessage(assistantMsg);
      }
    } finally {
      setIsStreaming(false);
      setStatusLabel('');
      setOrbState('IDLE');
      abortControllerRef.current = null;
    }
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? inputText).trim();
    if ((!text && attachments.length === 0) || isStreaming || isProcessingFiles) return;

    let session = activeChat;
    if (!session) {
      const titleSource = text || attachments[0]?.name || 'Neues Gespräch';
      session = {
        id: crypto.randomUUID(),
        title: titleSource.slice(0, 56),
        projectId: activeProjectId,
        mode,
        scienceDomain,
        archived: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await saveChat(session);
      setChats((prev) => [session!, ...prev]);
      setActiveChatId(session.id);
    } else {
      session = { ...session, mode, scienceDomain, updatedAt: Date.now() };
      await saveChat(session);
    }

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      chatId: session.id,
      role: 'user',
      content: text || 'Analysiere die angehängten Dateien.',
      createdAt: Date.now(),
      attachments: attachments.length > 0 ? [...attachments] : undefined,
    };

    await saveMessage(userMsg);
    setAllMessages((prev) => [...prev, userMsg]);
    const nextConversation = [...activeMessages, userMsg];
    const currentAttachments = [...attachments];

    if (overrideText === undefined) {
      setInputText('');
    }
    setAttachments([]);

    await runAssistantTurn(session, nextConversation, currentAttachments);
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    setStatusLabel('');
    setOrbState('IDLE');
  };

  const handleRegenerate = async (assistantMessageId: string) => {
    if (!activeChat || isStreaming) return;
    const idx = activeMessages.findIndex((m) => m.id === assistantMessageId);
    if (idx <= 0) return;

    const priorConversation = activeMessages.slice(0, idx);
    await deleteMessage(assistantMessageId);
    setAllMessages((prev) => prev.filter((m) => m.id !== assistantMessageId));

    const lastUser = [...priorConversation].reverse().find((m) => m.role === 'user');
    await runAssistantTurn(activeChat, priorConversation, lastUser?.attachments);
  };

  const handleEditUserMessage = async (messageId: string, newContent: string) => {
    if (!activeChat || isStreaming) return;
    const idx = activeMessages.findIndex((m) => m.id === messageId);
    if (idx < 0) return;

    const toDelete = activeMessages.slice(idx + 1);
    for (const m of toDelete) {
      await deleteMessage(m.id);
    }
    const editedMsg: ChatMessage = {
      ...activeMessages[idx],
      content: newContent,
      updatedAt: Date.now(),
    };
    await saveMessage(editedMsg);

    const updatedConversation = [...activeMessages.slice(0, idx), editedMsg];
    setActiveMessages(updatedConversation);
    setAllMessages((prev) => [
      ...prev.filter((m) => m.chatId !== activeChat.id),
      ...updatedConversation,
    ]);

    await runAssistantTurn(activeChat, updatedConversation, editedMsg.attachments);
  };

  const handleDeleteMessage = async (messageId: string) => {
    await deleteMessage(messageId);
    setActiveMessages((prev) => prev.filter((m) => m.id !== messageId));
    setAllMessages((prev) => prev.filter((m) => m.id !== messageId));
  };

  const handleRateMessage = async (messageId: string, rating: 'up' | 'down' | null) => {
    const target = activeMessages.find((m) => m.id === messageId);
    if (!target) return;
    const updated = { ...target, rating };
    await saveMessage(updated);
    setActiveMessages((prev) => prev.map((m) => (m.id === messageId ? updated : m)));
  };

  const handleExportChat = (format: 'md' | 'txt' | 'json') => {
    if (!activeChat) return;
    let content = '';
    let mime = 'text/plain;charset=utf-8';
    if (format === 'md') {
      content = formatChatAsMarkdown(activeChat, activeMessages);
      mime = 'text/markdown;charset=utf-8';
    } else if (format === 'txt') {
      content = formatChatAsTxt(activeChat, activeMessages);
    } else {
      content = JSON.stringify({ chat: activeChat, messages: activeMessages }, null, 2);
      mime = 'application/json;charset=utf-8';
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scrip-chat-${activeChat.id.slice(0, 8)}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
    setExportMenuOpen(false);
  };

  const handleShareChatSummary = async () => {
    if (!activeChat || activeMessages.length === 0) return;
    const md = formatChatAsMarkdown(activeChat, activeMessages);
    try {
      await navigator.clipboard.writeText(md);
      showToast('Gespräch als Markdown in die Zwischenablage kopiert.');
    } catch {
      handleExportChat('md');
    }
  };

  const handleVoiceClose = async (
    transcripts: Array<{ id: string; role: 'user' | 'assistant'; text: string }>
  ) => {
    setVoiceOpen(false);
    if (transcripts.length === 0) return;

    let session = activeChat;
    if (!session) {
      session = {
        id: crypto.randomUUID(),
        title: `Sprachgespräch (${new Date().toLocaleTimeString('de-DE', {
          hour: '2-digit',
          minute: '2-digit',
        })})`,
        projectId: activeProjectId,
        mode: 'thinking',
        scienceDomain,
        archived: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await saveChat(session);
      setChats((prev) => [session!, ...prev]);
      setActiveChatId(session.id);
    }

    const newMsgs: ChatMessage[] = transcripts.map((t, i) => ({
      id: crypto.randomUUID(),
      chatId: session!.id,
      role: t.role,
      content: t.text,
      createdAt: Date.now() + i,
    }));

    for (const m of newMsgs) {
      await saveMessage(m);
    }
    setActiveMessages((prev) => [...prev, ...newMsgs]);
    setAllMessages((prev) => [...prev, ...newMsgs]);
  };

  const starterSuggestions = [
    {
      title: '1729 & Kubikzerlegung',
      prompt: 'Warum ist 1729 zahlentheoretisch bemerkenswert und wie lässt sich die kleinste Taxicab-Zahl Ta(2) systematisch beweisen?',
      domain: 'mathematik' as ScienceDomain,
    },
    {
      title: 'Zeit & Thermodynamik',
      prompt: 'Ist der Zeitpfeil eine fundamentale Eigenschaft der Raumzeit oder nur ein emergentes statistisches Phänomen der Entropie?',
      domain: 'physik' as ScienceDomain,
    },
    {
      title: 'Kosmologisches Argument',
      prompt: 'Untersuche das kosmologische Argument der ersten Ursache logisch und zeige die verborgenen Prämissen auf.',
      domain: 'philosophie' as ScienceDomain,
    },
  ];

  const isHomeScreen = activeView === 'chat' && activeMessages.length === 0;

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-[#f8fafc] dark:bg-[#05070c] text-slate-900 dark:text-slate-100">
      {/* Left Collapsible Sidebar */}
      <Sidebar
        open={sidebarOpen}
        onCloseMobile={() => {
          if (window.innerWidth < 1024) setSidebarOpen(false);
        }}
        onToggleCollapse={() => setSidebarOpen(false)}
        activeView={activeView}
        onSelectView={setActiveView}
        chats={chats}
        activeChatId={activeChatId}
        projects={projects}
        activeProjectId={activeProjectId}
        onNewChat={() => handleNewChat()}
        onSelectChat={handleSelectChat}
        onRenameChat={async (chatId, title) => {
          const target = chats.find((c) => c.id === chatId);
          if (!target) return;
          const updated = { ...target, title, updatedAt: Date.now() };
          await saveChat(updated);
          setChats((prev) => prev.map((c) => (c.id === chatId ? updated : c)));
        }}
        onArchiveChat={async (chatId) => {
          const target = chats.find((c) => c.id === chatId);
          if (!target) return;
          const updated = { ...target, archived: !target.archived, updatedAt: Date.now() };
          await saveChat(updated);
          setChats((prev) => prev.map((c) => (c.id === chatId ? updated : c)));
        }}
        onDeleteChat={async (chatId) => {
          await deleteChat(chatId);
          setChats((prev) => prev.filter((c) => c.id !== chatId));
          setAllMessages((prev) => prev.filter((m) => m.chatId !== chatId));
          if (activeChatId === chatId) {
            setActiveChatId(null);
            setActiveMessages([]);
          }
        }}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Main Content Stage */}
      <div className="flex-1 flex flex-col min-w-0 h-full relative">
        {/* Clean Minimal Top Bar */}
        <header className="h-14 px-4 sm:px-6 flex items-center justify-between gap-4 border-b border-slate-200/70 dark:border-white/[0.06] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors shrink-0"
                aria-label="Seitenleiste öffnen"
              >
                <span className="hidden lg:inline">
                  <PanelLeftOpen className="w-4 h-4" />
                </span>
                <span className="lg:hidden">
                  <Menu className="w-4 h-4" />
                </span>
              </button>
            )}

            <div className="flex items-center gap-2 min-w-0">
              {!isHomeScreen && (
                <div className="rounded-full bg-[#05070c] p-0.5 shrink-0">
                  <ScripOrb
                    state={orbState}
                    size={34}
                    lightweight={settings.lightweightGraphics}
                    reducedMotion={settings.reducedMotion}
                  />
                </div>
              )}
              <span className="font-display font-semibold tracking-wider text-sm text-slate-900 dark:text-white whitespace-nowrap shrink-0">
                SCRIP
              </span>
              {activeProject && (
                <>
                  <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs text-[#0284c7] dark:text-[#38bdf8] truncate max-w-[160px]">
                    {activeProject.name}
                  </span>
                </>
              )}
              {statusLabel && (
                <>
                  <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {statusLabel}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeView === 'chat' && activeChat && activeMessages.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => void handleShareChatSummary()}
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
                  title="Gespräch kopieren / teilen"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Teilen</span>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setExportMenuOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
                    title="Chat exportieren"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Export</span>
                  </button>
                  {exportMenuOpen && (
                    <div className="absolute right-0 mt-1.5 w-40 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0d1320] p-1.5 shadow-xl z-30">
                      <button
                        type="button"
                        onClick={() => handleExportChat('md')}
                        className="w-full text-left px-3 py-1.5 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      >
                        Markdown (.md)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportChat('txt')}
                        className="w-full text-left px-3 py-1.5 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      >
                        Textdatei (.txt)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportChat('json')}
                        className="w-full text-left px-3 py-1.5 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      >
                        JSON (.json)
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => setVoiceOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#2ea8ff]/50 transition-colors whitespace-nowrap shrink-0"
            >
              <Mic className="w-3.5 h-3.5 text-[#2ea8ff]" />
              <span className="hidden sm:inline">Voice Mode</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors shrink-0"
              aria-label="Einstellungen öffnen"
            >
              <SettingsIcon className="w-4 h-4" />
            </button>
          </div>
        </header>

        {!apiHasKey && (
          <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-xs text-amber-200 text-center">
            Hinweis: Auf dem Server ist derzeit kein GEMINI_API_KEY hinterlegt. Bitte konfiguriere deinen Schlüssel unter Settings &gt; Secrets.
          </div>
        )}

        {/* Active View Switcher */}
        {activeView === 'chat' && (
          <>
            {isHomeScreen ? (
              /* STARTSCREEN: Central Sculptural 3D Orb + Composer */
              <main className="flex-1 overflow-y-auto px-4 py-6 flex flex-col items-center justify-center">
                <div className="w-full max-w-3xl mx-auto flex flex-col items-center gap-5">
                  <div className="flex flex-col items-center">
                    <div className="rounded-full bg-[#05070c] p-1">
                      <ScripOrb
                        state={orbState}
                        size={270}
                        lightweight={settings.lightweightGraphics}
                        reducedMotion={settings.reducedMotion}
                        ariaLabel="SCRIP KI-Kugel"
                      />
                    </div>
                    <h1 className="mt-2 text-3xl sm:text-4xl font-display font-semibold tracking-[0.18em] text-slate-900 dark:text-white">
                      SCRIP
                    </h1>
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                      {statusLabel || 'Bereit'} · Mathematik · Physik · Philosophie
                    </p>
                  </div>

                  <InputComposer
                    value={inputText}
                    onChange={setInputText}
                    onSend={() => void handleSend()}
                    onStop={handleStopStreaming}
                    isStreaming={isStreaming}
                    isProcessingFiles={isProcessingFiles}
                    attachments={attachments}
                    onFilesSelected={(fl) => void handleFilesSelected(fl)}
                    onRemoveAttachment={(id) =>
                      setAttachments((prev) => prev.filter((a) => a.id !== id))
                    }
                    mode={mode}
                    onModeChange={setMode}
                    thinkingIntensity={thinkingIntensity}
                    onThinkingIntensityChange={setThinkingIntensity}
                    scienceDomain={scienceDomain}
                    onScienceDomainChange={setScienceDomain}
                    useSearch={useSearch}
                    onToggleSearch={() => setUseSearch((v) => !v)}
                    onStartVoiceMode={() => setVoiceOpen(true)}
                  />

                  <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    {starterSuggestions.map((s) => (
                      <button
                        key={s.title}
                        type="button"
                        onClick={() => {
                          setScienceDomain(s.domain);
                          void handleSend(s.prompt);
                        }}
                        className="text-left rounded-xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#0a0f18] p-3.5 hover:border-[#2ea8ff]/40 transition-colors"
                      >
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                          {s.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 line-clamp-2">{s.prompt}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </main>
            ) : (
              /* ACTIVE CHAT SURFACE */
              <div className="flex-1 flex flex-col overflow-hidden">
                <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
                  <div className="max-w-3xl mx-auto">
                    {activeMessages.map((msg, idx) => {
                      const isLastAssistant =
                        msg.role === 'assistant' && idx === activeMessages.length - 1;
                      return (
                        <ChatMessageItem
                          key={msg.id}
                          message={msg}
                          isStreaming={isStreaming && isLastAssistant}
                          statusLabel={isLastAssistant ? statusLabel : undefined}
                          onCopy={(txt) => {
                            void navigator.clipboard.writeText(txt);
                            showToast('Inhalt kopiert.');
                          }}
                          onRegenerate={
                            msg.role === 'assistant'
                              ? () => void handleRegenerate(msg.id)
                              : undefined
                          }
                          onEdit={
                            msg.role === 'user'
                              ? (id, newContent) => void handleEditUserMessage(id, newContent)
                              : undefined
                          }
                          onDelete={(id) => void handleDeleteMessage(id)}
                          onRate={
                            msg.role === 'assistant'
                              ? (id, r) => void handleRateMessage(id, r)
                              : undefined
                          }
                        />
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>
                </div>

                <div className="px-4 sm:px-6 pb-4 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
                  <div className="max-w-3xl mx-auto">
                    <InputComposer
                      compact
                      value={inputText}
                      onChange={setInputText}
                      onSend={() => void handleSend()}
                      onStop={handleStopStreaming}
                      isStreaming={isStreaming}
                      isProcessingFiles={isProcessingFiles}
                      attachments={attachments}
                      onFilesSelected={(fl) => void handleFilesSelected(fl)}
                      onRemoveAttachment={(id) =>
                        setAttachments((prev) => prev.filter((a) => a.id !== id))
                      }
                      mode={mode}
                      onModeChange={setMode}
                      thinkingIntensity={thinkingIntensity}
                      onThinkingIntensityChange={setThinkingIntensity}
                      scienceDomain={scienceDomain}
                      onScienceDomainChange={setScienceDomain}
                      useSearch={useSearch}
                      onToggleSearch={() => setUseSearch((v) => !v)}
                      onStartVoiceMode={() => setVoiceOpen(true)}
                    />
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {activeView === 'research' && (
          <ResearchView
            settings={settings}
            activeProject={activeProject}
            memories={scopedMemories}
            reports={reports}
            onSaveReport={async (rep) => {
              await saveReport(rep);
              setReports((prev) => [rep, ...prev.filter((r) => r.id !== rep.id)]);
            }}
            onDeleteReport={async (id) => {
              await deleteReport(id);
              setReports((prev) => prev.filter((r) => r.id !== id));
            }}
            onOrbStateChange={setOrbState}
          />
        )}

        {activeView === 'labs' && <LabsView />}

        {activeView === 'memory' && (
          <MemoryTimelineView
            memories={memories}
            projects={projects}
            autoMemoryEnabled={settings.autoMemoryEnabled}
            onToggleAutoMemory={() =>
              void handleUpdateSettings({
                ...settings,
                autoMemoryEnabled: !settings.autoMemoryEnabled,
              })
            }
            onAddMemory={async (
              content: string,
              category: MemoryCategory,
              projectId?: string | null
            ) => {
              const item: MemoryItem = {
                id: crypto.randomUUID(),
                content,
                category,
                projectId: projectId || null,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              };
              await saveMemory(item);
              setMemories((prev) => [item, ...prev]);
            }}
            onUpdateMemory={async (mem) => {
              await saveMemory(mem);
              setMemories((prev) => prev.map((m) => (m.id === mem.id ? mem : m)));
            }}
            onDeleteMemory={async (id) => {
              await deleteMemory(id);
              setMemories((prev) => prev.filter((m) => m.id !== id));
            }}
            onClearAllMemories={async () => {
              for (const m of memories) {
                await deleteMemory(m.id);
              }
              setMemories([]);
            }}
          />
        )}

        {activeView === 'projects' && (
          <ProjectsView
            projects={projects}
            chats={chats}
            activeProjectId={activeProjectId}
            onSelectProject={(id) => setActiveProjectId(id)}
            onCreateProject={async (name, description, instructions) => {
              const p: ProjectItem = {
                id: crypto.randomUUID(),
                name,
                description,
                instructions,
                archived: false,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              };
              await saveProject(p);
              setProjects((prev) => [p, ...prev]);
              setActiveProjectId(p.id);
            }}
            onUpdateProject={async (p) => {
              await saveProject(p);
              setProjects((prev) => prev.map((x) => (x.id === p.id ? p : x)));
            }}
            onDeleteProject={async (id) => {
              await deleteProject(id);
              setProjects((prev) => prev.filter((x) => x.id !== id));
              if (activeProjectId === id) setActiveProjectId(null);
            }}
            onStartChatInProject={(projectId) => {
              handleNewChat(projectId);
            }}
          />
        )}

        {activeView === 'files' && (
          <FilesView
            files={files}
            onDeleteFile={async (id) => {
              await deleteFileItem(id);
              setFiles((prev) => prev.filter((f) => f.id !== id));
            }}
            onAnalyzeFileInChat={(file) => {
              handleNewChat();
              setAttachments([file]);
              setInputText(`Analysiere die Datei "${file.name}" strukturiert.`);
            }}
          />
        )}

        {activeView === 'search' && (
          <SearchView
            chats={chats}
            messages={allMessages}
            projects={projects}
            memories={memories}
            files={files}
            onOpenChat={(id) => void handleSelectChat(id)}
            onOpenProject={(id) => {
              setActiveProjectId(id);
              setActiveView('projects');
            }}
          />
        )}

        {activeView === 'about' && <AboutView settings={settings} />}

        {/* Toast feedback */}
        {toastMsg && (
          <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-white/10 bg-[#0d1320] px-4 py-2.5 text-xs text-white shadow-xl">
            {toastMsg}
          </div>
        )}
      </div>

      {/* Real-Time Gemini Live Voice Overlay */}
      {voiceOpen && (
        <VoiceModeOverlay
          settings={settings}
          scienceDomain={scienceDomain}
          activeProject={activeProject}
          memories={scopedMemories}
          onClose={(transcripts) => void handleVoiceClose(transcripts)}
        />
      )}

      {/* Comprehensive Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          memoryCount={memories.length}
          chatCount={chats.length}
          onUpdate={(next) => void handleUpdateSettings(next)}
          onClose={() => setSettingsOpen(false)}
          onOpenMemoryTimeline={() => setActiveView('memory')}
          onExportBackup={async () => {
            const json = await exportFullBackup();
            const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `scrip-backup-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(url);
          }}
          onClearAllData={async () => {
            await clearAllUserData();
            setChats([]);
            setAllMessages([]);
            setActiveMessages([]);
            setMemories([]);
            setProjects([]);
            setFiles([]);
            setReports([]);
            setActiveChatId(null);
            setActiveProjectId(null);
            showToast('Alle lokalen Daten wurden gelöscht.');
          }}
        />
      )}
    </div>
  );
}
