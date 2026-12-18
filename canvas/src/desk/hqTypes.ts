export type StreamId = 'elements' | 'ripple' | 'z0live' | 'limitless' | 'director' | 'fleet';

export interface StreamMeta {
  id: StreamId;
  name: string;
  tagline: string;
  keyRepos: string[];
}

export interface HqThread {
  id: string;
  title: string;
  status: 'running' | 'completed' | 'failed' | 'idle' | 'unknown';
  settled: boolean;
  pinned: boolean;
  model: string;
  updatedAt: string;
  ageMin: number;
  stream: StreamId;
  url: string;
  openPrCount: number;
  prUrls: string[];
  lastPreview: string;
  pulse?: HqAgentPulse;
}

export interface HqHermesSession {
  id: string;
  profile: string;
  title: string;
  live: boolean;
  source: string;
  messageCount: number;
  updatedAt: string;
  ageMin: number;
  stream: StreamId;
  lastAsk: string;
  lastReply: string;
  waitingOnKevin: boolean;
}

export interface HqKanbanCard {
  id: string;
  board: string;
  title: string;
  status: string;
  assignee: string;
  priority: number;
  updatedAt: string;
  ageMin: number;
  stream: StreamId;
  blockKind: string;
  reason: string;
  ownerAction: boolean;
  pulse?: HqAgentPulse;
}

export interface HqKanbanBoardCount {
  slug: string;
  running: number;
  ready: number;
  blocked: number;
  todo: number;
  triage: number;
  done: number;
}

export interface HqPr {
  repo: string;
  number: number;
  title: string;
  url: string;
  isDraft: boolean;
  updatedAt: string;
  ageMin: number;
  stream: StreamId;
  visual?: HqPrVisual;
}

export interface HqService {
  id: string;
  name: string;
  status: 'up' | 'down' | 'unknown';
  detail: string;
  url?: string;
}

export interface HqBoardLink {
  id: string;
  name: string;
  workspaces: number;
  windows: number;
  stream: StreamId;
}

export interface HqCaptureItem {
  line: string;
  target: string;
  stream?: string;
  queuedAt: string;
  result?: string;
}

export interface HqDecidedAction {
  kind: 'pr' | 'kanban' | 'chat' | 'clear';
  title: string;
  why: string;
  stream: StreamId;
  actionLabel: string;
  url?: string;
  taskId?: string;
  board?: string;
  threadId?: string;
  profile?: string;
  sessionId?: string;
}

export interface HqStreamRollup {
  id: StreamId;
  name: string;
  tagline: string;
  running: number;
  waiting: number;
  openPrs: number;
  readyPrs: number;
  blocked: number;
  ready: number;
  threads: number;
  boards: { id: string; name: string }[];
  topItem: string;
}

export interface HqSnapshot {
  v: 1;
  generatedAt: string;
  t3BaseUrl: string;
  t3EnvId: string;
  summary: {
    runningThreads: number;
    runningWorkers: number;
    blockedCards: number;
    ownerBlockedCards: number;
    readyCards: number;
    openPrs: number;
    readyPrs: number;
    waitingChats: number;
    servicesUp: number;
    servicesTotal: number;
    boardsCount: number;
  };
  decidedAction: HqDecidedAction;
  streams: HqStreamRollup[];
  threads: HqThread[];
  hermes: HqHermesSession[];
  kanban: {
    boards: HqKanbanBoardCount[];
    running: HqKanbanCard[];
    blocked: HqKanbanCard[];
    ready: HqKanbanCard[];
  };
  prs: HqPr[];
  prsFreshness: 'live' | 'cached' | 'unknown';
  services: HqService[];
  boards: HqBoardLink[];
  recentCaptures: HqCaptureItem[];
  artifacts?: HqArtifact[];
}

export type CiState = 'pass' | 'fail' | 'pending' | 'none';

export interface HqPrVisual {
  additions: number;
  deletions: number;
  changedFiles: number;
  files: { path: string; additions: number; deletions: number }[];
  ci: CiState;
  reviewDecision: string;
  mergeable: string;
}

export interface HqAgentPulse {
  pulse: string;
  milestones: { label: string; done: boolean }[];
}

export interface HqArtifact {
  id: string;
  kind: 'device' | 'mirror' | 'render' | 'screenshot';
  title: string;
  source: string;
  thumb: string;
  w: number;
  h: number;
  ageMin: number;
  updatedAt: string;
}

export interface TranscriptMessage {
  role: string;
  text: string;
  timestamp: string;
}
