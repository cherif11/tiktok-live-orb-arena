'use client';

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Eye,
  EyeOff,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  UserPlus,
  Volume2,
  VolumeX,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { formatOrbScore } from '@/lib/game/GameEngine';
import {
  GameSettings,
  GiftConfig,
  PlayerOrb,
  TeamConfig,
  TikTokAdapterMode,
} from '@/types/game';

export interface GiftCounters {
  roses: number;
  hearts: number;
  large: number;
  coins: number;
}

interface ControlPanelProps {
  isOpen: boolean;
  onClose: () => void;
  settings: GameSettings;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onResetArena: () => void;
  onToggleSound: () => void;
  volume: number;
  onVolumeChange: (v: number) => void;
  simSpeed: number;
  onSimSpeedChange: (v: number) => void;
  players: PlayerOrb[];
  selectedPlayerId: string;
  onSelectPlayerId: (id: string) => void;
  teams: TeamConfig[];
  onUpdateTeam: (teamId: string, patch: Partial<TeamConfig>) => void;
  gifts: GiftConfig[];
  onUpdateGift: (giftId: string, patch: Partial<GiftConfig>) => void;
  giftCounters: GiftCounters;
  likesShowProfile: boolean;
  onLikesShowProfileChange: (v: boolean) => void;
  onSendTestGiftRandom: (giftId: string, repeatCount: number) => void;
  onSendCustomGift: (giftId: string, senderName: string, quantity: number) => void;
  onAddPlayer: (params: {
    username: string;
    teamId: string;
    initialScore: number;
    profilePicture?: string;
  }) => void;
  onRemovePlayer: (userId: string) => void;
  onSendTestGift: (userId: string, giftId: string, repeatCount: number) => void;
  onBoostPlayer: (userId: string, scoreAdd: number) => void;
  onToggleShield: (userId: string) => void;
  onToggleSpikes: (userId: string) => void;
  onToggleHalo: (userId: string) => void;
  adapterStatus: { mode: TikTokAdapterMode; connected: boolean; label: string };
  sseConnected: boolean;
  onReconnectSse: () => void;
  cleanMode: boolean;
  onCleanModeChange: (v: boolean) => void;
  wsUrl: string;
  onChangeWsUrl: (url: string) => void;
  onConnectWs: () => void;
  onUseSimulator: () => void;
  fps: number;
}

type PanelTab = 'controls' | 'gifts' | 'teams' | 'live';

