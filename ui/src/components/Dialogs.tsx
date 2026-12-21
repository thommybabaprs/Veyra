import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Check,
  ChevronDown,
  Globe,
  Laptop,
  X,
  Zap
} from 'lucide-react';
import type { LangCode, SetupState, VeyraPayload } from '../lib/types';
import { formatNum, formatPct, LANGUAGES } from '../lib/i18n';
import { sendIpc } from '../lib/ipc';
import { SpringSwitch } from './SpringSwitch';

const DiscordGlyph = ({ className = 'h-4 w-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path
      fillRule="evenodd"
      d="M5 5L9 4l1 2h4l1-2 4 1q4 6 4 12l-5 3-2-2 2-1Q12 20 6 17l2 1-2 2-5-3Q1 11 5 5M7 12a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 1 0-3.4 0m7 0a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 1 0-3.4 0"
    />
  </svg>
);

interface SettingsDialogProps {
  open: boolean;
  data: VeyraPayload;
  onClose: () => void;
  t: (k: string) => string;
}

export function SettingsDialog({ open, data, onClose, t }: SettingsDialogProps) {
  const [langOpen, setLangOpen] = useState(false);

  useEffect(() => {
    if (!open) setLangOpen(false);
  }, [open]);

  const currentLang = LANGUAGES[data.prefs.language as LangCode]
    ? (data.prefs.language as LangCode)
    : 'auto';
  const currentLabel =
    currentLang === 'auto'
      ? `${t('Otomatik')} · ${LANGUAGES[data.detected]}`
      : LANGUAGES[currentLang];

  const summary =
    data.prefs.login && data.prefs.auto
      ? data.prefs.discord
        ? t('Windows açılınca Access bağlanır, ardından Discord açılır.')
        : t('Windows açılınca Access otomatik bağlanır.')
      : data.prefs.auto
        ? t('Veyra’yı açtığında Access otomatik bağlanır.')
        : t('Access bağlantısını sen başlatırsın.');

  const flow = [
    { key: 'login' as const, label: t('Windows ile başlat'), sub: t('Oturum açtığında arka planda başlat.'), Icon: Laptop },
    { key: 'auto' as const, label: t('Access’e bağlan'), sub: t('Veyra açılınca bağlantıyı kur.'), Icon: Zap },
    { key: 'discord' as const, label: t('Discord’u aç'), sub: t('Access hazır olduğunda Discord’u başlat.'), Icon: DiscordGlyph }
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d12]/45 backdrop-blur-sm p-4"
        >
          <motion.div
            id="settings"
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[490px] max-h-[90vh] overflow-y-auto rounded-[24px] bg-white p-6 shadow-[0_32px_80px_-20px_rgba(14,16,21,0.42)] border border-black/10"
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-black/[0.07]">
              <div>
                <h2 className="text-[20px] font-bold tracking-[-0.02em] text-[#0f1116]">
                  {t('Otomasyon')}
                </h2>
                <p id="summary" className="mt-1 text-[13px] text-[#4f5766]">
                  {summary}
                </p>
              </div>
              <button
                type="button"
                aria-label={t('Kapat')}
                onClick={onClose}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#f4f5f7] text-[#454c5a] hover:bg-black/10 hover:text-[#0f1116] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="py-2">
              {flow.map(({ key, label, sub, Icon }, idx) => {
                const enabled = !!data.prefs[key];
                return (
                  <div key={key} className="relative flex items-center gap-3.5 py-3">
                    {idx < flow.length - 1 && (
                      <div
                        aria-hidden="true"
                        className={`absolute left-[19px] top-[52px] h-[calc(100%-26px)] w-[2px] ${
                          enabled ? 'bg-[#059669]' : 'bg-black/10'
                        }`}
                      />
                    )}
                    <div
                      className={`relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${
                        enabled
                          ? 'bg-[#ecfdf5] border-[#059669]/30 text-[#047857]'
                          : 'bg-[#f4f5f7] border-black/[0.08] text-[#4f5766]'
                      }`}
                    >
                      <Icon className="h-[18px] w-[18px]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-semibold text-[#0f1116]">{label}</div>
                      <div className="text-[12.5px] text-[#5a6270] leading-snug">{sub}</div>
                    </div>
                    <SpringSwitch
                      id={key}
                      checked={enabled}
                      accent="emerald"
                      ariaLabel={label}
                      onToggle={() => sendIpc('prefs', key)}
                    />
                  </div>
                );
              })}
            </div>

            <div className="pt-4 mt-1 border-t border-black/[0.07]">
              <div className="text-[11.5px] font-bold uppercase tracking-[0.07em] text-[#5a6270] mb-2">
                {t('Görünüm')}
              </div>

              <div className="flex items-center gap-3.5 py-2.5">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border bg-[#f4f5f7] border-black/[0.08] text-[#4f5766]">
                  <Activity className="h-[18px] w-[18px]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-semibold text-[#0f1116]">
                    {t('Hareketi azalt')}
                  </div>
                  <div className="text-[12.5px] text-[#5a6270] leading-snug">
                    {t('Arka planı ve geçiş animasyonlarını durdur.')}
                  </div>
                </div>
                <SpringSwitch
                  id="quiet"
                  checked={!!data.prefs.quiet}
                  accent="obsidian"
                  ariaLabel={t('Hareketi azalt')}
                  onToggle={() => sendIpc('prefs', 'quiet')}
                />
              </div>

              {/* Custom Language Picker */}
              <div className="mt-2 pt-3 border-t border-black/[0.06] flex items-center justify-between gap-3">
                <span id="langLabel" className="text-[14px] font-semibold text-[#0f1116]">
                  {t('Dil')}
                </span>
                <div className="relative">
                  <button
                    id="language"
                    type="button"
                    aria-expanded={langOpen}
                    onClick={() => setLangOpen((o) => !o)}
                    className="inline-flex items-center gap-2 rounded-xl border border-black/[0.14] bg-[#f7f8fa] px-3.5 py-2 text-[13.5px] font-semibold text-[#0f1116] hover:bg-white transition-colors cursor-pointer"
                  >
                    <Globe className="h-4 w-4 text-[#4f5766]" />
                    <span id="langName">{currentLabel}</span>
                    <ChevronDown
                      className={`h-4 w-4 text-[#4f5766] transition-transform ${langOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  <AnimatePresence>
                    {langOpen && (
                      <motion.div
                        id="langs"
                        role="menu"
                        initial={{ opacity: 0, y: 6, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.97 }}
                        transition={{ duration: 0.14 }}
                        className="absolute right-0 bottom-[calc(100%+8px)] z-50 w-[min(320px,80vw)] grid grid-cols-1 sm:grid-cols-2 gap-1 rounded-2xl border border-black/10 bg-white p-1.5 shadow-[0_20px_50px_-14px_rgba(14,16,21,0.34)]"
                      >
                        <button
                          type="button"
                          role="menuitemradio"
                          aria-checked={currentLang === 'auto'}
                          onClick={() => {
                            setLangOpen(false);
                            if (currentLang !== 'auto') sendIpc('language', 'auto');
                          }}
                          className={`sm:col-span-2 flex items-center gap-2 rounded-xl px-2.5 py-2 text-[13px] font-medium cursor-pointer transition-colors ${
                            currentLang === 'auto'
                              ? 'bg-[#0e1015] text-white'
                              : 'text-[#0f1116] hover:bg-[#f4f5f7]'
                          }`}
                        >
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                              currentLang === 'auto'
                                ? 'bg-[#ff572c] text-white'
                                : 'bg-black/[0.06] text-[#454c5a]'
                            }`}
                          >
                            AU
                          </span>
                          <span className="truncate">
                            {t('Otomatik')} · {LANGUAGES[data.detected]}
                          </span>
                          {currentLang === 'auto' && <Check className="ml-auto h-3.5 w-3.5" />}
                        </button>
                        {(Object.entries(LANGUAGES) as [LangCode, string][]).map(([code, name]) => {
                          const selected = currentLang === code;
                          return (
                            <button
                              key={code}
                              type="button"
                              lang={code}
                              role="menuitemradio"
                              aria-checked={selected}
                              onClick={() => {
                                setLangOpen(false);
                                if (!selected) sendIpc('language', code);
                              }}
                              className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[13px] font-medium cursor-pointer transition-colors ${
                                selected
                                  ? 'bg-[#0e1015] text-white'
                                  : 'text-[#0f1116] hover:bg-[#f4f5f7]'
                              }`}
                            >
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                                  selected
                                    ? 'bg-[#ff572c] text-white'
                                    : 'bg-black/[0.06] text-[#454c5a]'
                                }`}
                              >
                                {code.toUpperCase()}
                              </span>
                              <span className="truncate">{name}</span>
                              {selected && <Check className="ml-auto h-3.5 w-3.5 shrink-0" />}
                            </button>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface SaveDialogProps {
  open: boolean;
  name: string;
  bands: number[];
  onNameChange: (val: string) => void;
  onSave: () => void;
  onClose: () => void;
  t: (k: string) => string;
}

export function SaveDialog({
  open,
  name,
  bands,
  onNameChange,
  onSave,
  onClose,
  t
}: SaveDialogProps) {
  const spark = bands.map((n, i) => `${i ? 'L' : 'M'}${i * 22 + 6} ${26 - n * 1.8}`).join(' ');

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d12]/45 backdrop-blur-sm p-4"
        >
          <motion.div
            id="savebox"
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] rounded-[22px] bg-white p-6 shadow-[0_32px_80px_-20px_rgba(14,16,21,0.42)] border border-black/10"
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-[19px] font-bold tracking-[-0.02em] text-[#0f1116]">
                {t('Yeni ses profili')}
              </h2>
              <button
                type="button"
                aria-label={t('Kapat')}
                onClick={onClose}
                className="grid h-8 w-8 place-items-center rounded-lg bg-[#f4f5f7] text-[#454c5a] hover:bg-black/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="oled-bay rounded-xl p-3 mb-4">
              <svg viewBox="0 0 212 52" className="w-full h-[46px]" aria-hidden="true">
                <path d="M0 26H212" stroke="rgba(255,255,255,0.22)" strokeDasharray="4 4" />
                <path d={spark} fill="none" stroke="#ff643c" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim()) onSave();
              }}
              className="flex gap-2"
            >
              <input
                id="namebox"
                required
                autoFocus
                maxLength={32}
                autoComplete="off"
                value={name}
                onChange={(e) => onNameChange(e.target.value)}
                placeholder={t('Profil adı')}
                className="min-w-0 flex-1 rounded-xl border border-black/[0.14] bg-[#f7f8fa] px-3.5 py-2.5 text-[14px] text-[#0f1116] focus:bg-white focus:border-[#0f1116]/40"
              />
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-[#0e1015] px-4 py-2.5 text-[14px] font-semibold text-white hover:bg-[#1e232e] transition-colors cursor-pointer"
              >
                {t('Kaydet')}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface EngineDialogProps {
  open: boolean;
  setup: SetupState | null;
  lang: string;
  quiet: boolean;
  onAction: () => void;
  t: (k: string) => string;
}

export function EngineDialog({ open, setup, lang, quiet, onAction, t }: EngineDialogProps) {
  const a = setup ?? { running: true, step: 0, verify: false };
  const tr = lang === "tr";
  const labels=tr?['Equalizer APO kontrol ediliyor','Resmî yükleyici indiriliyor','Dosya doğrulanıyor','Kurulumda ses çıkışını seç ve yeniden başlatmayı ertele','Ses profili bağlanıyor']:['Checking Equalizer APO','Downloading Equalizer APO','Verifying installer','Select your output device and restart later','Linking the EQ profile'];
  const issues: Record<number,string>={21:tr?'Equalizer APO indirilemedi.':'Could not download Equalizer APO.',22:tr?'Yükleyici doğrulanamadı.':'Installer verification failed.',23:tr?'Equalizer APO varsayılan klasöre kurulmalı.':'Install Equalizer APO in its default folder.',24:tr?'Yapılandırma yazılamadı. config.txt dosyasını ve izinlerini kontrol et.':'Check config.txt and write permissions.',11:t('Kurulu motor dosyaları paketle eşleşmedi.'),12:t('Ses eklentisi doğrulanamadı.'),13:t('Motor yapılandırması eksik veya yazılamıyor.'),14:t('Motor bu ses çıkışına bağlı değil. Çıkışı kontrol et veya motoru bu aygıt için kur.'),1223:t('Windows yönetici izni alınamadı.'),3010:t('Motor kuruldu. Ses efektlerini kullanmak için Windows’u yeniden başlat.')};
  const ok = a.code === 0;
  const reboot = a.code === 3010;
  const step = a.step || 0;
  const progress = ok || reboot ? 100 : Math.round((step / labels.length) * 100);
  const status = a.running ? 'busy' : ok ? 'ok' : 'warn';

  const title = a.running
    ? a.verify
      ? t('Motor denetleniyor')
      : t('Ses motoru kuruluyor')
    : ok
      ? a.verify
        ? t('Denetim tamamlandı')
        : t('Ses motoru hazır')
      : reboot
        ? t('Yeniden başlatma gerekiyor')
        : a.verify
          ? t('Denetim tamamlanamadı')
          : t('Kurulum tamamlanamadı');

  const desc = a.running
    ? labels[step] ?? labels[0]
    : ok
      ? t('Motor dosyaları ve ses çıkışı bağlantısı hazır.')
      : (a.code !== undefined && issues[a.code]) || `${t('İşlem durdu. Son aşama')}: ${labels[step] ?? ''}.`;

  const barColor = status === 'ok' ? '#10b981' : status === 'warn' ? '#f59e0b' : '#ff572c';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d12]/48 backdrop-blur-sm p-4"
        >
          <motion.div
            id="engine"
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="w-full max-w-[440px] rounded-[24px] bg-white p-6 shadow-[0_32px_80px_-20px_rgba(14,16,21,0.46)] border border-black/10"
          >
            {/* OLED 33-bar stereo meter */}
            <div className="oled-bay rounded-2xl h-[86px] flex items-center justify-center gap-[5px] px-4 mb-5">
              {Array.from({ length: 33 }, (_, j) => {
                const amp = 12 + 54 * Math.exp(-((j - 16) ** 2) / 76) * (0.52 + 0.48 * Math.cos(j * 1.3) ** 2);
                return (
                  <motion.span
                    key={j}
                    style={{ height: amp, backgroundColor: barColor }}
                    animate={
                      status === 'busy' && !quiet
                        ? { scaleY: [0.24, 1, 0.35] }
                        : { scaleY: status === 'ok' ? 0.56 : 0.42 }
                    }
                    transition={
                      status === 'busy' && !quiet
                        ? { duration: 0.85, repeat: Infinity, ease: 'easeInOut', delay: -j * 0.09 }
                        : { duration: 0.3 }
                    }
                    className="w-[4px] rounded-full origin-center"
                  />
                );
              })}
            </div>

            <h2 id="taskTitle" className="text-[20px] font-bold tracking-[-0.02em] text-[#0f1116]">
              {title}
            </h2>
            <p id="taskText" aria-live="polite" className="mt-1.5 text-[13.5px] text-[#4f5766] min-h-[38px]">
              {desc}
            </p>

            <div className="mt-4 flex items-center justify-between font-mono-tech text-[12px] font-semibold text-[#0f1116]">
              <span id="taskStep">
                {ok
                  ? t('Tamamlandı')
                  : reboot
                    ? t('Kuruldu')
                    : a.running
                      ? `${t('Aşama')} ${formatNum(lang, step + 1)} / ${formatNum(lang, labels.length)}`
                      : t('Durduruldu')}
              </span>
              <span id="percent">{formatPct(lang, progress)}</span>
            </div>

            <div
              id="rail"
              role="progressbar"
              aria-label={t('İlerleme')}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#ebedf1]"
            >
              <motion.div
                initial={false}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="h-full rounded-full"
                style={{ backgroundColor: status === 'ok' ? '#059669' : status === 'warn' ? '#d97706' : '#e63d12' }}
              />
            </div>

            <button
              id="taskAction"
              type="button"
              onClick={onAction}
              className="mt-5 w-full rounded-xl bg-[#0e1015] py-2.5 text-[14px] font-semibold text-white hover:bg-[#1e232e] transition-colors cursor-pointer"
            >
              {a.running ? t('Arka planda sürdür') : t('Kapat')}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
