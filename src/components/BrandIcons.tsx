import React from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  Box,
  Brain,
  CheckCircle2,
  Clock,
  Cloud,
  Code2,
  Cpu,
  Database,
  FileText,
  Flame,
  Folder,
  Gauge,
  GitBranch,
  GitMerge,
  Globe,
  HardDrive,
  Key,
  Layers,
  LayoutGrid,
  Lock,
  Mail,
  MessageSquare,
  Monitor,
  Network,
  Package,
  Router,
  Search,
  Server,
  Shield,
  Smartphone,
  Terminal,
  User,
  Users,
  Webhook,
  Wifi,
  Workflow,
  Zap,
} from 'lucide-react';

const CUSTOM_BRAND_ICONS: Record<string, (size: number) => React.ReactNode> = {
  netbird: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
      <path d="M4 5.5L13.5 11.5L19.5 7.5L14.5 19.5L10.5 13.5L4 5.5Z" fill="#f97316" />
      <path d="M13.5 11.5L20 6L17.2 13.8L13.5 11.5Z" fill="#fb923c" />
    </svg>
  ),
  orca: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#f4f4f5" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 15c3.5-5.5 9-7.5 14-5.5 1 .4 2 1.2 2.5 2-2.5.3-4.2 1.4-5.5 3-1.4 1.7-3.5 2.5-6.5 2.5-1.8 0-3.2-.7-4.5-2z" />
      <path d="M12 8.8c.5-2 1.6-3.3 3-3.8-.3 1.4-.2 2.7.2 3.8" />
      <circle cx="16.5" cy="11.2" r="0.8" fill="#f4f4f5" />
    </svg>
  ),
  forcas: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#e4e4e7" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4l2.2 3.5L18 6l-1.5 4.2L20 13l-4.5 1.2L14 19l-2-3.5L8 19l1.2-4.8L4 13l3.5-2.8L6 6l3.8 1.5L12 4z" />
    </svg>
  ),
  linux: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#e4e4e7" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3c-2.2 0-3.5 1.7-3.5 4.2 0 1.3.3 2.3.1 3.3-.4 1.6-2.1 3.3-2.1 5.3 0 2.5 2 4.2 5.5 4.2s5.5-1.7 5.5-4.2c0-2-1.7-3.7-2.1-5.3-.2-1 .1-2 .1-3.3C15.5 4.7 14.2 3 12 3z" />
      <circle cx="10.8" cy="6.8" r="0.7" fill="#e4e4e7" />
      <circle cx="13.2" cy="6.8" r="0.7" fill="#e4e4e7" />
      <path d="M10.5 9c.9.6 2.1.6 3 0" />
    </svg>
  ),
  apple: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="#f4f4f5">
      <path d="M16.4 12.6c0-2 1.6-3 1.7-3.1-1-1.4-2.4-1.6-3-1.6-1.2-.1-2.5.8-3.1.8-.6 0-1.6-.8-2.7-.8-1.4 0-2.7.8-3.4 2.1-1.5 2.5-.4 6.3 1 8.4.7 1 1.5 2.2 2.6 2.1 1 0 1.4-.7 2.7-.7 1.3 0 1.6.7 2.7.7 1.1 0 1.8-1 2.5-2 .8-1.1 1.1-2.2 1.1-2.3 0-.1-2.1-.8-2.1-3.6zM14.3 6.5c.6-.7 1-1.7.9-2.7-.9 0-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.6 1 .1 1.9-.5 2.5-1.2z" />
    </svg>
  ),
  docker: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="10" width="4" height="3" />
      <rect x="8" y="10" width="4" height="3" />
      <rect x="13" y="10" width="4" height="3" />
      <rect x="8" y="6" width="4" height="3" />
      <path d="M2 14h18c-.5 4-4 6-9 6-5.5 0-9-2.5-9-6z" />
    </svg>
  ),
  k8s: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#60a5fa" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="12 2 20 7 20 17 12 22 4 17 4 7 12 2" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v7M20 7l-5.5 3.5M20 17l-5.5-3.5M12 22v-7M4 17l5.5-3.5M4 7l5.5 3.5" />
    </svg>
  ),
  codex: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#e4e4e7" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4v8l6 3.5" />
      <path d="M12 12L6 15.5" />
      <path d="M8 6.5l8 11" />
    </svg>
  ),
  claude: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#d97757" strokeWidth="2" strokeLinecap="round">
      <line x1="12" y1="3" x2="12" y2="21" />
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
      <line x1="18.4" y1="5.6" x2="5.6" y2="18.4" />
    </svg>
  ),
  gemini: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="#60a5fa">
      <path d="M12 2c.7 5.2 4.8 9.3 10 10-5.2.7-9.3 4.8-10 10-.7-5.2-4.8-9.3-10-10 5.2-.7 9.3-4.8 10-10z" />
    </svg>
  ),
  opencode: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#f4f4f5" strokeWidth="2.2">
      <rect x="5" y="4" width="14" height="16" rx="2" />
      <rect x="9" y="8" width="6" height="8" rx="1" />
    </svg>
  ),
  kimi: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
      <rect x="4" y="5" width="16" height="14" rx="5" fill="#38bdf8" />
      <circle cx="9.5" cy="11.5" r="1.5" fill="#09090b" />
      <circle cx="14.5" cy="11.5" r="1.5" fill="#09090b" />
    </svg>
  ),
  mcode: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#f43f5e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 14c1.5-6 3-6 4.5 0s3 6 4.5 0 3-6 4.5 0 3 6 4.5 0" />
    </svg>
  ),
  dim: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
      <rect x="3" y="3" width="18" height="18" rx="5" fill="#22c55e" />
      <circle cx="12" cy="12" r="5" stroke="#09090b" strokeWidth="2.2" />
    </svg>
  ),
  deepseek: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#60a5fa" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 13c2-4 6-6 10-5 2 .5 4 2 6 4-2 3-5 5-9 5-3.5 0-5.8-1.6-7-4z" />
      <circle cx="15" cy="11.5" r="1" fill="#60a5fa" />
    </svg>
  ),
  pi: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="#f4f4f5">
      <rect x="5" y="4" width="4" height="16" rx="1" />
      <rect x="11" y="4" width="8" height="4" rx="1" />
      <rect x="11" y="10" width="5" height="4" rx="1" />
      <rect x="15" y="16" width="4" height="4" rx="1" />
    </svg>
  ),
  memory: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="2" strokeLinecap="round">
      <path d="M12 18V6" />
      <path d="M12 18L6 9" />
      <path d="M12 18l6-9" />
      <path d="M12 18L4 14" />
      <path d="M12 18l8-4" />
    </svg>
  ),
};