export default function ControlPanel({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  onResetArena,
  onToggleSound,
  volume,
  onVolumeChange,
  simSpeed,
  onSimSpeedChange,
  players,
  selectedPlayerId,
  onSelectPlayerId,
  teams,
  onUpdateTeam,
  gifts,
  onUpdateGift,
  giftCounters,
  likesShowProfile,
  onLikesShowProfileChange,
  onSendTestGiftRandom,
  onSendCustomGift,
  onAddPlayer,
  onRemovePlayer,
  onSendTestGift,
  onBoostPlayer,
  onToggleShield,
  onToggleSpikes,
  onToggleHalo,
  adapterStatus,
  sseConnected,
  onReconnectSse,
  cleanMode,
  onCleanModeChange,
  wsUrl,
  onChangeWsUrl,
  onConnectWs,
  onUseSimulator,
  fps,
}: ControlPanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>('controls');
  const [searchQuery, setSearchQuery] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newAvatarUrl, setNewAvatarUrl] = useState('');
  const [newTeamId, setNewTeamId] = useState(teams[0]?.id || 'red');
  const [newScore, setNewScore] = useState('150');
  const [selectedGiftId, setSelectedGiftId] = useState(gifts[0]?.id || 'rose');
  const [giftRepeat, setGiftRepeat] = useState(1);
  const [customGiftId, setCustomGiftId] = useState(gifts[0]?.id || 'rose');
  const [customSender, setCustomSender] = useState('');
  const [customQty, setCustomQty] = useState(1);

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? players.filter(
          (p) =>
            p.username.toLowerCase().includes(q) ||
            p.userId.toLowerCase().includes(q) ||
            p.team.toLowerCase().includes(q)
        )
      : players;
    return list.slice(0, 40);
  }, [players, searchQuery]);

  const selectedPlayer = useMemo(
    () => players.find((p) => p.userId === selectedPlayerId) || players[0] || null,
    [players, selectedPlayerId]
  );

  const handleCreatePlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newUsername.trim() || `player_${Math.floor(100 + Math.random() * 900)}`;
    const parsedScore = Math.max(1, Number(newScore) || 50);
    onAddPlayer({
      username: cleanName,
      teamId: newTeamId,
      initialScore: parsedScore,
      profilePicture: newAvatarUrl.trim() || undefined,
    });
    setNewUsername('');
    setNewAvatarUrl('');
  };

  const handleCustomGift = (e: React.FormEvent) => {
    e.preventDefault();
    onSendCustomGift(customGiftId, customSender.trim() || 'مشاهد', Math.max(1, customQty || 1));
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.aside
          dir="rtl"
          initial={{ opacity: 0, x: 32 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 32 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-y-3 right-3 z-50 w-[min(94vw,410px)] rounded-2xl bg-stone-950/95 backdrop-blur-xl border border-stone-800 shadow-2xl flex flex-col overflow-hidden text-stone-200 select-none"
        >
          {/* Panel Header */}
          <div className="px-4 py-3 border-b border-stone-800/80 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-stone-100 leading-tight">لوحة تحكم البث</h2>
              <p className="text-[11px] text-stone-400 mt-0.5">
                {sseConnected
                  ? 'البث المباشر متصل — الهدايا الحقيقية تصل'
                  : adapterStatus.mode === 'simulator'
                    ? 'وضع الهدايا الوهمية جاهز'
                    : adapterStatus.label}
                {' · '}
                {players.length} كرة · {fps} FPS
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onToggleSound}
                className="px-2.5 py-1.5 rounded-lg border border-stone-800 bg-stone-900 hover:bg-stone-800 text-xs text-stone-300 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                title={settings.soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
              >
                {settings.soundEnabled ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
                <span>{settings.soundEnabled ? 'الصوت يعمل' : 'مكتوم'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق لوحة التحكم"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-900 text-stone-400 hover:bg-stone-800 hover:text-stone-100 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Volume Control Bar */}
          <div className="px-4 py-2.5 border-b border-stone-800/70 flex items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleSound}
              className="text-stone-300 hover:text-amber-300 transition-colors cursor-pointer shrink-0"
              title={settings.soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
            >
              {settings.soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={200}
              step={1}
              value={Math.round(volume * 100)}
              onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
              className="flex-1 accent-amber-400 cursor-pointer"
              aria-label="مستوى الصوت"
            />
            <span className="text-[11px] text-stone-400 w-8 text-left shrink-0 tabular-nums">
              {Math.round(volume * 100)}%
            </span>
          </div>

          {/* Segmented Tabs */}
          <div className="px-3 pt-3 pb-2 border-b border-stone-800/70">
            <div className="grid grid-cols-4 gap-1 p-1 bg-stone-900 rounded-lg border border-stone-800/70">
              {(
                [
                  { id: 'controls', label: 'اللعب', icon: Swords },
                  { id: 'gifts', label: 'الهدايا', icon: Send },
                  { id: 'teams', label: 'الفرق', icon: UserPlus },
                  { id: 'live', label: 'البث', icon: Radio },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`py-1.5 px-1.5 text-[11px] font-medium rounded-md transition-colors flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                      activeTab === tab.id
                        ? 'bg-amber-600 text-stone-950 font-semibold'
                        : 'text-stone-400 hover:text-stone-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Tab Body */}
          <div className="flex-1 overflow-y-auto thin-scrollbar p-4 space-y-5">
            {activeTab === 'controls' && (
              <>
                {/* Playback Controls */}
                <section className="space-y-2.5">
                  <div className="text-xs font-medium text-stone-400">تشغيل الجلسة</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ paused: !settings.paused })}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        settings.paused
                          ? 'bg-emerald-600 text-white'
                          : 'bg-stone-900 border border-stone-800 text-stone-200 hover:bg-stone-800'
                      }`}
                    >
                      {settings.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                      <span>{settings.paused ? 'استئناف' : 'إيقاف مؤقت'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onResetArena}
                      className="py-2 px-3 rounded-lg bg-stone-900 border border-stone-800 hover:bg-stone-800 text-xs font-medium text-stone-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="h-4 w-4" />
                      <span>إعادة تعيين الساحة</span>
                    </button>
                  </div>
                </section>

                {/* Simulated Crowd */}
                <section className="space-y-2.5 pt-3 border-t border-stone-800/70">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-stone-400">الجمهور الوهمي</span>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ autoDemoEnabled: !settings.autoDemoEnabled })}
                      className={`px-2.5 py-1 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                        settings.autoDemoEnabled
                          ? 'bg-emerald-950/70 border-emerald-600/60 text-emerald-300'
                          : 'bg-stone-900 border-stone-800 text-stone-400'
                      }`}
                    >
                      {settings.autoDemoEnabled ? 'يعمل' : 'متوقف'}
                    </button>
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-stone-400">
                      <span>سرعة الجمهور</span>
                      <span className="text-amber-200 font-semibold tabular-nums">{simSpeed}x</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      step={1}
                      value={simSpeed}
                      onChange={(e) => onSimSpeedChange(Number(e.target.value))}
                      className="w-full accent-amber-500 cursor-pointer"
                      aria-label="سرعة الجمهور الوهمي"
                    />
                    <div className="text-[10px] text-stone-500">
                      1x = هدية كل ثانية تقريبًا، 5x = خمس هدايا في الثانية
                    </div>
                  </div>
                </section>

                {/* Arena Sliders */}
                <section className="space-y-3 pt-3 border-t border-stone-800/70">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-stone-300 font-medium">سرعة اللعبة</span>
                      <span className="font-mono text-amber-300 font-semibold tabular-nums">
                        {settings.gameSpeed.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={2.5}
                      step={0.05}
                      value={settings.gameSpeed}
                      onChange={(e) => onUpdateSettings({ gameSpeed: Number(e.target.value) })}
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-stone-300 font-medium">عدد الكرات في الساحة</span>
                      <span className="font-mono text-amber-300 font-semibold tabular-nums">
                        {settings.targetOrbCount}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={480}
                      step={10}
                      value={settings.targetOrbCount}
                      onChange={(e) => onUpdateSettings({ targetOrbCount: Number(e.target.value) })}
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                  </div>
                  <label className="flex items-center justify-between rounded-xl bg-stone-900 px-3 py-2.5 cursor-pointer border border-stone-800/70">
                    <span className="text-xs font-semibold text-stone-200">تتبع الكاميرا التلقائي</span>
                    <input
                      type="checkbox"
                      checked={settings.cameraAutoFollow}
                      onChange={(e) => onUpdateSettings({ cameraAutoFollow: e.target.checked })}
                      className="h-4 w-4 accent-amber-500"
                    />
                  </label>
                </section>
              </>
            )}

            {activeTab === 'gifts' && (
              <>
                {/* Likes show profile — a tap puts the tapper's photo in the arena */}
                <section className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => onLikesShowProfileChange(!likesShowProfile)}
                    className="w-full flex items-center justify-between rounded-xl bg-stone-900/70 border border-stone-800/80 px-3 py-2.5 text-xs font-semibold text-stone-100 cursor-pointer"
                  >
                    <span>❤ التكبيس يُظهر الملف الشخصي</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        likesShowProfile ? 'bg-emerald-500/20 text-emerald-300' : 'bg-stone-800 text-stone-400'
                      }`}
                    >
                      {likesShowProfile ? 'مفعّل' : 'متوقف'}
                    </span>
                  </button>
                  <div className="text-[11px] text-stone-500 px-1">
                    من يكبّس على البث تظهر صورته ككرة في الساحة
                  </div>
                </section>

                {/* Simulated Gift Triggers */}
                <section className="space-y-2.5">
                  <div className="text-xs font-medium text-stone-400">
                    محاكاة هدايا المشاهدين — تصل للاعب المحدد أو لكرة عشوائية
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {gifts.slice(0, 8).map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => onSendTestGiftRandom(g.id, giftRepeat)}
                        className="py-2.5 px-1 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-200 text-xs font-semibold flex flex-col items-center gap-1 transition-colors cursor-pointer"
                      >
                        <span className="text-base leading-none">{g.icon}</span>
                        <span className="truncate max-w-full">{g.name}</span>
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-stone-400">التكرار</span>
                    <select
                      value={giftRepeat}
                      onChange={(e) => setGiftRepeat(Number(e.target.value))}
                      className="h-8 rounded-lg bg-stone-900 border border-stone-800 px-2 text-xs text-stone-100 focus:outline-none"
                    >
                      <option value={1}>x1</option>
                      <option value={3}>x3</option>
                      <option value={5}>x5</option>
                      <option value={10}>x10</option>
                    </select>
                  </div>

                  {/* Counters Readout */}
                  <div className="grid grid-cols-4 gap-1.5 pt-1 text-center">
                    <div className="bg-stone-900 border border-stone-800/80 rounded-md py-1.5 px-1">
                      <div className="text-xs font-mono font-semibold text-rose-300 tabular-nums">
                        {giftCounters.roses}
                      </div>
                      <div className="text-[10px] text-stone-500">ورود</div>
                    </div>
                    <div className="bg-stone-900 border border-stone-800/80 rounded-md py-1.5 px-1">
                      <div className="text-xs font-mono font-semibold text-pink-300 tabular-nums">
                        {giftCounters.hearts}
                      </div>
                      <div className="text-[10px] text-stone-500">قلوب</div>
                    </div>
                    <div className="bg-stone-900 border border-stone-800/80 rounded-md py-1.5 px-1">
                      <div className="text-xs font-mono font-semibold text-amber-300 tabular-nums">
                        {giftCounters.large}
                      </div>
                      <div className="text-[10px] text-stone-500">كبيرة</div>
                    </div>
                    <div className="bg-stone-900 border border-stone-800/80 rounded-md py-1.5 px-1">
                      <div className="text-xs font-mono font-semibold text-stone-200 tabular-nums">
                        {giftCounters.coins}
                      </div>
                      <div className="text-[10px] text-stone-500">عملات</div>
                    </div>
                  </div>
                </section>

                {/* Custom Gift */}
                <section className="space-y-2.5 pt-3 border-t border-stone-800/70">
                  <div className="text-xs font-medium text-stone-400">هدية مخصصة</div>
                  <form onSubmit={handleCustomGift} className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={customGiftId}
                        onChange={(e) => setCustomGiftId(e.target.value)}
                        className="h-9 rounded-lg bg-stone-900 border border-stone-800 px-2 text-xs text-stone-100 focus:outline-none"
                      >
                        {gifts.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.icon} {g.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={customSender}
                        onChange={(e) => setCustomSender(e.target.value)}
                        placeholder="اسم المرسل"
                        className="h-9 rounded-lg bg-stone-900 border border-stone-800 px-2.5 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        value={customQty}
                        onChange={(e) => setCustomQty(Math.max(1, Number(e.target.value) || 1))}
                        className="w-20 h-9 rounded-lg bg-stone-900 border border-stone-800 px-2 text-xs text-stone-100 tabular-nums focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="flex-1 h-9 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Send className="h-4 w-4" />
                        <span>إرسال الهدية</span>
                      </button>
                    </div>
                  </form>
                </section>

                {/* Gift Rules */}
                <section className="space-y-2 pt-3 border-t border-stone-800/70">
                  <div className="text-xs font-medium text-stone-400">قواعد الهدايا (نقاط / حجم)</div>
                  <div className="space-y-1.5">
                    {gifts.map((g) => (
                      <div
                        key={g.id}
                        className="grid grid-cols-[1fr_72px_72px] items-center gap-2 rounded-xl bg-stone-900/70 border border-stone-800/80 px-2.5 py-2"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-base leading-none">{g.icon}</span>
                          <span className="truncate text-xs font-semibold text-stone-100">{g.name}</span>
                        </div>
                        <div>
                          <div className="text-[9px] text-stone-500 mb-0.5">النقاط</div>
                          <input
                            type="number"
                            step="0.1"
                            min={0.1}
                            value={g.scoreDelta}
                            onChange={(e) =>
                              onUpdateGift(g.id, {
                                scoreDelta: Math.max(0.1, Number(e.target.value) || 0.1),
                              })
                            }
                            className="w-full h-6 rounded bg-stone-950 border border-stone-800 px-1.5 text-[11px] text-amber-300 tabular-nums focus:outline-none"
                          />
                        </div>
                        <div>
                          <div className="text-[9px] text-stone-500 mb-0.5">الحجم</div>
                          <input
                            type="number"
                            step="0.5"
                            min={0.5}
                            value={g.massDelta}
                            onChange={(e) =>
                              onUpdateGift(g.id, {
                                massDelta: Math.max(0.5, Number(e.target.value) || 0.5),
                              })
                            }
                            className="w-full h-6 rounded bg-stone-950 border border-stone-800 px-1.5 text-[11px] text-emerald-300 tabular-nums focus:outline-none"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}

            {activeTab === 'teams' && (
              <>
                {/* Team Colors & Names */}
                <section className="space-y-2">
                  <div className="text-xs font-medium text-stone-400">إعدادات الفرق والألوان</div>
                  {teams.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center gap-2 rounded-xl bg-stone-900/70 border border-stone-800/80 p-2"
                    >
                      <input
                        type="color"
                        value={t.color}
                        onChange={(e) => onUpdateTeam(t.id, { color: e.target.value })}
                        className="h-7 w-7 rounded cursor-pointer bg-transparent border-0 shrink-0"
                      />
                      <input
                        type="text"
                        value={t.name}
                        onChange={(e) => onUpdateTeam(t.id, { name: e.target.value })}
                        className="flex-1 h-7 rounded bg-stone-950 border border-stone-800 px-2 text-xs text-stone-100 focus:outline-none min-w-0"
                      />
                      <input
                        type="text"
                        value={t.shortName}
                        onChange={(e) => onUpdateTeam(t.id, { shortName: e.target.value })}
                        className="w-16 h-7 rounded bg-stone-950 border border-stone-800 px-2 text-xs text-stone-100 text-center focus:outline-none shrink-0"
                      />
                    </div>
                  ))}
                </section>

                {/* Selected Player Quick Actions */}
                {selectedPlayer && (
                  <section className="rounded-xl bg-stone-900/70 border border-stone-800/80 p-3 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs text-stone-500">اللاعب المحدد</div>
                        <div className="truncate text-sm font-bold text-stone-100">
                          @{selectedPlayer.username}
                        </div>
                      </div>
                      <div className="text-left tabular-nums shrink-0">
                        <div className="text-sm font-extrabold text-amber-300">
                          {formatOrbScore(selectedPlayer.score)}
                        </div>
                        <div className="text-[10px] text-stone-500">
                          {selectedPlayer.giftCount} هدية · {selectedPlayer.effects.spinSpeed.toFixed(1)}x دوران
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onBoostPlayer(selectedPlayer.userId, 50)}
                        className="h-8 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[11px] font-bold text-emerald-300 tabular-nums"
                      >
                        +50 حجم
                      </button>
                      <button
                        type="button"
                        onClick={() => onBoostPlayer(selectedPlayer.userId, 500)}
                        className="h-8 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[11px] font-bold text-emerald-300 tabular-nums"
                      >
                        +500 حجم
                      </button>
                      <button
                        type="button"
                        onClick={() => onBoostPlayer(selectedPlayer.userId, 1500)}
                        className="h-8 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[11px] font-bold text-emerald-300 tabular-nums"
                      >
                        +1.5K
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleShield(selectedPlayer.userId)}
                        className={`flex items-center justify-center gap-1 h-8 rounded-lg border text-[11px] font-semibold transition-colors ${
                          selectedPlayer.effects.shield
                            ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                            : 'bg-stone-900 border-stone-800 text-stone-300 hover:bg-stone-800'
                        }`}
                      >
                        <Shield className="h-3.5 w-3.5" />
                        <span>حماية</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleSpikes(selectedPlayer.userId)}
                        className={`flex items-center justify-center gap-1 h-8 rounded-lg border text-[11px] font-semibold transition-colors ${
                          selectedPlayer.effects.spikes
                            ? 'bg-stone-800 border-amber-500/70 text-amber-200'
                            : 'bg-stone-900 border-stone-800 text-stone-300 hover:bg-stone-800'
                        }`}
                      >
                        <Zap className="h-3.5 w-3.5" />
                        <span>أشواك</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleHalo(selectedPlayer.userId)}
                        className={`flex items-center justify-center gap-1 h-8 rounded-lg border text-[11px] font-semibold transition-colors ${
                          selectedPlayer.effects.halo
                            ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                            : 'bg-stone-900 border-stone-800 text-stone-300 hover:bg-stone-800'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>هالة</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 pt-1 border-t border-stone-800/70">
                      <select
                        value={selectedGiftId}
                        onChange={(e) => setSelectedGiftId(e.target.value)}
                        className="flex-1 h-8 rounded-lg bg-stone-950 border border-stone-800 px-2 text-xs text-stone-100 focus:outline-none"
                      >
                        {gifts.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.icon} {g.name} (+{g.scoreDelta})
                          </option>
                        ))}
                      </select>
                      <select
                        value={giftRepeat}
                        onChange={(e) => setGiftRepeat(Number(e.target.value))}
                        className="w-16 h-8 rounded-lg bg-stone-950 border border-stone-800 px-1.5 text-xs text-stone-100 tabular-nums focus:outline-none"
                      >
                        <option value={1}>x1</option>
                        <option value={3}>x3</option>
                        <option value={5}>x5</option>
                        <option value={10}>x10</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          onSendTestGift(selectedPlayer.userId, selectedGiftId, giftRepeat)
                        }
                        className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-bold text-stone-950 whitespace-nowrap transition-colors"
                      >
                        إرسال
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemovePlayer(selectedPlayer.userId)}
                        title="حذف اللاعب"
                        className="h-8 w-8 shrink-0 flex items-center justify-center rounded-lg bg-stone-900 border border-stone-800 text-stone-400 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </section>
                )}

                {/* Add Player Form */}
                <form onSubmit={handleCreatePlayer} className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-stone-200">
                    <UserPlus className="h-3.5 w-3.5 text-amber-400" />
                    <span>إضافة لاعب جديد</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      placeholder="اسم الحساب (@user)"
                      className="h-8 rounded-lg bg-stone-900 border border-stone-800 px-2.5 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-500"
                    />
                    <input
                      type="number"
                      min={1}
                      value={newScore}
                      onChange={(e) => setNewScore(e.target.value)}
                      placeholder="النقاط الأولية"
                      className="h-8 rounded-lg bg-stone-900 border border-stone-800 px-2.5 text-xs text-stone-100 tabular-nums focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newTeamId}
                      onChange={(e) => setNewTeamId(e.target.value)}
                      className="h-8 rounded-lg bg-stone-900 border border-stone-800 px-2 text-xs text-stone-100 focus:outline-none"
                    >
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="url"
                      value={newAvatarUrl}
                      onChange={(e) => setNewAvatarUrl(e.target.value)}
                      placeholder="رابط الصورة (اختياري)"
                      className="h-8 rounded-lg bg-stone-900 border border-stone-800 px-2.5 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full h-8 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-800 text-xs font-bold text-stone-100 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>إضافة إلى الساحة</span>
                  </button>
                </form>

                {/* Players Search & List */}
                <section className="space-y-2">
                  <div className="relative">
                    <Search className="absolute right-2.5 top-2 h-3.5 w-3.5 text-stone-500" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="بحث عن لاعب..."
                      className="h-8 w-full rounded-lg bg-stone-900 border border-stone-800 pr-8 pl-2.5 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="max-h-56 overflow-y-auto thin-scrollbar space-y-1">
                    {filteredPlayers.map((p) => {
                      const teamColor = teams.find((t) => t.id === p.team)?.color || '#FE2C55';
                      const isSel = selectedPlayer?.userId === p.userId;
                      return (
                        <div
                          key={p.userId}
                          className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 border transition-colors ${
                            isSel
                              ? 'bg-stone-800 border-amber-500/60'
                              : 'bg-stone-900/50 border-transparent hover:bg-stone-900'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectPlayerId(p.userId)}
                            className="flex-1 flex items-center gap-2 min-w-0 text-right"
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: teamColor }}
                            />
                            <span className="truncate text-xs font-medium text-stone-100">
                              @{p.username}
                            </span>
                            <span className="mr-auto text-[11px] font-bold text-amber-300 tabular-nums">
                              {formatOrbScore(p.score)}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemovePlayer(p.userId)}
                            title="حذف اللاعب"
                            className="p-1 text-stone-500 hover:text-rose-400 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </>
            )}

            {activeTab === 'live' && (
              <>
                {/* Connection Status */}
                <section className="space-y-2.5">
                  <div className="text-xs font-medium text-stone-400">اتصال البث المباشر</div>
                  <div className="p-2.5 rounded-lg bg-stone-900 border border-stone-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-stone-300">بث الهدايا (SSE)</span>
                      <span
                        className={`text-[11px] font-mono px-2 py-0.5 rounded ${
                          sseConnected
                            ? 'bg-emerald-950/70 border border-emerald-700/60 text-emerald-300'
                            : 'bg-stone-950 border border-stone-800 text-stone-400'
                        }`}
                      >
                        {sseConnected ? 'متصل' : 'غير متصل'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-stone-400">
                      <span>الموصل</span>
                      <span className="font-mono">{adapterStatus.label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={onReconnectSse}
                      className="w-full py-2 px-3 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-xs font-semibold text-stone-100 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="h-4 w-4" />
                      <span>إعادة الاتصال بالبث</span>
                    </button>
                  </div>
                </section>

                {/* View Modes */}
                <section className="space-y-2.5 pt-3 border-t border-stone-800/70">
                  <div className="text-xs font-medium text-stone-400">وضع العرض</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onCleanModeChange(false)}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        !cleanMode
                          ? 'bg-amber-600/20 border-amber-500 text-amber-200'
                          : 'bg-stone-900 border-stone-800 text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>عمودي 9:16</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onCleanModeChange(true)}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        cleanMode
                          ? 'bg-amber-600/20 border-amber-500 text-amber-200'
                          : 'bg-stone-900 border-stone-800 text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>نظيف للبث</span>
                    </button>
                  </div>
                  <p className="text-[11px] leading-relaxed text-stone-500">
                    الوضع النظيف يخفي أزرار الصوت ولوحة التحكم من الشاشة أثناء البث — اضغط حرف D
                    أو النقطة الصغيرة أسفل اليمين لإعادة اللوحة.
                  </p>
                </section>

                {/* WebSocket Bridge */}
                <section className="space-y-2.5 pt-3 border-t border-stone-800/70">
                  <div className="flex items-center gap-2 text-xs font-bold text-stone-200">
                    <Wifi className="h-4 w-4 text-amber-400" />
                    <span>موصل TikTok LIVE المستقل</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-stone-500">
                    يستقبل هذا الموصل أحداث الهدايا عبر WebSocket من خادم tiktok-live-connector أو
                    يعمل بوضع المحاكاة التلقائية بدون تعديل محرك اللعبة.
                  </p>
                  <label className="block text-xs font-semibold text-stone-400">
                    رابط WebSocket Bridge
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={wsUrl}
                    onChange={(e) => onChangeWsUrl(e.target.value)}
                    placeholder="ws://localhost:8081"
                    className="h-9 w-full rounded-lg bg-stone-900 border border-stone-800 px-3 text-xs text-stone-100 font-mono focus:outline-none focus:border-amber-500"
                  />
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onConnectWs}
                      className="h-9 rounded-lg bg-amber-600 text-stone-950 font-bold text-xs hover:bg-amber-500 transition-colors"
                    >
                      اتصال WebSocket
                    </button>
                    <button
                      type="button"
                      onClick={onUseSimulator}
                      className="h-9 rounded-lg bg-stone-900 text-stone-100 font-bold text-xs hover:bg-stone-800 border border-stone-800 transition-colors"
                    >
                      تفعيل وضع المحاكاة
                    </button>
                  </div>
                </section>
              </>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
