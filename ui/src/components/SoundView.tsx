import { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Headphones,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Sliders,
  Wrench
} from 'lucide-react';
import type { ModeEntry, VeyraPayload } from '../lib/types';
import { formatNum, formatPct, GROUP_ORDER, groupTitle, localizeMode } from '../lib/i18n';
import { sendAudio, sendIpc } from '../lib/ipc';
import { SpotlightCard } from './SpotlightCard';
import { SpringSwitch } from './SpringSwitch';
import { RotaryKnob } from './RotaryKnob';

interface SoundViewProps {
  data: VeyraPayload;
  bands: number[];
  dirty: boolean;
  taskRepair: boolean;
  t: (k: string) => string;
  onBandChange: (index: number, value: number) => void;
  onResetBands: () => void;
  onStartEngine: () => void;
  onOpenSave: () => void;
  onLevelPreview: (key: 'volume' | 'intensity', val: number) => void;
  onLevelCommit: (key: 'volume' | 'intensity', val: number) => void;
}

const FREQS = ['31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];

function buildCurvePath(bands: number[]) {
  if (!bands.length) return '';
  let d = `M 0 ${120 - bands[0] * 10}`;
  bands.forEach((v, i) => {
    const x = 50 + i * 100;
    const y = 120 - v * 10;
    if (i === 0) d += ` L ${x} ${y}`;
    else d += ` C ${x - 50} ${120 - bands[i - 1] * 10} ${x - 50} ${y} ${x} ${y}`;
  });
  d += ' H 1000';
  return d;
}

export function SoundView({
  data,
  bands,
  dirty,
  taskRepair,
  t,
  onBandChange,
  onResetBands,
  onStartEngine,
  onOpenSave,
  onLevelPreview,
  onLevelCommit
}: SoundViewProps) {
  const [query, setQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const [activeBand, setActiveBand] = useState<number | null>(null);
  const [bypassHeld, setBypassHeld] = useState(false);
  const plotRef = useRef<HTMLDivElement | null>(null);

  const modes = useMemo(
    () => data.modes.map((m) => localizeMode(m, data.lang)),
    [data.modes, data.lang]
  );

  const currentMode = useMemo(
    () => modes.find((m) => m.id === data.sound.mode) ?? modes[0],
    [modes, data.sound.mode]
  );

  const availableGroups = useMemo(() => {
    const present = new Set(modes.map((m) => m.group));
    return GROUP_ORDER.filter((g) => present.has(g));
  }, [modes]);

  const filteredModes = useMemo(() => {
    const q = query.toLocaleLowerCase(data.lang).trim();
    return modes
      .filter((m) => (selectedGroup === 'all' ? true : m.group === selectedGroup))
      .filter((m) => (!q ? true : m.name.toLocaleLowerCase(data.lang).includes(q)))
      .sort((a, b) => GROUP_ORDER.indexOf(a.group as (typeof GROUP_ORDER)[number]) - GROUP_ORDER.indexOf(b.group as (typeof GROUP_ORDER)[number]));
  }, [modes, query, selectedGroup, data.lang]);

  const grouped = useMemo(() => {
    const map: { group: string; items: ModeEntry[] }[] = [];
    for (const m of filteredModes) {
      const last = map[map.length - 1];
      if (!last || last.group !== m.group) map.push({ group: m.group, items: [m] });
      else last.items.push(m);
    }
    return map;
  }, [filteredModes]);

  const setup = data.setup;
  const readyState = data.ready && !taskRepair;
  const engineLabel = setup
    ? setup.running
      ? t('İlerlemeyi gör')
      : t('Sonucu gör')
    : taskRepair
      ? t('Cihaza kur')
      : data.ready
        ? t('Motoru denetle')
        : t('Motoru kur');

  const statusText = taskRepair
    ? t('Bu çıkışa bağlı değil.')
    : data.ready
      ? data.sound.enabled
        ? `${t('Efektler açık')} · ${currentMode?.name ?? ''}`
        : t('Profili duymak için Efektler’i aç.')
      : t('Profilleri düzenleyebilirsin. Dinlemek için motoru kur.');

  const curveD = buildCurvePath(bands);
  const areaD = curveD ? `${curveD} V 120 H 0 Z` : '';
  const liveActive = data.sound.enabled && !bypassHeld && data.ready;

  // Direct vertical pointer drag anywhere inside a band column
  const handleBandPointer = (idx: number, clientY: number) => {
    const el = plotRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rel = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(rect.height, 1)));
    const db = Math.round(((0.5 - rel) * 24) * 2) / 2;
    onBandChange(idx, Math.max(-12, Math.min(12, db)));
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto flex h-full w-full max-w-[1340px] flex-col gap-3.5 px-4 py-3.5 sm:px-6 sm:py-4 overflow-y-auto lg:overflow-hidden"
    >
      {/* Top Transport Bar */}
      <div className="ceramic rounded-[18px] px-4 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h2 className="text-[19px] font-bold tracking-[-0.02em] text-[#0f1116] leading-tight">
            {t('Ses stüdyosu')}
          </h2>
          <p id="msg" className="text-[12.5px] font-medium text-[#4f5766] truncate mt-0.5">
            {statusText}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            id="install"
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={onStartEngine}
            data-ready={String(readyState)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              readyState
                ? 'bg-[#f4f5f7] border border-black/[0.10] text-[#0f1116] hover:bg-[#e8eaef]'
                : 'bg-[#e63d12] border border-[#c9320c] text-white hover:bg-[#c9320c]'
            }`}
          >
            {readyState ? (
              <CheckCircle2 className="h-4 w-4 text-[#047857]" />
            ) : taskRepair ? (
              <ShieldAlert className="h-4 w-4" />
            ) : (
              <Wrench className="h-4 w-4" />
            )}
            <span>{engineLabel}</span>
          </motion.button>

          <button
            type="button"
            onClick={() => sendIpc('devices')}
            title={t('Windows ses ayarları')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-black/[0.12] px-3.5 py-2 text-[13px] font-semibold text-[#0f1116] hover:bg-[#f4f5f7] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Headphones className="h-4 w-4 text-[#454c5a]" />
            <span>{t('Ses çıkışı')}</span>
          </button>

          <div className="flex items-center gap-2.5 rounded-xl bg-[#f4f5f7] border border-black/[0.08] px-3 py-1.5">
            <span className="text-[13px] font-semibold text-[#0f1116] whitespace-nowrap">
              {t('Efektler')}
            </span>
            <SpringSwitch
              id="enable"
              checked={data.sound.enabled}
              disabled={!data.ready}
              accent="emerald"
              ariaLabel={t('Efektler')}
              onToggle={() => sendAudio({ enabled: !data.sound.enabled })}
            />
          </div>
        </div>
      </div>

      {/* Main Studio Grid */}
      <div className="flex flex-col gap-3.5 shrink-0 lg:shrink lg:grid lg:flex-1 lg:min-h-0 lg:grid-cols-[276px_minmax(0,1fr)]">
        {/* Preset Catalog Sidebar */}
        <SpotlightCard
          className="ceramic-strong rounded-[20px] shrink-0 lg:shrink lg:min-h-0 order-2 lg:order-1 overflow-hidden"
          innerClassName="flex flex-col min-h-0"
          spotColor="rgba(15, 17, 22, 0.03)"
        >
          <div className="flex flex-col h-full min-h-0">
            <div className="px-4 pt-3.5 pb-2.5 border-b border-black/[0.06] shrink-0">
              <div className="flex items-baseline justify-between mb-2.5">
                <span className="text-[12px] font-bold uppercase tracking-[0.07em] text-[#4f5766]">
                  {t('Profiller')}
                </span>
                <span id="count" className="font-mono-tech text-[12px] font-semibold text-[#0f1116]">
                  {filteredModes.length ? formatNum(data.lang, filteredModes.length) : t('Yok')}
                </span>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#5a6270]" />
                <input
                  id="filter"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('Profil ara')}
                  aria-label={t('Profil ara')}
                  className="w-full rounded-lg bg-[#f4f5f7] border border-black/[0.08] py-1.5 pl-8 pr-3 text-[13px] text-[#0f1116] placeholder:text-[#5a6270] focus:bg-white focus:border-[#0f1116]/30 transition-colors"
                />
              </div>

              {/* Group filter chips */}
              <div className="no-scrollbar mt-2.5 flex items-center gap-1 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedGroup('all')}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-colors cursor-pointer ${
                    selectedGroup === 'all'
                      ? 'bg-[#0e1015] text-white'
                      : 'bg-black/[0.045] text-[#454c5a] hover:bg-black/[0.08]'
                  }`}
                >
                  {formatNum(data.lang, modes.length)}
                </button>
                {availableGroups.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setSelectedGroup(g)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      selectedGroup === g
                        ? 'bg-[#0e1015] text-white'
                        : 'bg-black/[0.045] text-[#454c5a] hover:bg-black/[0.08]'
                    }`}
                  >
                    {groupTitle(g, data.lang)}
                  </button>
                ))}
              </div>
            </div>

            <div id="modes" className="flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-2.5 max-h-[300px] lg:max-h-none">
              {grouped.map(({ group, items }) => (
                <div key={group}>
                  <h3 className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5a6270]">
                    {groupTitle(group, data.lang)}
                  </h3>
                  <div className="space-y-0.5">
                    {items.map((m) => {
                      const active = m.id === data.sound.mode;
                      const spark = m.bands
                        .map((n, i) => `${i ? 'L' : 'M'}${i * 5} ${10 - n * 0.72}`)
                        .join(' ');
                      return (
                        <button
                          key={m.id}
                          type="button"
                          title={m.desc}
                          onClick={() => {
                            if (!active) sendAudio({ mode: m.id });
                          }}
                          className={`relative flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[13.5px] transition-colors cursor-pointer ${
                            active
                              ? 'text-white font-semibold'
                              : 'text-[#0f1116] font-medium hover:bg-black/[0.045]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="veyra-mode-active"
                              transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                              className="absolute inset-0 rounded-xl bg-[#0e1015] shadow-[0_4px_12px_-4px_rgba(14,16,21,0.45)]"
                            />
                          )}
                          <span className="relative z-10 truncate">{m.name}</span>
                          <svg
                            viewBox="0 0 45 20"
                            className={`relative z-10 h-[16px] w-[42px] shrink-0 ${
                              active ? 'text-[#ff6a42]' : 'text-[#6c7586]'
                            }`}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                            aria-hidden="true"
                          >
                            <path d={spark} />
                          </svg>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </SpotlightCard>

        {/* Right OLED Mastering Console */}
        <div className="ceramic-strong rounded-[20px] p-4 sm:p-6 flex flex-col gap-4 shrink-0 lg:shrink min-w-0 lg:min-h-0 order-1 lg:order-2">
          {/* Profile Title Row */}
          <div className="flex items-start justify-between gap-4 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h2
                  id="profile"
                  className="text-[clamp(22px,2.5vw,30px)] font-bold tracking-[-0.025em] text-[#0f1116] truncate leading-tight"
                >
                  {currentMode?.name ?? ''}
                </h2>
                {dirty && (
                  <span className="shrink-0 rounded-md bg-[#fff1ed] border border-[#e63d12]/25 px-1.5 py-0.5 font-mono-tech text-[10.5px] font-semibold text-[#c8330d]">
                    EQ*
                  </span>
                )}
              </div>
              <p id="description" className="text-[13px] text-[#4f5766] mt-0.5 line-clamp-2">
                {currentMode?.desc || t('Özel ses profili')}
              </p>
            </div>

            <button
              id="resetBtn"
              type="button"
              disabled={!dirty}
              onClick={onResetBands}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-black/[0.12] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#0f1116] hover:bg-[#f4f5f7] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t('Geri al')}</span>
            </button>
          </div>

          {/* Recessed OLED 10-Band Interactive EQ Bay */}
          <div className="oled-bay relative h-[240px] sm:h-[265px] lg:h-auto lg:flex-1 lg:min-h-[230px] rounded-[18px] overflow-hidden select-none shrink-0 lg:shrink">
            {/* Bypass Dimming Overlay */}
            {bypassHeld && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/50 backdrop-blur-[1px]">
                <span className="rounded-lg border border-white/25 bg-[#0e1015]/90 px-3 py-1 font-mono-tech text-[12px] font-semibold tracking-widest text-white">
                  BYPASS
                </span>
              </div>
            )}

            {/* Left dB Scale */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-[34px] bottom-[34px] w-[42px] pr-2 flex flex-col justify-between text-right font-mono-tech text-[10.5px] text-white/55"
            >
              <span>+12</span>
              <span>+6</span>
              <span className="text-white/80">0</span>
              <span>−6</span>
              <span>−12</span>
            </div>

            {/* Interactive Plot Surface */}
            <div ref={plotRef} id="plot" className="absolute inset-x-[14px] left-[46px] top-[34px] bottom-[34px]">
              {/* Subtle Reactive Spectrum Pillars behind EQ Curve */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-end justify-between gap-[3px] px-1 opacity-25"
              >
                {Array.from({ length: 30 }, (_, k) => {
                  const bandIdx = Math.min(9, Math.floor((k / 30) * 10));
                  const norm = Math.max(0.12, Math.min(1, (bands[bandIdx] + 12) / 24));
                  const heightPct = liveActive ? 18 + norm * 62 : 10 + norm * 24;
                  return (
                    <div
                      key={k}
                      className="flex-1 rounded-t-[2px] transition-all duration-300"
                      style={{
                        height: `${heightPct}%`,
                        background:
                          bands[bandIdx] >= 0
                            ? 'linear-gradient(to top, rgba(255,87,44,0.12), rgba(255,87,44,0.65))'
                            : 'linear-gradient(to top, rgba(148,163,184,0.08), rgba(148,163,184,0.45))'
                      }}
                    />
                  );
                })}
              </div>

              {/* Grid + Cubic Curve SVG */}
              <svg viewBox="0 -3 1000 246" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
                <defs>
                  <linearGradient id="eq-fill-pos" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ff572c" stopOpacity={liveActive ? '0.38' : '0.16'} />
                    <stop offset="100%" stopColor="#ff572c" stopOpacity="0.02" />
                  </linearGradient>
                  <clipPath id="clip-pos">
                    <rect x="0" y="-3" width="1000" height="123" />
                  </clipPath>
                  <clipPath id="clip-neg">
                    <rect x="0" y="120" width="1000" height="123" />
                  </clipPath>
                </defs>

                <path
                  d="M0 0H1000M0 60H1000M0 180H1000M0 240H1000"
                  stroke="rgba(255,255,255,0.07)"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d="M0 120H1000"
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth="1"
                  strokeDasharray="5 6"
                  vectorEffect="non-scaling-stroke"
                />
                {areaD && (
                  <>
                    <path d={areaD} fill="url(#eq-fill-pos)" clipPath="url(#clip-pos)" />
                    <path
                      d={areaD}
                      fill={liveActive ? 'rgba(148,163,184,0.20)' : 'rgba(148,163,184,0.09)'}
                      clipPath="url(#clip-neg)"
                    />
                  </>
                )}
                {curveD && (
                  <path
                    id="curve"
                    d={curveD}
                    fill="none"
                    stroke={liveActive ? '#ff643c' : 'rgba(255,255,255,0.45)'}
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>

              {/* 10 Draggable Band Columns */}
              <div id="eq" className="absolute inset-0 flex">
                {FREQS.map((freq, i) => {
                  const v = bands[i] ?? 0;
                  const topPct = ((120 - v * 10) / 240) * 100;
                  const isActive = activeBand === i;
                  return (
                    <div
                      key={freq}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setActiveBand(i);
                        handleBandPointer(i, e.clientY);
                      }}
                      onPointerMove={(e) => {
                        if (e.buttons !== 1 || activeBand !== i) return;
                        handleBandPointer(i, e.clientY);
                      }}
                      onPointerUp={() => setActiveBand(null)}
                      onPointerCancel={() => setActiveBand(null)}
                      onDoubleClick={() => onBandChange(i, 0)}
                      className="group relative flex-1 h-full cursor-ns-resize"
                    >
                      {/* Vertical rail */}
                      <div
                        className={`pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-px transition-colors ${
                          isActive ? 'bg-white/35' : 'bg-white/[0.06] group-hover:bg-white/18'
                        }`}
                      />

                      {/* dB Readout Top */}
                      <div
                        className={`pointer-events-none absolute left-1/2 -top-[23px] -translate-x-1/2 font-mono-tech text-[9.5px] sm:text-[10.5px] whitespace-nowrap transition-colors ${
                          isActive
                            ? 'text-[#ff7854] font-semibold'
                            : v !== 0
                              ? 'text-white/85'
                              : 'text-white/45'
                        }`}
                      >
                        {v > 0 ? '+' : ''}
                        {formatNum(data.lang, v)}
                      </div>

                      {/* Accessible hidden range for keyboard */}
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={v}
                        aria-label={`${freq} Hz`}
                        onChange={(e) => onBandChange(i, Number(e.target.value))}
                        className="sr-only"
                      />

                      {/* Tactile EQ Node */}
                      <div
                        className={`pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform duration-150 ${
                          isActive
                            ? 'h-4 w-4 scale-125 bg-white ring-4 ring-[#ff572c]/45'
                            : 'h-3.5 w-3.5 bg-[#f8fafc] ring-2 ring-[#0e1015] group-hover:scale-125 group-hover:ring-[#ff572c]/50'
                        }`}
                        style={{ top: `${topPct}%` }}
                      >
                        <div
                          className={`absolute inset-[4px] rounded-full ${
                            liveActive ? 'bg-[#ff572c]' : 'bg-[#64748b]'
                          }`}
                        />
                      </div>

                      {/* Frequency Label Bottom */}
                      <div className="pointer-events-none absolute left-1/2 -bottom-[24px] -translate-x-1/2 font-mono-tech text-[10.5px] text-white/55 whitespace-nowrap">
                        {freq}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Console: Machined Rotary Knobs + Actions */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border border-black/[0.07] bg-[#f7f8fa] px-4 py-3 sm:px-5 shrink-0">
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-5 sm:gap-7">
              <RotaryKnob
                id="volume"
                label={t('Ses düzeyi')}
                value={data.sound.volume}
                max={300}
                defaultValue={100}
                formatted={formatPct(data.lang, data.sound.volume)}
                accent="#ff572c"
                onChange={(v) => onLevelPreview('volume', v)}
                onCommit={(v) => onLevelCommit('volume', v)}
              />
              <RotaryKnob
                id="intensity"
                label={t('Yoğunluk')}
                value={data.sound.intensity}
                max={200}
                defaultValue={100}
                formatted={formatPct(data.lang, data.sound.intensity)}
                accent="#059669"
                onChange={(v) => onLevelPreview('intensity', v)}
                onCommit={(v) => onLevelCommit('intensity', v)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:justify-end">
              <button
                id="compare"
                type="button"
                disabled={!data.sound.enabled}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setBypassHeld(true);
                  sendIpc('bypass', true);
                }}
                onLostPointerCapture={() => {
                  setBypassHeld(false);
                  sendIpc('bypass', false);
                }}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[13px] font-semibold transition-all cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                  bypassHeld
                    ? 'bg-[#e63d12] border-[#c9320c] text-white scale-[0.98]'
                    : 'bg-white border-black/[0.12] text-[#0f1116] hover:bg-[#eef0f3]'
                }`}
              >
                <Sliders className="h-4 w-4" />
                <span>{t('Basılı tut ve karşılaştır')}</span>
              </button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={onOpenSave}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0e1015] px-4 py-2.5 text-[13px] font-semibold text-white shadow-[0_6px_16px_-6px_rgba(14,16,21,0.5)] hover:bg-[#1e232e] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>{t('Profil kaydet')}</span>
              </motion.button>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
