import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import type { VeyraPayload } from './lib/types';
import { translate } from './lib/i18n';
import { sendAudio, sendIpc } from './lib/ipc';
import { AcousticShader } from './components/AcousticShader';
import { Titlebar } from './components/Titlebar';
import { AccessView } from './components/AccessView';
import { SoundView } from './components/SoundView';
import { EngineDialog, SaveDialog, SettingsDialog } from './components/Dialogs';

const RESIZE_DIRS = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const;

export function App() {
  const [data, setData] = useState<VeyraPayload | null>(null);
  const [tab, setTab] = useState<0 | 1>(0);
  const [isMaximized, setIsMaximized] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [engineOpen, setEngineOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [bands, setBands] = useState<number[]>(Array(10).fill(0));
  const [dirty, setDirty] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [taskRepair, setTaskRepair] = useState(false);

  const firstRef = useRef(true);
  const prevModeRef = useRef('');
  const prevErrRef = useRef('');
  const taskRunningRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const dataRef = useRef<VeyraPayload | null>(null);
  const tabRef = useRef<0 | 1>(0);
  const bandsRef = useRef<number[]>(bands);
  const dirtyRef = useRef(dirty);
  const saveNameRef = useRef(saveName);
  const engineOpenRef = useRef(engineOpen);

  dataRef.current = data;
  tabRef.current = tab;
  bandsRef.current = bands;
  dirtyRef.current = dirty;
  saveNameRef.current = saveName;
  engineOpenRef.current = engineOpen;

  const lang = data?.lang ?? 'tr';
  const t = useCallback((key: string) => translate(lang, key), [lang]);

  const showToast = useCallback((rawMessage: string) => {
    const curLang = dataRef.current?.lang ?? 'tr';
    setSettingsOpen(false);
    setToast(translate(curLang, rawMessage));
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  const remember = useCallback(
    (nextTab = tabRef.current, nextBands = bandsRef.current, nextDirty = dirtyRef.current, nextName = saveNameRef.current) => {
      sendIpc('session', {
        tab: nextTab,
        mode: dataRef.current?.sound.mode,
        bands: nextDirty ? nextBands : null,
        name: nextName
      });
    },
    []
  );

  // Register native WebView2 bridge callbacks
  useEffect(() => {
    window.notice = (msg: string) => showToast(msg);
    window.maximized = (m: boolean) => {
      const flag = !!m;
      setIsMaximized(flag);
      document.body.dataset.max = String(flag);
    };
    window.render = (d: VeyraPayload) => {
      document.documentElement.lang = d.lang;
      document.body.classList.toggle('quiet', !!d.prefs.quiet);
      document.body.classList.toggle('on', d.port > 0);
      document.body.classList.toggle('busy', !!d.busy);

      if (d.error && prevErrRef.current !== d.error) showToast(d.error);
      prevErrRef.current = d.error;

      if (d.setup) {
        const wasRunning = taskRunningRef.current;
        taskRunningRef.current = d.setup.running;
        if (!d.setup.running) setTaskRepair(d.setup.code === 14);
        if (wasRunning && !d.setup.running && !engineOpenRef.current) {
          const ok = d.setup.code === 0;
          const reboot = d.setup.code === 3010;
          const titleKey = ok
            ? d.setup.verify
              ? 'Denetim tamamlandı'
              : 'Ses motoru hazır'
            : reboot
              ? 'Yeniden başlatma gerekiyor'
              : d.setup.verify
                ? 'Denetim tamamlanamadı'
                : 'Kurulum tamamlanamadı';
          showToast(titleKey);
        }
      } else {
        taskRunningRef.current = false;
        if (engineOpenRef.current) setEngineOpen(false);
      }

      if (prevModeRef.current !== d.sound.mode) {
        prevModeRef.current = d.sound.mode;
        setDirty(false);
        setBands([...d.detail.bands]);
      }

      setData(d);

      if (firstRef.current) {
        firstRef.current = false;
        const mem = d.session;
        if (mem?.mode === d.sound.mode && mem.bands?.length === 10) {
          setBands([...mem.bands]);
          setDirty(true);
        }
        if (mem?.name) setSaveName(mem.name);
        if (mem?.tab) setTab(1);
        sendIpc('painted');
      }
    };

    sendIpc('ready');

    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
    };
  }, [showToast]);

  // Escape key closes open dialogs cleanly
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (saveOpen) setSaveOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (engineOpen && !taskRunningRef.current) {
          setEngineOpen(false);
          sendIpc('dismiss');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saveOpen, settingsOpen, engineOpen]);

  const switchTab = (next: 0 | 1) => {
    setTab(next);
    remember(next);
  };

  const schedulePreview = (nextBands: number[]) => {
    if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
    previewTimerRef.current = window.setTimeout(() => {
      const d = dataRef.current;
      if (d && d.ready && d.sound.enabled) {
        sendIpc('preview', { ...d.detail, bands: nextBands });
      }
    }, 55);
  };

  const handleBandChange = (index: number, value: number) => {
    const next = [...bandsRef.current];
    next[index] = value;
    setBands(next);
    setDirty(true);
    remember(tabRef.current, next, true);
    schedulePreview(next);
  };

  const handleResetBands = () => {
    if (!data) return;
    const base = [...data.detail.bands];
    setBands(base);
    setDirty(false);
    remember(tabRef.current, base, false);
    sendIpc('preview', null);
  };

  const handleLevelPreview = (key: 'volume' | 'intensity', val: number) => {
    setData((cur) => (cur ? { ...cur, sound: { ...cur.sound, [key]: val } } : cur));
  };

  const handleLevelCommit = (key: 'volume' | 'intensity', val: number) => {
    sendAudio({ [key]: val });
    if (dirtyRef.current) schedulePreview(bandsRef.current);
  };

  const handleStartEngine = () => {
    if (!data) return;
    if (taskRunningRef.current || data.setup) {
      setEngineOpen(true);
      return;
    }
    const verify = data.ready && !taskRepair;
    taskRunningRef.current = true;
    setEngineOpen(true);
    sendIpc(verify ? 'verify' : 'install');
  };

  const handleEngineAction = () => {
    setEngineOpen(false);
    if (!taskRunningRef.current) sendIpc('dismiss');
  };

  const handleSaveProfile = () => {
    const trimmed = saveName.trim();
    if (!data || !trimmed) return;
    sendIpc('save', { ...data.detail, id: null, name: trimmed, bands });
    setSaveOpen(false);
    setSaveName('');
  };

  // Compute subtle shader mood and EQ energy
  const shaderMode = useMemo(() => {
    if (!data) return 'access-off' as const;
    if (tab === 1) return 'sound' as const;
    if (data.retry) return 'access-retry' as const;
    if (data.busy) return 'access-busy' as const;
    if (data.port > 0) return 'access-on' as const;
    return 'access-off' as const;
  }, [data, tab]);

  const shaderEnergy = useMemo(() => {
    if (!bands.length) return 0.35;
    const avgAbs = bands.reduce((a, b) => a + Math.abs(b), 0) / bands.length;
    return Math.min(1, avgAbs / 8);
  }, [bands]);

  return (
    <MotionConfig reducedMotion={data?.prefs.quiet ? 'always' : 'user'}>
      <div className="relative flex h-full w-full flex-col overflow-hidden">
        <AcousticShader mode={shaderMode} energy={shaderEnergy} quiet={!!data?.prefs.quiet} />

        {/* Frameless window resize edges */}
        {!isMaximized &&
          RESIZE_DIRS.map((d) => {
            const isCorner = d.length > 1;
            const style: React.CSSProperties = {
              cursor: `${d}-resize`,
              width: /[ew]/.test(d) ? (isCorner ? 10 : 4) : '100%',
              height: /[ns]/.test(d) ? (isCorner ? 10 : 4) : '100%',
              [d.includes('s') ? 'bottom' : 'top']: 0,
              [d.includes('e') ? 'right' : 'left']: 0
            };
            return (
              <div
                key={d}
                className="win-edge"
                style={style}
                onPointerDown={(e) => {
                  if (e.button === 0) {
                    e.preventDefault();
                    sendIpc('resize', d);
                  }
                }}
              />
            );
          })}

        {data && (
          <>
            <Titlebar
              tab={tab}
              onTab={switchTab}
              onOpenSettings={() => setSettingsOpen(true)}
              isMaximized={isMaximized}
              t={t}
            />

            <main className="relative z-10 flex-1 min-h-0 overflow-hidden">
              {tab === 0 ? (
                <AccessView
                  key="access"
                  data={data}
                  t={t}
                  onOpenSettings={() => setSettingsOpen(true)}
                />
              ) : (
                <SoundView
                  key="sound"
                  data={data}
                  bands={bands}
                  dirty={dirty}
                  taskRepair={taskRepair}
                  t={t}
                  onBandChange={handleBandChange}
                  onResetBands={handleResetBands}
                  onStartEngine={handleStartEngine}
                  onOpenSave={() => setSaveOpen(true)}
                  onLevelPreview={handleLevelPreview}
                  onLevelCommit={handleLevelCommit}
                />
              )}
            </main>

            <SettingsDialog
              open={settingsOpen}
              data={data}
              onClose={() => setSettingsOpen(false)}
              t={t}
            />

            <SaveDialog
              open={saveOpen}
              name={saveName}
              bands={bands}
              onNameChange={(val) => {
                setSaveName(val);
                remember(tabRef.current, bandsRef.current, dirtyRef.current, val);
              }}
              onSave={handleSaveProfile}
              onClose={() => setSaveOpen(false)}
              t={t}
            />

            <EngineDialog
              open={engineOpen}
              setup={data.setup}
              lang={data.lang}
              quiet={!!data.prefs.quiet}
              onAction={handleEngineAction}
              t={t}
            />
          </>
        )}

        {/* Toast notification */}
        <AnimatePresence>
          {toast && (
            <motion.div
              id="toast"
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: -14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 460, damping: 32 }}
              className="fixed left-1/2 top-[72px] z-[90] -translate-x-1/2 max-w-[min(520px,calc(100vw-24px))] rounded-xl bg-[#0e1015] px-4 py-2.5 text-[13.5px] font-medium text-white shadow-[0_14px_34px_-10px_rgba(14,16,21,0.55)] border border-white/10"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
