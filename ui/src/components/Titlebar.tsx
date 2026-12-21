import { useRef } from 'react';
import { motion } from 'framer-motion';
import { AudioLines, Globe, Minus, Settings2, Square, Copy, X } from 'lucide-react';
import { sendIpc } from '../lib/ipc';

interface TitlebarProps {
  tab: 0 | 1;
  onTab: (n: 0 | 1) => void;
  onOpenSettings: () => void;
  isMaximized: boolean;
  t: (k: string) => string;
}

export function Titlebar({ tab, onTab, onOpenSettings, isMaximized, t }: TitlebarProps) {
  const originRef = useRef<[number, number] | null>(null);

  return (
    <header
      onPointerDown={(e) => {
        if (e.button === 0 && !(e.target as HTMLElement).closest('button,nav')) {
          originRef.current = [e.screenX, e.screenY];
        }
      }}
      onPointerMove={(e) => {
        if (!e.buttons) {
          originRef.current = null;
          return;
        }
        if (originRef.current && Math.hypot(e.screenX - originRef.current[0], e.screenY - originRef.current[1]) > 4) {
          originRef.current = null;
          sendIpc('drag');
        }
      }}
      onPointerUp={() => {
        originRef.current = null;
      }}
      onDoubleClick={(e) => {
        if (!(e.target as HTMLElement).closest('button,nav')) sendIpc('maximize');
      }}
      className="relative z-30 shrink-0 border-b border-black/[0.075] bg-white/75 backdrop-blur-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-y-2 px-3 sm:px-5 min-h-[58px] py-1.5 sm:py-0">
        {/* Brand */}
        <div className="flex items-center gap-2.5 pointer-events-none">
          <div className="grid h-8 w-8 place-items-center rounded-[10px] bg-[#0e1015] shadow-[0_2px_8px_rgba(14,16,21,0.22)]">
            <svg viewBox="0 0 28 24" className="h-4.5 w-4.5" aria-hidden="true">
              <path
                d="M3 4l11 16L25 4"
                fill="none"
                stroke="#ffffff"
                strokeWidth="3.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M10.5 4L14 9.2 17.5 4"
                fill="none"
                stroke="#ff572c"
                strokeWidth="2.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <span className="text-[18px] font-bold tracking-[-0.03em] text-[#0f1116]">Veyra</span>
        </div>

        {/* Center Spring-Morphed Segmented Control */}
        <nav
          aria-label="Veyra"
          className="order-3 sm:order-2 flex w-full sm:w-auto items-center rounded-full bg-black/[0.055] p-1 border border-black/[0.06] shadow-[inset_0_1px_2px_rgba(0,0,0,0.06)]"
        >
          {[
            { id: 0 as const, label: 'Access', Icon: Globe },
            { id: 1 as const, label: 'Sound', Icon: AudioLines }
          ].map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTab(id)}
                className={`relative flex-1 sm:flex-none flex items-center justify-center gap-2 rounded-full px-5 py-1.5 text-[13.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'text-[#0f1116]' : 'text-[#4f5766] hover:text-[#0f1116]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="veyra-tab-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-white shadow-[0_2px_8px_rgba(15,17,22,0.10),0_1px_2px_rgba(15,17,22,0.06)]"
                  />
                )}
                <Icon className="relative z-10 h-4 w-4" strokeWidth={2} />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Settings + Frameless Window Controls */}
        <div className="order-2 sm:order-3 flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenSettings}
            title={t('Ayarlar')}
            aria-label={t('Ayarlar')}
            className="grid h-8 w-8 place-items-center rounded-lg text-[#454c5a] hover:bg-black/[0.06] hover:text-[#0f1116] transition-colors cursor-pointer"
          >
            <Settings2 className="h-[17px] w-[17px]" strokeWidth={1.8} />
          </button>
          <div className="mx-1 h-4 w-px bg-black/10" aria-hidden="true" />
          <button
            type="button"
            onClick={() => sendIpc('minimize')}
            title={t('Simge durumuna küçült')}
            aria-label={t('Simge durumuna küçült')}
            className="grid h-8 w-8 place-items-center rounded-lg text-[#454c5a] hover:bg-black/[0.06] hover:text-[#0f1116] transition-colors cursor-pointer"
          >
            <Minus className="h-[15px] w-[15px]" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            id="max-btn"
            onClick={() => sendIpc('maximize')}
            title={isMaximized ? t('Geri yükle') : t('Büyüt')}
            aria-label={isMaximized ? t('Geri yükle') : t('Büyüt')}
            className="grid h-8 w-8 place-items-center rounded-lg text-[#454c5a] hover:bg-black/[0.06] hover:text-[#0f1116] transition-colors cursor-pointer"
          >
            {isMaximized ? (
              <Copy className="h-[13px] w-[13px] -scale-x-100" strokeWidth={1.8} />
            ) : (
              <Square className="h-[12.5px] w-[12.5px]" strokeWidth={1.8} />
            )}
          </button>
          <button
            type="button"
            onClick={() => sendIpc('close')}
            title={t('Sistem tepsisine gizle')}
            aria-label={t('Sistem tepsisine gizle')}
            className="grid h-8 w-8 place-items-center rounded-lg text-[#454c5a] hover:bg-[#dc2626] hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-[16px] w-[16px]" strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </header>
  );
}
