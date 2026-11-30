'use client';

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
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

interface DeveloperPanelProps {
  isOpen: boolean;
  onClose: () => void;
  settings: GameSettings;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onResetArena: () => void;
  players: PlayerOrb[];
  selectedPlayerId: string;
  onSelectPlayerId: (id: string) => void;
  teams: TeamConfig[];
  onUpdateTeam: (teamId: string, patch: Partial<TeamConfig>) => void;
  gifts: GiftConfig[];
  onUpdateGift: (giftId: string, patch: Partial<GiftConfig>) => void;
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
  wsUrl: string;
  onChangeWsUrl: (url: string) => void;
  onConnectWs: () => void;
  onUseSimulator: () => void;
  fps: number;
}

type DevTab = 'players' | 'physics' | 'gifts_teams' | 'adapter';

export default function DeveloperPanel({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  onResetArena,
  players,
  selectedPlayerId,
  onSelectPlayerId,
  teams,
  onUpdateTeam,
  gifts,
  onUpdateGift,
  onAddPlayer,
  onRemovePlayer,
  onSendTestGift,
  onBoostPlayer,
  onToggleShield,
  onToggleSpikes,
  onToggleHalo,
  adapterStatus,
  wsUrl,
  onChangeWsUrl,
  onConnectWs,
  onUseSimulator,
  fps,
}: DeveloperPanelProps) {
  const [activeTab, setActiveTab] = useState<DevTab>('players');
  const [searchQuery, setSearchQuery] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newAvatarUrl, setNewAvatarUrl] = useState('');
  const [newTeamId, setNewTeamId] = useState(teams[0]?.id || 'red');
  const [newScore, setNewScore] = useState('150');
  const [selectedGiftId, setSelectedGiftId] = useState(gifts[0]?.id || 'rose');
  const [giftRepeat, setGiftRepeat] = useState(1);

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

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.aside
          dir="rtl"
          initial={{ opacity: 0, x: 32 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 32 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-y-3 right-3 z-50 w-[min(94vw,410px)] rounded-2xl bg-zinc-950/95 backdrop-blur-xl border border-white/12 shadow-2xl flex flex-col overflow-hidden text-white"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
            <div>
              <h2 className="text-sm font-bold text-white">لوحة المطور والتحكم</h2>
              <div className="flex items-center gap-2 text-[11px] text-white/55 tabular-nums">
                <span>{players.length} كرة</span>
                <span>·</span>
                <span>{fps} FPS</span>
                <span>·</span>
                <span>{adapterStatus.label}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق لوحة المطور"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-white/70 hover:bg-white/12 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="grid grid-cols-4 gap-1 p-2 border-b border-white/10 bg-black/30">
            {(
              [
                { id: 'players', label: 'اللاعبون' },
                { id: 'physics', label: 'اللعبة' },
                { id: 'gifts_teams', label: 'الهدايا والفرق' },
                { id: 'adapter', label: 'الموصل' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg py-1.5 px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-[#FE2C55] text-white'
                    : 'text-white/65 hover:bg-white/8 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto thin-scrollbar p-4 space-y-5">
            {activeTab === 'players' && (
              <>
                {/* Selected Player Quick Actions */}
                {selectedPlayer && (
                  <section className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs text-white/55">اللاعب المحدد</div>
                        <div className="truncate text-sm font-bold text-white">
                          @{selectedPlayer.username}
                        </div>
                      </div>
                      <div className="text-left tabular-nums">
                        <div className="text-sm font-extrabold text-amber-300">
                          {formatOrbScore(selectedPlayer.score)}
                        </div>
                        <div className="text-[10px] text-white/50">
                          {selectedPlayer.giftCount} جائزة · {selectedPlayer.effects.spinSpeed.toFixed(1)}x دوران
                        </div>
                      </div>
                    </div>

                    {/* Test Gift Sender */}
                    <div className="space-y-2 pt-1 border-t border-white/10">
                      <div className="text-[11px] font-semibold text-white/75">
                        إرسال هدية تجريبية للاعب
                      </div>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={selectedGiftId}
                          onChange={(e) => setSelectedGiftId(e.target.value)}
                          className="flex-1 h-8 rounded-lg bg-zinc-900 border border-white/15 px-2 text-xs text-white focus:outline-none"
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
                          className="w-16 h-8 rounded-lg bg-zinc-900 border border-white/15 px-1.5 text-xs text-white tabular-nums focus:outline-none"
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
                          className="h-8 px-3 rounded-lg bg-[#FE2C55] hover:bg-[#e82249] text-xs font-bold text-white whitespace-nowrap transition-colors"
                        >
                          إرسال
                        </button>
                      </div>
                    </div>

                    {/* Boost Size & Toggle Effects */}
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
                            : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/10'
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
                            ? 'bg-white/25 border-white/60 text-white'
                            : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/10'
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
                            : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/10'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>هالة</span>
                      </button>
                    </div>
                  </section>
                )}

                {/* Add Player Form */}
                <form onSubmit={handleCreatePlayer} className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white/85">
                    <UserPlus className="h-3.5 w-3.5 text-[#25F4EE]" />
                    <span>إضافة لاعب جديد</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      placeholder="اسم الحساب (@user)"
                      className="h-8 rounded-lg bg-zinc-900 border border-white/15 px-2.5 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-white/35"
                    />
                    <input
                      type="number"
                      min={1}
                      value={newScore}
                      onChange={(e) => setNewScore(e.target.value)}
                      placeholder="النقاط الأولية"
                      className="h-8 rounded-lg bg-zinc-900 border border-white/15 px-2.5 text-xs text-white tabular-nums focus:outline-none focus:border-white/35"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newTeamId}
                      onChange={(e) => setNewTeamId(e.target.value)}
                      className="h-8 rounded-lg bg-zinc-900 border border-white/15 px-2 text-xs text-white focus:outline-none"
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
                      className="h-8 rounded-lg bg-zinc-900 border border-white/15 px-2.5 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-white/35"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full h-8 rounded-lg bg-white/10 hover:bg-white/18 border border-white/15 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>إضافة إلى الساحة</span>
                  </button>
                </form>

                {/* Players Search & List */}
                <section className="space-y-2">
                  <div className="relative">
                    <Search className="absolute right-2.5 top-2 h-3.5 w-3.5 text-white/45" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="بحث عن لاعب..."
                      className="h-8 w-full rounded-lg bg-zinc-900 border border-white/15 pr-8 pl-2.5 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-white/35"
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
                              ? 'bg-white/12 border-white/25'
                              : 'bg-white/3 border-transparent hover:bg-white/8'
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
                            <span className="truncate text-xs font-medium text-white">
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
                            className="p-1 text-white/45 hover:text-rose-400 transition-colors"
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

            {activeTab === 'physics' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ paused: !settings.paused })}
                    className="flex items-center justify-center gap-1.5 h-9 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold"
                  >
                    {settings.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    <span>{settings.paused ? 'استئناف' : 'إيقاف مؤقت'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onResetArena}
                    className="flex items-center justify-center gap-1.5 h-9 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-bold text-rose-200"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>إعادة تعيين الساحة</span>
                  </button>
                </div>

                {/* Game Speed */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-white/80 font-semibold">سرعة اللعبة</span>
                    <span className="font-mono font-bold text-[#25F4EE] tabular-nums">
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
                    className="w-full accent-[#FE2C55]"
                  />
                </div>

                {/* Target Orb Count */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-white/80 font-semibold">عدد الكرات في الساحة</span>
                    <span className="font-mono font-bold text-[#25F4EE] tabular-nums">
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
                    className="w-full accent-[#FE2C55]"
                  />
                </div>

                {/* Toggles */}
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <label className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2.5 cursor-pointer">
                    <span className="text-xs font-semibold text-white">محاكاة الهدايا التلقائية</span>
                    <input
                      type="checkbox"
                      checked={settings.autoDemoEnabled}
                      onChange={(e) => onUpdateSettings({ autoDemoEnabled: e.target.checked })}
                      className="h-4 w-4 accent-[#FE2C55]"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2.5 cursor-pointer">
                    <span className="text-xs font-semibold text-white">تتبع الكاميرا التلقائي</span>
                    <input
                      type="checkbox"
                      checked={settings.cameraAutoFollow}
                      onChange={(e) => onUpdateSettings({ cameraAutoFollow: e.target.checked })}
                      className="h-4 w-4 accent-[#FE2C55]"
                    />
                  </label>
                </div>
              </div>
            )}

            {activeTab === 'gifts_teams' && (
              <div className="space-y-5">
                {/* Team Colors & Names */}
                <section className="space-y-2">
                  <div className="text-xs font-bold text-white/85">إعدادات الفرق والألوان</div>
                  {teams.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center gap-2 rounded-xl bg-white/5 border border-white/10 p-2"
                    >
                      <input
                        type="color"
                        value={t.color}
                        onChange={(e) => onUpdateTeam(t.id, { color: e.target.value })}
                        className="h-7 w-7 rounded cursor-pointer bg-transparent border-0"
                      />
                      <input
                        type="text"
                        value={t.name}
                        onChange={(e) => onUpdateTeam(t.id, { name: e.target.value })}
                        className="flex-1 h-7 rounded bg-zinc-900 border border-white/10 px-2 text-xs text-white focus:outline-none"
                      />
                      <input
                        type="text"
                        value={t.shortName}
                        onChange={(e) => onUpdateTeam(t.id, { shortName: e.target.value })}
                        className="w-16 h-7 rounded bg-zinc-900 border border-white/10 px-2 text-xs text-white text-center focus:outline-none"
                      />
                    </div>
                  ))}
                </section>

                {/* Gift Values */}
                <section className="space-y-2">
                  <div className="text-xs font-bold text-white/85">قيم الهدايا (نقاط / كتلة)</div>
                  <div className="space-y-1.5">
                    {gifts.map((g) => (
                      <div
                        key={g.id}
                        className="grid grid-cols-[1fr_72px_72px] items-center gap-2 rounded-xl bg-white/5 border border-white/10 px-2.5 py-2"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-base leading-none">{g.icon}</span>
                          <span className="truncate text-xs font-semibold text-white">{g.name}</span>
                        </div>
                        <div>
                          <div className="text-[9px] text-white/45 mb-0.5">النقاط</div>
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
                            className="w-full h-6 rounded bg-zinc-900 border border-white/10 px-1.5 text-[11px] text-amber-300 tabular-nums focus:outline-none"
                          />
                        </div>
                        <div>
                          <div className="text-[9px] text-white/45 mb-0.5">الحجم</div>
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
                            className="w-full h-6 rounded bg-zinc-900 border border-white/10 px-1.5 text-[11px] text-emerald-300 tabular-nums focus:outline-none"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {activeTab === 'adapter' && (
              <div className="space-y-4">
                <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <Wifi className="h-4 w-4 text-[#25F4EE]" />
                    <span>موصل TikTok LIVE المستقل (TikTokLiveAdapter)</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-white/65">
                    يستقبل هذا الموصل أحداث الهدايا والتعليقات والانضمام عبر WebSocket من خادم
                    tiktok-live-connector أو يعمل بوضع المحاكاة التلقائية بدون تعديل محرك اللعبة.
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-white/80">
                    رابط WebSocket Bridge
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={wsUrl}
                    onChange={(e) => onChangeWsUrl(e.target.value)}
                    placeholder="ws://localhost:8081"
                    className="h-9 w-full rounded-lg bg-zinc-900 border border-white/15 px-3 text-xs text-white font-mono focus:outline-none focus:border-[#25F4EE]"
                  />
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onConnectWs}
                      className="h-9 rounded-lg bg-[#25F4EE] text-zinc-950 font-bold text-xs hover:opacity-90 transition-opacity"
                    >
                      اتصال WebSocket
                    </button>
                    <button
                      type="button"
                      onClick={onUseSimulator}
                      className="h-9 rounded-lg bg-white/10 text-white font-bold text-xs hover:bg-white/15 border border-white/15 transition-colors"
                    >
                      تفعيل وضع المحاكاة
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
