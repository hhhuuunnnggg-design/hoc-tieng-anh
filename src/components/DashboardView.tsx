import React from 'react';
import {
  AlertCircle,
  Brain,
  Flame,
  Gamepad2,
  Keyboard,
  Layers,
  PlusCircle,
  Rocket,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { GameId, QueueFilter, UserStats, VocabWord } from '../types';
import {
  calcLevelFromXp,
  getTodayDateKey,
  isWordDue,
  isWordWeak,
} from '../utils/srs';

interface DashboardViewProps {
  words: VocabWord[];
  stats: UserStats;
  dailyGoal: number;
  selectedScope: QueueFilter;
  decks: string[];
  onScopeChange: (scope: QueueFilter) => void;
  onStartGame: (gameId: GameId, overrideScope?: QueueFilter) => void;
  onGoAdd: () => void;
  onGoWords: () => void;
}

const GAME_CARDS: Array<{
  id: GameId;
  title: string;
  subtitle: string;
  tag: string;
  gradient: string;
  icon: React.ComponentType<{ className?: string }>;
  minWords: number;
}> = [
  {
    id: 'blitz',
    title: 'Trắc Nghiệm Tốc Độ',
    subtitle: 'Phản xạ Anh-Việt, Việt-Anh & Nghe chọn nghĩa. Giữ combo nhân điểm x5!',
    tag: 'Phản xạ nhanh',
    gradient: 'from-indigo-500 to-violet-600',
    icon: Zap,
    minWords: 4,
  },
  {
    id: 'match',
    title: 'Nối Cặp Thần Tốc',
    subtitle: 'Ghép nhanh thẻ tiếng Anh với nghĩa tiếng Việt theo từng đợt siêu cuốn.',
    tag: 'Ghi nhớ hình ảnh',
    gradient: 'from-emerald-500 to-teal-600',
    icon: Gamepad2,
    minWords: 2,
  },
  {
    id: 'typing',
    title: 'Gõ Từ & Nghe Viết',
    subtitle: 'Chủ động gợi nhớ chính tả qua ngữ cảnh câu ví dụ và chế độ nghe viết.',
    tag: 'Nhớ sâu nhất',
    gradient: 'from-amber-500 to-orange-600',
    icon: Keyboard,
    minWords: 1,
  },
  {
    id: 'flashcard',
    title: 'Flashcard SRS',
    subtitle: 'Lật thẻ 3D chuẩn lặp lại ngắt quãng SM-2. Từ quên sẽ quay lại ngay trong phiên!',
    tag: 'Chống quên gốc',
    gradient: 'from-sky-500 to-indigo-600',
    icon: Layers,
    minWords: 1,
  },
  {
    id: 'meteor',
    title: 'Mưa Từ Vựng',
    subtitle: 'Game phòng thủ arcade! Gõ từ hoặc chọn nhanh bắn laser phá thiên thạch.',
    tag: 'Arcade kịch tính',
    gradient: 'from-rose-500 to-fuchsia-600',
    icon: Rocket,
    minWords: 4,
  },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  words,
  stats,
  dailyGoal,
  selectedScope,
  decks,
  onScopeChange,
  onStartGame,
  onGoAdd,
  onGoWords,
}) => {
  const now = Date.now();
  const dueCount = words.filter((w) => isWordDue(w, now)).length;
  const weakCount = words.filter((w) => isWordWeak(w)).length;
  const masteredCount = words.filter((w) => w.mastery >= 4).length;
  const learningCount = words.filter((w) => w.mastery >= 2 && w.mastery < 4 && !isWordWeak(w)).length;
  const newCount = words.filter((w) => w.lastReviewed === null && w.mastery === 0).length;
  const starredCount = words.filter((w) => w.starred).length;

  const levelInfo = calcLevelFromXp(stats.xp);
  const todayKey = getTodayDateKey();
  const todayReviewed = stats.dailyHistory[todayKey]?.reviewed ?? 0;
  const goalPct = Math.min(100, Math.round((todayReviewed / Math.max(1, dailyGoal)) * 100));

  // Last 7 days activity bars
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = getTodayDateKey(d);
    const label = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][d.getDay()];
    return {
      key,
      label,
      reviewed: stats.dailyHistory[key]?.reviewed ?? 0,
      isToday: key === todayKey,
    };
  });
  const maxDayRev = Math.max(dailyGoal, ...last7Days.map((d) => d.reviewed), 10);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-indigo-500/25 bg-gradient-to-br from-indigo-600 via-violet-600 to-slate-900 p-6 text-white shadow-xl sm:p-8">
        <div className="pointer-events-none absolute -top-20 -right-20 h-72 w-72 rounded-full bg-emerald-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-amber-400/15 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur-sm">
              <Brain className="h-3.5 w-3.5 text-emerald-300" />
              Lv.{levelInfo.level} · {levelInfo.rankTitle}
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
              {dueCount > 0
                ? `Có ${dueCount} từ đang chờ ôn để não không quên!`
                : 'Tuyệt vời! Bạn đã ôn hết các từ đến hạn hôm nay!'}
            </h1>
            <p className="mt-2 text-sm text-indigo-100/90">
              Hệ thống SRS tự động đẩy từ bạn hay quên lên đầu mỗi ván game. Chơi 5 phút mỗi ngày — nhớ lâu gấp nhiều lần học vẹt.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                onClick={() => onStartGame('blitz', dueCount > 0 ? 'due' : 'smart')}
                disabled={words.length < 4}
                className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-extrabold text-indigo-700 shadow-lg transition hover:bg-indigo-50 active:scale-[0.98] disabled:opacity-50"
              >
                <Zap className="h-4 w-4 fill-indigo-600" />
                Ôn nhanh ngay ({Math.min(15, dueCount || words.length)} từ)
              </button>
              {weakCount > 0 && (
                <button
                  onClick={() => onStartGame('typing', 'weak')}
                  className="inline-flex items-center gap-2 rounded-2xl bg-rose-500/90 px-4 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-rose-500"
                >
                  <AlertCircle className="h-4 w-4" />
                  Trị {weakCount} từ hay quên
                </button>
              )}
              <button
                onClick={onGoAdd}
                className="inline-flex items-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-4 py-3 text-sm font-bold text-white backdrop-blur-sm transition hover:bg-white/20"
              >
                <PlusCircle className="h-4 w-4" />
                Thêm / Import từ
              </button>
            </div>
          </div>

          {/* Stats Pillars */}
          <div className="grid grid-cols-3 gap-3 sm:min-w-[310px]">
            <div className="rounded-2xl bg-slate-950/35 p-3.5 backdrop-blur-md">
              <div className="flex items-center gap-1 text-xs font-semibold text-amber-300">
                <Flame className="h-4 w-4" /> Chuỗi ngày
              </div>
              <div className="mt-1.5 text-2xl font-extrabold">{stats.streak}</div>
              <div className="text-[11px] text-indigo-200">ngày liên tiếp</div>
            </div>

            <div className="rounded-2xl bg-slate-950/35 p-3.5 backdrop-blur-md">
              <div className="flex items-center gap-1 text-xs font-semibold text-emerald-300">
                <Target className="h-4 w-4" /> Hôm nay
              </div>
              <div className="mt-1.5 text-2xl font-extrabold">
                {todayReviewed}
                <span className="text-sm font-medium text-indigo-200">/{dailyGoal}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all"
                  style={{ width: `${goalPct}%` }}
                />
              </div>
            </div>

            <div className="rounded-2xl bg-slate-950/35 p-3.5 backdrop-blur-md">
              <div className="flex items-center gap-1 text-xs font-semibold text-sky-300">
                <Sparkles className="h-4 w-4" /> Kinh nghiệm
              </div>
              <div className="mt-1.5 text-2xl font-extrabold">{stats.xp.toLocaleString()}</div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-sky-400 transition-all"
                  style={{ width: `${levelInfo.progressPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Memory Health + 7-day Rhythm */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Sức khỏe trí nhớ ({words.length} từ trong kho)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Theo dõi số từ đã khắc sâu và những từ đang có nguy cơ rơi rụng
              </p>
            </div>
            <button
              onClick={onGoWords}
              className="text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Mở kho từ →
            </button>
          </div>

          {/* Stacked Progress Bar */}
          <div className="mt-4 flex h-3.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            {words.length > 0 && (
              <>
                <div
                  className="bg-emerald-500 transition-all"
                  style={{ width: `${(masteredCount / words.length) * 100}%` }}
                  title={`Thành thạo: ${masteredCount}`}
                />
                <div
                  className="bg-sky-500 transition-all"
                  style={{ width: `${(learningCount / words.length) * 100}%` }}
                  title={`Đang nhớ: ${learningCount}`}
                />
                <div
                  className="bg-rose-500 transition-all"
                  style={{ width: `${(weakCount / words.length) * 100}%` }}
                  title={`Hay quên: ${weakCount}`}
                />
                <div
                  className="bg-slate-400/70 transition-all"
                  style={{ width: `${(newCount / words.length) * 100}%` }}
                  title={`Chưa ôn: ${newCount}`}
                />
              </>
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Thành thạo', count: masteredCount, dot: 'bg-emerald-500' },
              { label: 'Đang nhớ', count: learningCount, dot: 'bg-sky-500' },
              { label: 'Hay quên', count: weakCount, dot: 'bg-rose-500' },
              { label: 'Từ mới', count: newCount, dot: 'bg-slate-400' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span className={`h-2.5 w-2.5 rounded-full ${item.dot}`} />
                  {item.label}
                </div>
                <div className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
                  {item.count}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 7-day chart */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Nhịp ôn 7 ngày
            </h2>
            <span className="text-xs font-semibold text-emerald-500">
              Tổng {stats.totalReviews} lượt
            </span>
          </div>
          <div className="mt-5 flex h-28 items-end justify-between gap-2">
            {last7Days.map((day) => {
              const hPct = Math.max(8, Math.round((day.reviewed / maxDayRev) * 100));
              return (
                <div key={day.key} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="font-mono text-[10px] font-bold text-slate-400">
                    {day.reviewed > 0 ? day.reviewed : ''}
                  </span>
                  <div className="flex h-20 w-full items-end">
                    <div
                      className={`w-full rounded-t-lg transition-all ${
                        day.isToday
                          ? 'bg-gradient-to-t from-indigo-600 to-violet-400'
                          : day.reviewed > 0
                            ? 'bg-emerald-500/75'
                            : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                      style={{ height: `${hPct}%` }}
                    />
                  </div>
                  <span
                    className={`text-[11px] font-bold ${
                      day.isToday ? 'text-indigo-500' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Game Arena */}
      <div className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
              Đấu Trường Mini-Game Ôn Từ
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Chọn bộ từ muốn ôn rồi nhảy vào game — mọi điểm đúng/sai đều tự cập nhật lịch nhớ SRS
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400">
              Nguồn từ:
            </label>
            <select
              value={selectedScope}
              onChange={(e) => onScopeChange(e.target.value as QueueFilter)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="smart">Thông minh (Ưu tiên sắp quên)</option>
              <option value="due">Đến hạn ôn ({dueCount})</option>
              <option value="weak">Từ hay quên ({weakCount})</option>
              <option value="starred">Từ đã ghim ★ ({starredCount})</option>
              <option value="all">Tất cả kho từ ({words.length})</option>
              {decks.map((d) => (
                <option key={d} value={`deck:${d}`}>
                  Bộ: {d} ({words.filter((w) => w.deck === d).length})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {GAME_CARDS.map((g) => {
            const Icon = g.icon;
            const disabled = words.length < g.minWords;
            const best = stats.highScores[g.id] ?? 0;

            return (
              <button
                key={g.id}
                disabled={disabled}
                onClick={() => onStartGame(g.id)}
                className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-1 hover:border-indigo-400 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-indigo-500/70"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${g.gradient} text-white shadow-lg transition group-hover:scale-105`}
                    >
                      <Icon className="h-6 w-6" />
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {g.tag}
                    </span>
                  </div>

                  <h3 className="mt-4 text-lg font-extrabold text-slate-900 dark:text-white">
                    {g.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {g.subtitle}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs dark:border-slate-800">
                  <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-500">
                    <Trophy className="h-3.5 w-3.5" />
                    {best > 0 ? `Kỷ lục: ${best.toLocaleString()}` : 'Chưa có kỷ lục'}
                  </span>
                  <span className="font-extrabold text-indigo-600 transition group-hover:translate-x-0.5 dark:text-indigo-400">
                    {disabled ? `Cần ≥${g.minWords} từ` : 'Chơi ngay →'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
