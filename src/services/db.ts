import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { DEFAULT_SETTINGS } from '../config/models';
import type {
  AttachmentItem,
  ChatMessage,
  ChatSession,
  MemoryItem,
  ProjectItem,
  ResearchReport,
  ScripSettings,
} from '../types/scrip';

interface ScripDB extends DBSchema {
  chats: {
    key: string;
    value: ChatSession;
    indexes: { 'by-updated': number; 'by-project': string };
  };
  messages: {
    key: string;
    value: ChatMessage;
    indexes: { 'by-chat': string; 'by-created': number };
  };
  memories: {
    key: string;
    value: MemoryItem;
    indexes: { 'by-created': number };
  };
  projects: {
    key: string;
    value: ProjectItem;
    indexes: { 'by-updated': number };
  };
  files: {
    key: string;
    value: AttachmentItem;
    indexes: { 'by-created': number };
  };
  reports: {
    key: string;
    value: ResearchReport;
    indexes: { 'by-created': number };
  };
  settings: {
    key: string;
    value: { id: string; value: ScripSettings };
  };
}

let dbPromise: Promise<IDBPDatabase<ScripDB>> | null = null;

function getDB(): Promise<IDBPDatabase<ScripDB>> {
  if (!dbPromise) {
    dbPromise = openDB<ScripDB>('scrip-companion-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('chats')) {
          const chatStore = db.createObjectStore('chats', { keyPath: 'id' });
          chatStore.createIndex('by-updated', 'updatedAt');
          chatStore.createIndex('by-project', 'projectId');
        }
        if (!db.objectStoreNames.contains('messages')) {
          const msgStore = db.createObjectStore('messages', { keyPath: 'id' });
          msgStore.createIndex('by-chat', 'chatId');
          msgStore.createIndex('by-created', 'createdAt');
        }
        if (!db.objectStoreNames.contains('memories')) {
          const memStore = db.createObjectStore('memories', { keyPath: 'id' });
          memStore.createIndex('by-created', 'createdAt');
        }
        if (!db.objectStoreNames.contains('projects')) {
          const projStore = db.createObjectStore('projects', { keyPath: 'id' });
          projStore.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('files')) {
          const fileStore = db.createObjectStore('files', { keyPath: 'id' });
          fileStore.createIndex('by-created', 'createdAt');
        }
        if (!db.objectStoreNames.contains('reports')) {
          const repStore = db.createObjectStore('reports', { keyPath: 'id' });
          repStore.createIndex('by-created', 'createdAt');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

// Settings
export async function loadSettings(): Promise<ScripSettings> {
  const db = await getDB();
  const row = await db.get('settings', 'user_settings');
  return row ? { ...DEFAULT_SETTINGS, ...row.value } : DEFAULT_SETTINGS;
}

export async function saveSettings(settings: ScripSettings): Promise<void> {
  const db = await getDB();
  await db.put('settings', { id: 'user_settings', value: settings });
}

// Chats
export async function listChats(): Promise<ChatSession[]> {
  const db = await getDB();
  const all = await db.getAll('chats');
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveChat(chat: ChatSession): Promise<void> {
  const db = await getDB();
  await db.put('chats', chat);
}

export async function deleteChat(chatId: string): Promise<void> {
  const db = await getDB();
  const msgs = await db.getAllFromIndex('messages', 'by-chat', chatId);
  const tx = db.transaction(['chats', 'messages'], 'readwrite');
  await tx.objectStore('chats').delete(chatId);
  for (const m of msgs) {
    await tx.objectStore('messages').delete(m.id);
  }
  await tx.done;
}

// Messages
export async function listMessages(chatId: string): Promise<ChatMessage[]> {
  const db = await getDB();
  const msgs = await db.getAllFromIndex('messages', 'by-chat', chatId);
  return msgs.sort((a, b) => a.createdAt - b.createdAt);
}

export async function listAllMessages(): Promise<ChatMessage[]> {
  const db = await getDB();
  return db.getAll('messages');
}

export async function saveMessage(msg: ChatMessage): Promise<void> {
  const db = await getDB();
  await db.put('messages', msg);
}

export async function deleteMessage(messageId: string): Promise<void> {
  const db = await getDB();
  await db.delete('messages', messageId);
}

// Memories
export async function listMemories(): Promise<MemoryItem[]> {
  const db = await getDB();
  const all = await db.getAll('memories');
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveMemory(memory: MemoryItem): Promise<void> {
  const db = await getDB();
  await db.put('memories', memory);
}

export async function deleteMemory(memoryId: string): Promise<void> {
  const db = await getDB();
  await db.delete('memories', memoryId);
}

// Projects
export async function listProjects(): Promise<ProjectItem[]> {
  const db = await getDB();
  const all = await db.getAll('projects');
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveProject(project: ProjectItem): Promise<void> {
  const db = await getDB();
  await db.put('projects', project);
}

export async function deleteProject(projectId: string): Promise<void> {
  const db = await getDB();
  await db.delete('projects', projectId);
}

// Files
export async function listFiles(): Promise<AttachmentItem[]> {
  const db = await getDB();
  const all = await db.getAll('files');
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveFileItem(file: AttachmentItem): Promise<void> {
  const db = await getDB();
  await db.put('files', file);
}

export async function deleteFileItem(fileId: string): Promise<void> {
  const db = await getDB();
  await db.delete('files', fileId);
}

// Research Reports
export async function listReports(): Promise<ResearchReport[]> {
  const db = await getDB();
  const all = await db.getAll('reports');
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveReport(report: ResearchReport): Promise<void> {
  const db = await getDB();
  await db.put('reports', report);
}

export async function deleteReport(reportId: string): Promise<void> {
  const db = await getDB();
  await db.delete('reports', reportId);
}

// Wipe all data
export async function clearAllUserData(): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(
    ['chats', 'messages', 'memories', 'projects', 'files', 'reports'],
    'readwrite'
  );
  await Promise.all([
    tx.objectStore('chats').clear(),
    tx.objectStore('messages').clear(),
    tx.objectStore('memories').clear(),
    tx.objectStore('projects').clear(),
    tx.objectStore('files').clear(),
    tx.objectStore('reports').clear(),
  ]);
  await tx.done;
}

// Export all data as JSON
export async function exportFullBackup(): Promise<string> {
  const [chats, messages, memories, projects, files, reports, settings] = await Promise.all([
    listChats(),
    listAllMessages(),
    listMemories(),
    listProjects(),
    listFiles(),
    listReports(),
    loadSettings(),
  ]);
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      application: 'SCRIP',
      chats,
      messages,
      memories,
      projects,
      files: files.map((f) => ({
        ...f,
        base64Data: f.base64Data && f.base64Data.length > 500_000 ? undefined : f.base64Data,
      })),
      reports,
      settings,
    },
    null,
    2
  );
}

export function formatChatAsMarkdown(chat: ChatSession, messages: ChatMessage[]): string {
  const header = `# ${chat.title}\n\nErstellt: ${new Date(chat.createdAt).toLocaleString('de-DE')}\nModus: ${chat.mode} · Fachbereich: ${chat.scienceDomain}\n\n---\n\n`;
  const body = messages
    .map((m) => {
      const role = m.role === 'user' ? 'Benutzer' : 'SCRIP';
      const time = new Date(m.createdAt).toLocaleTimeString('de-DE');
      let out = `### ${role} (${time})\n\n${m.content}`;
      if (m.sources && m.sources.length > 0) {
        out += `\n\n**Quellen:**\n${m.sources.map((s) => `- [${s.title}](${s.uri})`).join('\n')}`;
      }
      return out;
    })
    .join('\n\n---\n\n');
  return header + body;
}

export function formatChatAsTxt(chat: ChatSession, messages: ChatMessage[]): string {
  const header = `${chat.title}\nErstellt: ${new Date(chat.createdAt).toLocaleString('de-DE')}\n========================================\n\n`;
  const body = messages
    .map((m) => {
      const role = m.role === 'user' ? 'BENUTZER' : 'SCRIP';
      return `[${role} · ${new Date(m.createdAt).toLocaleTimeString('de-DE')}]\n${m.content}`;
    })
    .join('\n\n----------------------------------------\n\n');
  return header + body;
}
