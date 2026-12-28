export interface AIGenLogEntry {
  id: string;
  timestamp: number;
  topic: string;
  extraNotes: string;
  skillId: string;
  skillName: string;
  provider: 'magpie' | 'custom';
  model: string;
  status: 'ok' | 'error' | 'aborted';
  durationMs: number;
  charCount: number;
  nodeCount: number;
  subcanvasCount: number;
  systemPrompt: string;
  userPrompt: string;
  reasoningText: string;
  rawOutput: string;
  errorMessage?: string;
}

const AI_LOGS_KEY = 'flowpic_studio_v1_ai_logs';
const MAX_LOGS = 30;

export function loadAILogs(): AIGenLogEntry[] {
  try {
    const raw = localStorage.getItem(AI_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AIGenLogEntry[]) : [];
  } catch {
    return [];
  }
}

function saveAILogs(logs: AIGenLogEntry[]) {
  try {
    localStorage.setItem(AI_LOGS_KEY, JSON.stringify(logs.slice(0, MAX_LOGS)));
  } catch {
    // Trim oldest entries if localStorage quota is tight
    try {
      localStorage.setItem(AI_LOGS_KEY, JSON.stringify(logs.slice(0, 10)));
    } catch {
      // ignore
    }
  }
}

export function appendAILog(entry: AIGenLogEntry): AIGenLogEntry[] {
  const prev = loadAILogs();
  const next = [entry, ...prev].slice(0, MAX_LOGS);
  saveAILogs(next);
  return next;
}

export function deleteAILog(id: string): AIGenLogEntry[] {
  const next = loadAILogs().filter((l) => l.id !== id);
  saveAILogs(next);
  return next;
}

export function clearAILogs(): AIGenLogEntry[] {
  saveAILogs([]);
  return [];
}