export const AVAILABLE_ICONS = [
  'netbird', 'orca', 'forcas', 'linux', 'apple', 'docker', 'k8s',
  'codex', 'claude', 'gemini', 'opencode', 'kimi', 'mcode', 'dim', 'deepseek', 'pi', 'memory',
  'bot', 'brain', 'server', 'database', 'hard-drive', 'cloud', 'monitor', 'phone',
  'workflow', 'cpu', 'terminal', 'code', 'shield', 'lock', 'key',
  'zap', 'globe', 'network', 'wifi', 'router', 'layers', 'grid', 'box', 'package',
  'activity', 'flame', 'gauge', 'git-branch', 'git-merge', 'webhook',
  'user', 'users', 'mail', 'message', 'bell', 'file-text', 'folder', 'check-circle', 'alert', 'clock', 'search',
];

export const FlowIcon: React.FC<{ name?: string; size?: number; className?: string }> = ({
  name = 'layers',
  size = 20,
  className = '',
}) => {
  const custom = CUSTOM_BRAND_ICONS[name];
  if (custom) return <span className={`inline-flex items-center justify-center shrink-0 ${className}`}>{custom(size)}</span>;

  const props = { size, strokeWidth: 1.85, className: `shrink-0 ${className}` };
  switch (name) {
    case 'cloud': return <Cloud {...props} />;
    case 'lock': return <Lock {...props} />;
    case 'monitor': return <Monitor {...props} />;
    case 'phone': return <Smartphone {...props} />;
    case 'workflow': return <Workflow {...props} />;
    case 'server': return <Server {...props} />;
    case 'database': return <Database {...props} />;
    case 'hard-drive': return <HardDrive {...props} />;
    case 'grid': return <LayoutGrid {...props} />;
    case 'globe': return <Globe {...props} />;
    case 'cpu': return <Cpu {...props} />;
    case 'terminal': return <Terminal {...props} />;
    case 'code': return <Code2 {...props} />;
    case 'zap': return <Zap {...props} className={`shrink-0 text-amber-400 ${className}`} />;
    case 'shield': return <Shield {...props} className={`shrink-0 text-sky-400 ${className}`} />;
    case 'box': return <Box {...props} />;
    case 'package': return <Package {...props} />;
    case 'activity': return <Activity {...props} />;
    case 'flame': return <Flame {...props} className={`shrink-0 text-orange-400 ${className}`} />;
    case 'gauge': return <Gauge {...props} />;
    case 'git-branch': return <GitBranch {...props} />;
    case 'git-merge': return <GitMerge {...props} />;
    case 'webhook': return <Webhook {...props} />;
    case 'key': return <Key {...props} />;
    case 'bot': return <Bot {...props} />;
    case 'brain': return <Brain {...props} className={`shrink-0 text-violet-400 ${className}`} />;
    case 'network': return <Network {...props} />;
    case 'wifi': return <Wifi {...props} />;
    case 'router': return <Router {...props} />;
    case 'user': return <User {...props} />;
    case 'users': return <Users {...props} />;
    case 'mail': return <Mail {...props} />;
    case 'message': return <MessageSquare {...props} />;
    case 'bell': return <Bell {...props} />;
    case 'file-text': return <FileText {...props} />;
    case 'folder': return <Folder {...props} />;
    case 'check-circle': return <CheckCircle2 {...props} className={`shrink-0 text-emerald-400 ${className}`} />;
    case 'alert': return <AlertTriangle {...props} className={`shrink-0 text-amber-400 ${className}`} />;
    case 'clock': return <Clock {...props} />;
    case 'search': return <Search {...props} />;
    default: return <Layers {...props} />;
  }
};
