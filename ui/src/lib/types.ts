export type LangCode = 'tr' | 'en' | 'zh' | 'es' | 'hi' | 'pt' | 'bn' | 'ru' | 'ja' | 'vi';

export interface ModeEntry {
  id: string;
  name: string;
  desc: string;
  group: string;
  bands: number[];
}

export interface ModeDetail {
  id: string;
  name: string;
  bands: number[];
  fx: Record<string, number>;
  custom: boolean;
  base: string;
}

export interface SetupState {
  running: boolean;
  step: number;
  verify: boolean;
  code?: number;
}

export interface SessionState {
  tab?: number;
  mode?: string;
  bands?: number[] | null;
  name?: string;
}

export interface PrefsState {
  login?: boolean;
  auto?: boolean;
  discord?: boolean;
  quiet?: boolean;
  language?: string;
}

export interface SoundState {
  enabled: boolean;
  volume: number;
  mode: string;
  intensity: number;
  active: { mode: string; by: string; label: string };
  bypass: boolean;
}

export interface StatsState {
  active?: number;
  total?: number;
  failed?: number;
}

export interface VeyraPayload {
  joiningRoblox?: boolean;
  lang: LangCode;
  detected: LangCode;
  setup: SetupState | null;
  session: SessionState | null;
  retry: boolean;
  port: number;
  busy: boolean;
  error: string;
  stats: StatsState;
  prefs: PrefsState;
  sound: SoundState;
  modes: ModeEntry[];
  ready: boolean;
  msg: string;
  detail: ModeDetail;
}

export type CatalogMap = Record<string, Record<string, string>>;

declare global {
  interface Window {
    __VEYRA_CATALOGS__?: CatalogMap;
    ipc?: { postMessage: (msg: string) => void };
    render?: (data: VeyraPayload) => void;
    maximized?: (isMax: boolean) => void;
    notice?: (message: string) => void;
  }
}
