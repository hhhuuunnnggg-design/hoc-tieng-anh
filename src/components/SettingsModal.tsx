import React from 'react';
import { Moon, Sun, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { AppSettings } from '../types';

interface SettingsModalProps {
  settings: AppSettings;
  onChange: (next: AppSettings) => void;
  onResetAllData: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onResetAllData,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md animate-pop space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Cài đặt học tập
          </h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 text-xs">
          {/* Theme */}
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-700 dark:text-slate-200">Giao diện</span>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                onClick={() => onChange({ ...settings, theme: 'dark' })}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-bold ${
                  settings.theme === 'dark'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-500 dark:text-slate-300'
                }`}
              >
                <Moon className="h-3.5 w-3.5" /> Tối
              </button>
              <button
                onClick={() => onChange({ ...settings, theme: 'light' })}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-bold ${
                  settings.theme === 'light'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-500 dark:text-slate-300'
                }`}
              >
                <Sun className="h-3.5 w-3.5" /> Sáng
              </button>
            </div>
          </div>

          {/* Sound SFX */}
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-700 dark:text-slate-200">Âm thanh hiệu ứng game</span>
            <button
              onClick={() => onChange({ ...settings, soundEnabled: !settings.soundEnabled })}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-bold ${
                settings.soundEnabled
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
              }`}
            >
              {settings.soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              {settings.soundEnabled ? 'Đang bật' : 'Đang tắt'}
            </button>
          </div>

          {/* Auto Speak */}
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-700 dark:text-slate-200">Tự động đọc phát âm từ</span>
            <input
              type="checkbox"
              checked={settings.autoSpeak}
              onChange={(e) => onChange({ ...settings, autoSpeak: e.target.checked })}
              className="h-4 w-4 accent-indigo-600"
            />
          </div>

          {/* Accent */}
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-700 dark:text-slate-200">Giọng đọc tiếng Anh</span>
            <select
              value={settings.accent}
              onChange={(e) =>
                onChange({ ...settings, accent: e.target.value as 'en-US' | 'en-GB' })
              }
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="en-US">Anh - Mỹ (US)</option>
              <option value="en-GB">Anh - Anh (UK)</option>
            </select>
          </div>

          {/* Speech Rate */}
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-700 dark:text-slate-200">
              Tốc độ đọc ({settings.speechRate}x)
            </span>
            <input
              type="range"
              min={0.7}
              max={1.2}
              step={0.05}
              value={settings.speechRate}
              onChange={(e) => onChange({ ...settings, speechRate: Number(e.target.value) })}
              className="w-32 accent-indigo-600"
            />
          </div>

          {/* Daily Goal */}
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-700 dark:text-slate-200">Mục tiêu lượt ôn/ngày</span>
            <select
              value={settings.dailyGoal}
              onChange={(e) => onChange({ ...settings, dailyGoal: Number(e.target.value) })}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {[10, 20, 30, 50, 80].map((n) => (
                <option key={n} value={n}>
                  {n} lượt / ngày
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            onClick={() => {
              if (
                window.confirm(
                  'Khôi phục dữ liệu về bộ từ mặc định ban đầu và xóa toàn bộ tiến độ hiện tại?',
                )
              ) {
                onResetAllData();
                onClose();
              }
            }}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 py-2.5 text-xs font-bold text-rose-500 hover:bg-rose-500 hover:text-white"
          >
            <Trash2 className="h-3.5 w-3.5" /> Reset toàn bộ dữ liệu về mặc định
          </button>
        </div>
      </div>
    </div>
  );
};
