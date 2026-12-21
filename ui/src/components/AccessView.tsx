import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  Check,
  Copy,
  Gamepad2,
  LoaderCircle,
  Laptop,
  Power,
  ShieldCheck,
  SlidersHorizontal,
  Zap
} from 'lucide-react';
import type { VeyraPayload } from '../lib/types';
import { sendIpc } from '../lib/ipc';
import { SpotlightCard } from './SpotlightCard';
import { AnimatedNumber } from './AnimatedNumber';
import { SpringSwitch } from './SpringSwitch';

interface AccessViewProps {
  data: VeyraPayload;
  t: (k: string) => string;
  onOpenSettings: () => void;
}

const DiscordIcon = ({ className = 'h-5 w-5' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path
      fillRule="evenodd"
      d="M5 5L9 4l1 2h4l1-2 4 1q4 6 4 12l-5 3-2-2 2-1Q12 20 6 17l2 1-2 2-5-3Q1 11 5 5M7 12a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 1 0-3.4 0m7 0a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 1 0-3.4 0"
    />
  </svg>
);

export function AccessView({ data, t, onOpenSettings }: AccessViewProps) {
  const [copied, setCopied] = useState(false);
  const on = data.port > 0;
  const busy = data.busy;
  const retrying = data.retry;
  const quiet = !!data.prefs.quiet;

  const heading = retrying
    ? t('Yeniden bağlanılıyor')
    : busy
      ? on
        ? t('Kapatılıyor')
        : t('Bağlanıyor')
      : on
        ? t('Bağlı')
        : t('Bağlantı kapalı');

  const subtitle = retrying
    ? t('İptal etmek için güç düğmesine bas')
    : on
      ? t('Access etkin')
      : t('Bağlanmak için güç düğmesine bas');

  const powerLabel = retrying
    ? t('İptal et')
    : on
      ? t('Bağlantıyı kes')
      : t('Bağlan');

  const summary =
    data.prefs.login && data.prefs.auto
      ? data.prefs.discord
        ? t('Windows açılınca Access bağlanır, ardından Discord açılır.')
        : t('Windows açılınca Access otomatik bağlanır.')
      : data.prefs.auto
        ? t('Veyra’yı açtığında Access otomatik bağlanır.')
        : t('Access bağlantısını sen başlatırsın.');

  const copyAddr = () => {
    if (!on) return;
    navigator.clipboard?.writeText(`127.0.0.1:${data.port}`).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const spotColor = retrying
    ? 'rgba(230, 61, 18, 0.08)'
    : on
      ? 'rgba(5, 150, 105, 0.08)'
      : 'rgba(15, 17, 22, 0.05)';

  const flowItems = [
    { key: 'login' as const, label: t('Windows ile başlat'), Icon: Laptop },
    { key: 'auto' as const, label: t('Access’e bağlan'), Icon: Zap },
    { key: 'discord' as const, label: t('Discord’u aç'), Icon: DiscordIcon }
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto flex h-full w-full max-w-[1260px] flex-col justify-start lg:justify-center gap-4 px-4 py-4 sm:px-6 sm:py-5 overflow-y-auto lg:overflow-hidden"
    >
      <div className="grid shrink-0 grid-cols-1 lg:grid-cols-[minmax(0,1.32fr)_minmax(310px,0.78fr)] gap-4">
        {/* Main Control Bento Card */}
        <SpotlightCard
          spotColor={spotColor}
          className="ceramic-strong rounded-[24px] p-6 sm:p-8 shrink-0"
          innerClassName="flex flex-col justify-between gap-6"
        >
          {/* Hero Row: Sculptural Power Dial + Status + Actions */}
          <div className="flex flex-col sm:flex-row items-center sm:items-center gap-7 sm:gap-9 my-auto py-3">
            {/* Machined Tactile Power Actuator */}
            <div className="relative shrink-0">
              {/* Concentric machined bezel ring */}
              <div
                className={`relative grid h-[156px] w-[156px] place-items-center rounded-full p-2.5 transition-all duration-300 ${
                  retrying
                    ? 'bg-gradient-to-b from-[#ffe4dc] to-[#ffd2c5] shadow-[inset_0_2px_4px_rgba(200,51,13,0.18),0_16px_38px_-14px_rgba(230,61,18,0.45)]'
                    : on
                      ? 'bg-gradient-to-b from-[#d1fae5] to-[#a7f3d0] shadow-[inset_0_2px_4px_rgba(4,120,87,0.18),0_18px_42px_-14px_rgba(5,150,105,0.48)]'
                      : 'bg-gradient-to-b from-[#eceef2] to-[#dfe3ea] shadow-[inset_0_2px_5px_rgba(15,17,22,0.12),0_14px_30px_-14px_rgba(15,17,22,0.18)]'
                }`}
              >
                {/* Rotating busy arc */}
                {busy && (
                  <svg
                    viewBox="0 0 156 156"
                    className={`pointer-events-none absolute inset-0 h-full w-full ${quiet ? '' : 'animate-spin'}`}
                    style={{ animationDuration: '1.15s' }}
                    aria-hidden="true"
                  >
                    <circle
                      cx="78"
                      cy="78"
                      r="74"
                      fill="none"
                      stroke={on ? '#047857' : '#e63d12'}
                      strokeWidth="3"
                      strokeDasharray="110 360"
                      strokeLinecap="round"
                    />
                  </svg>
                )}

                <motion.button
                  id="power"
                  type="button"
                  disabled={busy}
                  whileHover={{ scale: busy ? 1 : 1.03 }}
                  whileTap={{ scale: busy ? 1 : 0.94 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                  onClick={() => sendIpc('toggle')}
                  title={powerLabel}
                  aria-label={powerLabel}
                  aria-pressed={on}
                  className={`relative grid h-full w-full place-items-center rounded-full border transition-all duration-300 cursor-pointer disabled:cursor-default ${
                    retrying
                      ? 'bg-gradient-to-b from-[#ef4b20] to-[#c9320c] border-[#ff8968]/40 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.38),0_10px_24px_-6px_rgba(201,50,12,0.6)]'
                      : on
                        ? 'bg-gradient-to-b from-[#10b981] to-[#047857] border-[#6ee7b7]/45 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_10px_26px_-6px_rgba(4,120,87,0.58)]'
                        : 'bg-gradient-to-b from-[#232731] to-[#0e1015] border-white/15 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.22),0_10px_26px_-6px_rgba(14,16,21,0.45)]'
                  }`}
                >
                  <Power className="h-12 w-12" strokeWidth={1.75} />
                </motion.button>
              </div>
            </div>

            {/* Status & Primary Actions */}
            <div className="flex flex-col items-center sm:items-start text-center sm:text-left min-w-0 flex-1">
              <h1
                id="title"
                className="text-[clamp(34px,4.5vw,56px)] font-bold tracking-[-0.035em] leading-[1.03] text-[#0f1116]"
              >
                {heading}
              </h1>

              <div className="mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <p id="state" aria-live="polite" className="text-[14.5px] font-medium text-[#454c5a]">
                  {subtitle}
                </p>
                {on && (
                  <button
                    type="button"
                    onClick={copyAddr}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#ecfdf5] border border-[#059669]/25 px-2.5 py-0.5 font-mono-tech text-[12px] font-semibold text-[#047857] hover:bg-[#d1fae5] transition-colors cursor-pointer"
                  >
                    <span>127.0.0.1:{data.port}</span>
                    {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3 opacity-70" />}
                  </button>
                )}
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center sm:justify-start gap-2.5 w-full sm:w-auto">
                <motion.button
                  type="button"
                  disabled={busy}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => sendIpc('toggle')}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-[14px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                    retrying
                      ? 'bg-[#c9320c] text-white hover:bg-[#ad2909]'
                      : on
                        ? 'bg-[#0e1015] text-white hover:bg-[#1f2430]'
                        : 'bg-[#047857] text-white hover:bg-[#065f46]'
                  }`}
                >
                  <Power className="h-4 w-4" strokeWidth={2.1} />
                  <span>{powerLabel}</span>
                </motion.button>

                <motion.button
                  id="dc"
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => sendIpc('discord')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-white border border-black/[0.14] px-4 py-2.5 text-[14px] font-semibold text-[#0f1116] shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:bg-[#f5f6f8] hover:border-black/25 transition-colors cursor-pointer"
                >
                  <DiscordIcon className="h-[18px] w-[18px] text-[#0f1116]" />
                  <span>{t('Discord’u aç')}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#5a6270]" />
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  disabled={!on || busy || data.joiningRoblox}
                  title={data.lang === 'tr'
                    ? 'Son oyunun en düşük ping bildiren boş sunucusuna geç. Kişisel ping değişebilir.'
                    : 'Join the open server reporting the lowest ping in your last game. Your latency may differ.'}
                  onClick={() => sendIpc('roblox')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#047857]/20 bg-[#ecfdf5] px-3 py-2.5 text-[14px] font-semibold text-[#047857] hover:bg-[#d1fae5] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {data.joiningRoblox ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Gamepad2 className="h-[18px] w-[18px]" />}
                  {data.joiningRoblox ? (data.lang === 'tr' ? 'Bağlanıyor…' : 'Joining…') : (data.lang === 'tr' ? 'Roblox · Hızlı katıl' : 'Roblox · Quick join')}
                </motion.button>
              </div>
            </div>
          </div>

          {/* Embedded Clean Signal Routing Track */}
          <div className="mt-6 rounded-2xl border border-black/[0.07] bg-[#f7f8fa] p-4">
            <svg viewBox="0 0 600 84" className="w-full h-auto block" aria-hidden="true">
              {/* Base tracks */}
              <path
                d="M96 42 C160 42, 180 42, 240 42 M360 42 C420 42, 440 42, 504 42"
                fill="none"
                stroke="rgba(15,17,22,0.14)"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              {/* Live animated signal pulse path */}
              {(on || busy || retrying) && (
                <path
                  d="M96 42 H504"
                  fill="none"
                  stroke={retrying ? '#e63d12' : busy ? '#d97706' : '#059669'}
                  strokeWidth="2.8"
                  strokeDasharray={retrying ? '4 9' : '10 14'}
                  strokeLinecap="round"
                >
                  {!quiet && (
                    <animate
                      attributeName="stroke-dashoffset"
                      from="48"
                      to="0"
                      dur={busy ? '0.65s' : retrying ? '1.35s' : '1.05s'}
                      repeatCount="indefinite"
                    />
                  )}
                </path>
              )}

              {/* Windows Node */}
              <g transform="translate(8,14)">
                <rect width="88" height="56" rx="14" fill="#ffffff" stroke="rgba(15,17,22,0.12)" strokeWidth="1.2" />
                <g transform="translate(34,11)" fill="none" stroke="#0f1116" strokeWidth="1.5" strokeLinejoin="round">
                  <rect x="0" y="0" width="9" height="8" rx="1" />
                  <rect x="11" y="0" width="9" height="8" rx="1" />
                  <rect x="0" y="10" width="9" height="8" rx="1" />
                  <rect x="11" y="10" width="9" height="8" rx="1" />
                </g>
                <text x="44" y="45" textAnchor="middle" fill="#0f1116" fontSize="11" fontWeight="600">
                  Windows
                </text>
              </g>

              {/* Center Veyra Proxy Hub */}
              <g transform="translate(230,10)">
                <rect
                  width="140"
                  height="64"
                  rx="16"
                  fill={retrying ? '#fff1ed' : on ? '#0e1015' : '#ffffff'}
                  stroke={retrying ? '#e63d12' : on ? '#10b981' : 'rgba(15,17,22,0.18)'}
                  strokeWidth="1.6"
                />
                <text
                  x="70"
                  y="29"
                  textAnchor="middle"
                  fill={on ? '#ffffff' : retrying ? '#c8330d' : '#0f1116'}
                  fontSize="12"
                  fontWeight="700"
                  letterSpacing="0.06em"
                >
                  VEYRA
                </text>
                <text
                  x="70"
                  y="48"
                  textAnchor="middle"
                  fill={on ? '#6ee7b7' : retrying ? '#c8330d' : '#5a6270'}
                  fontSize="11"
                  fontFamily="JetBrains Mono, Consolas, monospace"
                >
                  {on ? `127.0.0.1:${data.port}` : '--'}
                </text>
              </g>

              {/* Discord Node */}
              <g transform="translate(504,14)">
                <rect width="88" height="56" rx="14" fill="#ffffff" stroke="rgba(15,17,22,0.12)" strokeWidth="1.2" />
                <path
                  d="M35 16h18a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-6l-4 3.5-4-3.5h-4a2 2 0 0 1-2-2V18a2 2 0 0 1 2-2z"
                  fill="none"
                  stroke="#0f1116"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <circle cx="40.5" cy="23" r="1.4" fill="#0f1116" />
                <circle cx="47.5" cy="23" r="1.4" fill="#0f1116" />
                <text x="44" y="45" textAnchor="middle" fill="#0f1116" fontSize="11" fontWeight="600">
                  Discord
                </text>
              </g>
            </svg>
          </div>
        </SpotlightCard>

        {/* Right Column: Startup Automation Chain */}
        <SpotlightCard
          className="ceramic-strong rounded-[24px] p-5 sm:p-6 shrink-0"
          innerClassName="flex flex-col justify-between"
          spotColor="rgba(15, 17, 22, 0.035)"
        >
          <div>
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-black/[0.07]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-[18px] w-[18px] text-[#047857]" strokeWidth={2} />
                <h2 className="text-[16px] font-bold tracking-[-0.015em] text-[#0f1116]">
                  {t('Otomasyon')}
                </h2>
              </div>
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12.5px] font-semibold text-[#454c5a] hover:bg-black/[0.05] hover:text-[#0f1116] transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{t('Ayarlar')}</span>
              </button>
            </div>

            <div className="mt-4 flex flex-col">
              {flowItems.map(({ key, label, Icon }, idx) => {
                const enabled = !!data.prefs[key];
                const isLast = idx === flowItems.length - 1;
                return (
                  <div key={key} className="relative flex items-center gap-3.5 py-3.5">
                    {!isLast && (
                      <div
                        aria-hidden="true"
                        className={`absolute left-[18px] top-[52px] h-[calc(100%-24px)] w-[2px] transition-colors duration-300 ${
                          enabled ? 'bg-[#059669]' : 'bg-black/[0.10]'
                        }`}
                      />
                    )}
                    <div
                      className={`relative z-10 grid h-9 w-9 shrink-0 place-items-center rounded-xl border transition-colors duration-200 ${
                        enabled
                          ? 'bg-[#ecfdf5] border-[#059669]/30 text-[#047857]'
                          : 'bg-[#f4f5f7] border-black/[0.08] text-[#5a6270]'
                      }`}
                    >
                      <Icon className="h-[17px] w-[17px]" />
                    </div>
                    <div className="min-w-0 flex-1 text-[14px] font-semibold text-[#0f1116] truncate">
                      {label}
                    </div>
                    <SpringSwitch
                      checked={enabled}
                      accent="emerald"
                      ariaLabel={label}
                      onToggle={() => sendIpc('prefs', key)}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <p className="mt-4 rounded-xl bg-[#f5f6f8] border border-black/[0.06] px-3.5 py-2.5 text-[12.5px] leading-snug text-[#454c5a]">
            {summary}
          </p>
        </SpotlightCard>
      </div>

      {/* Bottom 3-Metric Bento Telemetry Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 shrink-0">
        {[
          { id: 'active', label: t('Etkin'), val: data.stats?.active, Icon: Activity, tone: 'emerald' as const },
          { id: 'total', label: t('Toplam'), val: data.stats?.total, Icon: BarChart3, tone: 'ink' as const },
          {
            id: 'failed',
            label: t('Başarısız'),
            val: data.stats?.failed,
            Icon: AlertCircle,
            tone: (data.stats?.failed || 0) > 0 ? ('coral' as const) : ('ink' as const)
          }
        ].map(({ id, label, val, Icon, tone }) => (
          <SpotlightCard
            key={id}
            className="ceramic rounded-[18px] px-5 py-4 shrink-0"
            innerClassName="flex items-center justify-between gap-3"
          >
            <div>
              <div className="text-[12.5px] font-medium text-[#4f5766]">{label}</div>
              <div
                id={id}
                className={`font-mono-tech mt-1 text-[28px] font-semibold leading-none tracking-tight ${
                  tone === 'coral'
                    ? 'text-[#c8330d]'
                    : tone === 'emerald' && on
                      ? 'text-[#047857]'
                      : 'text-[#0f1116]'
                }`}
              >
                <AnimatedNumber value={val} lang={data.lang} />
              </div>
            </div>
            <div
              className={`grid h-10 w-10 place-items-center rounded-xl border ${
                tone === 'coral'
                  ? 'bg-[#fff1ed] border-[#e63d12]/20 text-[#c8330d]'
                  : tone === 'emerald' && on
                    ? 'bg-[#ecfdf5] border-[#059669]/20 text-[#047857]'
                    : 'bg-[#f4f5f7] border-black/[0.07] text-[#4f5766]'
              }`}
            >
              <Icon className="h-[19px] w-[19px]" strokeWidth={1.9} />
            </div>
          </SpotlightCard>
        ))}
      </div>
    </motion.div>
  );
}
