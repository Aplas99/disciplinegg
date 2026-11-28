import {
  Bell,
  BellRing,
  CheckCheck,
  Clock,
  Download,
  Flame,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  Volume2,
  Zap,
} from 'lucide-react';
import { useRef, useState } from 'react';
import {
  exportDisciplineStateJson,
  parseImportedDisciplineState,
} from '../services/storage';
import type {
  DisciplineState,
  LiveCueRule,
  NotificationLogItem,
  NotificationSettings,
  ScheduledReminder,
} from '../types/discipline';
import { formatGameTime, parseGameTime } from '../utils/disciplineEngine';

interface NotificationsViewProps {
  state: DisciplineState;
  browserPerm: NotificationPermission | 'unsupported';
  onEnableBrowser: () => void;
  onUpdateSettings: (patch: Partial<NotificationSettings>) => void;
  onTestAlert: (params: {
    title: string;
    body: string;
    voiceText?: string;
    severity: NotificationLogItem['severity'];
    source: NotificationLogItem['source'];
  }) => void;
  onToggleLiveCue: (id: string) => void;
  onUpsertLiveCue: (cue: LiveCueRule) => void;
  onDeleteLiveCue: (id: string) => void;
  onToggleReminder: (id: string) => void;
  onUpsertReminder: (reminder: ScheduledReminder) => void;
  onDeleteReminder: (id: string) => void;
  onMarkAllRead: () => void;
  onClearLog: () => void;
  onImportState: (next: DisciplineState) => void;
  onResetSeed: () => void;
}

export function NotificationsView({
  state,
  browserPerm,
  onEnableBrowser,
  onUpdateSettings,
  onTestAlert,
  onToggleLiveCue,
  onUpsertLiveCue,
  onDeleteLiveCue,
  onToggleReminder,
  onUpsertReminder,
  onDeleteReminder,
  onMarkAllRead,
  onClearLog,
  onImportState,
  onResetSeed,
}: NotificationsViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  // Add reminder form state
  const [remTitle, setRemTitle] = useState('');
  const [remMessage, setRemMessage] = useState('');
  const [remKind, setRemKind] = useState<ScheduledReminder['kind']>('daily-time');
  const [remTime, setRemTime] = useState('20:00');
  const [remInterval, setRemInterval] = useState(45);

  // Add live cue form state
  const [cueLabel, setCueLabel] = useState('');
  const [cueTime, setCueTime] = useState('07:45');
  const [cueCategory, setCueCategory] = useState<LiveCueRule['category']>('custom');
  const [cueMessage, setCueMessage] = useState('');

  const handleAddReminder = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    onUpsertReminder({
      id: `rem-${Date.now()}`,
      title: remTitle.trim(),
      message: remMessage.trim(),
      kind: remKind,
      timeOfDay: remKind === 'daily-time' ? remTime : undefined,
      intervalMinutes: remKind === 'interval-minutes' ? Math.max(5, remInterval) : undefined,
      category: 'matchup-drill',
      enabled: true,
    });
    setRemTitle('');
    setRemMessage('');
  };

  const handleAddCue = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    const secs = parseGameTime(cueTime);
    if (secs === null) return;
    onUpsertLiveCue({
      id: `cue-${Date.now()}`,
      label: cueLabel.trim(),
      triggerAtSec: secs,
      category: cueCategory,
      message: cueMessage.trim(),
      voiceText: cueMessage.trim(),
      enabled: true,
    });
    setCueLabel('');
    setCueMessage('');
  };

  const handleExport = () => {
    const json = exportDisciplineStateJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `disciplinegg-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseImportedDisciplineState(text);
    if (!parsed) {
      setImportFeedback('Invalid DisciplineGG backup file.');
      return;
    }
    onImportState(parsed);
    setImportFeedback('Backup imported successfully!');
    e.target.value = '';
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Notifications & Accountability Scheduler</h1>
          <p className="page-subtitle">
            Configure browser alerts, Hextech audio chimes, optional voice callouts, live game cues, and daily reminders.
          </p>
        </div>
        <div className="action-row">
          <button type="button" className="btn btn-sm" onClick={handleExport}>
            <Download size={14} aria-hidden="true" /> Export JSON
          </button>
          <button type="button" className="btn btn-sm" onClick={() => fileInputRef.current?.click()}>
            <Upload size={14} aria-hidden="true" /> Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
        </div>
      </div>

      {importFeedback ? <div className="pill pill-teal">{importFeedback}</div> : null}

      {/* Channel Deck */}
      <div className="grid-2">
        <section className="card card-accent-teal stack-md">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h2 className="card-title">
              <BellRing size={18} color="var(--teal)" aria-hidden="true" />
              Alert Channels & Audio Deck
            </h2>
            <span className={`pill ${browserPerm === 'granted' ? 'pill-success' : 'pill-gold'}`}>
              Browser: {browserPerm}
            </span>
          </div>

          <div className="stack-sm">
            <div className="info-block" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>OS / Browser Notifications</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Pops up even when the browser tab is in the background or on a 2nd monitor.
                </div>
              </div>
              {browserPerm === 'granted' ? (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={state.settings.browserEnabled}
                    onChange={(e) => onUpdateSettings({ browserEnabled: e.target.checked })}
                  />
                  <span>{state.settings.browserEnabled ? 'On' : 'Off'}</span>
                </label>
              ) : (
                <button type="button" className="btn btn-teal btn-sm" onClick={onEnableBrowser}>
                  Enable
                </button>
              )}
            </div>

            <div className="info-block" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>Synthesized Tactical Chimes</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Distinct audio tones for Level 6 spikes, 1st-item fight windows, and reminders.
                </div>
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={state.settings.soundEnabled}
                  onChange={(e) => onUpdateSettings({ soundEnabled: e.target.checked })}
                />
                <span>{state.settings.soundEnabled ? 'On' : 'Off'}</span>
              </label>
            </div>

            <div className="info-block" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>Spoken Voice Callouts (Web Speech)</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Hands-free audio cues so you never have to take your eyes off CSing.
                </div>
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={state.settings.voiceEnabled}
                  onChange={(e) => onUpdateSettings({ voiceEnabled: e.target.checked })}
                />
                <span>{state.settings.voiceEnabled ? 'On' : 'Off'}</span>
              </label>
            </div>

            <div className="info-block" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
              <label htmlFor="cue-volume" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.86rem' }}>
                <Volume2 size={16} aria-hidden="true" /> Cue Volume ({Math.round(state.settings.volume * 100)}%)
              </label>
              <input
                id="cue-volume"
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={state.settings.volume}
                onChange={(e) => onUpdateSettings({ volume: Number(e.target.value) })}
              />
            </div>

            <div className="info-block" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
              <span style={{ fontWeight: 700, fontSize: '0.86rem' }}>Color Scheme</span>
              <div className="segmented" role="group" aria-label="Color theme">
                {(['dark', 'light', 'system'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={state.settings.themePreference === t ? 'active' : ''}
                    onClick={() => onUpdateSettings({ themePreference: t })}
                  >
                    {t[0].toUpperCase() + t.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="action-row">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                onTestAlert({
                  title: 'TEST · Level 6 Power Spike Imminent',
                  body: 'Wave 6 melee #1 hits Level 6! Check enemy HP and hold key CC.',
                  voiceText: 'Level six power spike incoming on next wave.',
                  severity: 'spike',
                  source: 'live-hud',
                })
              }
            >
              <Zap size={14} color="var(--gold)" aria-hidden="true" /> Test Level 6 Alert
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                onTestAlert({
                  title: 'TEST · 1st Item Fight Window OPEN',
                  body: 'Malignance completed! Shove mid, sweep river, and force a 2v2 skirmish.',
                  voiceText: 'First item bought. Fight window open. Look for river skirmish.',
                  severity: 'window',
                  source: 'live-hud',
                })
              }
            >
              <Flame size={14} color="var(--teal)" aria-hidden="true" /> Test 1st Item Alert
            </button>
          </div>
        </section>

        {/* Notification History Inbox */}
        <section className="card stack-md">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h2 className="card-title">
              <Bell size={18} color="var(--gold)" aria-hidden="true" />
              Notification Log ({state.notificationLog.length})
            </h2>
            <div className="action-row">
              <button type="button" className="btn btn-ghost btn-sm" onClick={onMarkAllRead}>
                <CheckCheck size={14} aria-hidden="true" /> Mark Read
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClearLog}>
                Clear
              </button>
            </div>
          </div>

          <div className="stack-sm" style={{ maxHeight: '380px', overflowY: 'auto' }}>
            {state.notificationLog.length === 0 ? (
              <div className="info-block" style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                No notifications recorded yet. Test an alert or run the Live Game HUD.
              </div>
            ) : (
              state.notificationLog.map((n) => (
                <div
                  key={n.id}
                  className="info-block"
                  style={{
                    borderColor: !n.read ? 'var(--border-strong)' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <strong style={{ fontSize: '0.86rem' }}>{n.title}</strong>
                    <span className="tabular" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                      {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>{n.body}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Scheduled Reminders + Live Match Cues */}
      <div className="grid-2">
        {/* Recurring Accountability Reminders */}
        <section className="card stack-md">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h2 className="card-title">
              <Clock size={18} color="var(--purple)" aria-hidden="true" />
              Scheduled Accountability Reminders
            </h2>
          </div>

          <div className="stack-sm">
            {state.reminders.map((rem) => (
              <div key={rem.id} className="info-block stack-sm">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <div>
                    <strong style={{ fontSize: '0.88rem' }}>{rem.title}</strong>
                    <span className="pill pill-purple tabular" style={{ marginLeft: '0.45rem' }}>
                      {rem.kind === 'daily-time' ? `Daily @ ${rem.timeOfDay}` : `Every ${rem.intervalMinutes}m`}
                    </span>
                  </div>
                  <div className="action-row">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() =>
                        onTestAlert({
                          title: rem.title,
                          body: rem.message,
                          severity: 'reminder',
                          source: 'scheduler',
                        })
                      }
                    >
                      Fire Now
                    </button>
                    <input
                      type="checkbox"
                      aria-label={`Toggle ${rem.title}`}
                      checked={rem.enabled}
                      onChange={() => onToggleReminder(rem.id)}
                    />
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      aria-label={`Delete ${rem.title}`}
                      onClick={() => onDeleteReminder(rem.id)}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <p style={{ fontSize: '0.81rem', color: 'var(--text-muted)' }}>{rem.message}</p>
              </div>
            ))}
          </div>

          <form className="info-block stack-sm" onSubmit={handleAddReminder}>
            <div className="info-block-label">Add New Scheduled Reminder</div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="rem-title">Title</label>
                <input
                  id="rem-title"
                  className="input"
                  required
                  placeholder="e.g. VOD Level 6 Audit"
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  data-error="rem-title-err"
                />
                <span id="rem-title-err" className="error-msg">
                  Error: Enter a reminder title.
                </span>
              </div>
              <div className="field">
                <label htmlFor="rem-kind">Schedule Type</label>
                <select
                  id="rem-kind"
                  className="select"
                  value={remKind}
                  onChange={(e) => setRemKind(e.target.value as ScheduledReminder['kind'])}
                >
                  <option value="daily-time">Daily Time (HH:MM)</option>
                  <option value="interval-minutes">Repeating Interval (Minutes)</option>
                </select>
              </div>
              {remKind === 'daily-time' ? (
                <div className="field">
                  <label htmlFor="rem-time">Time of Day</label>
                  <input
                    id="rem-time"
                    type="time"
                    className="input"
                    required
                    value={remTime}
                    onChange={(e) => setRemTime(e.target.value)}
                  />
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="rem-interval">Every N Minutes</label>
                  <input
                    id="rem-interval"
                    type="number"
                    min={5}
                    max={240}
                    className="input"
                    required
                    value={remInterval}
                    onChange={(e) => setRemInterval(Number(e.target.value) || 30)}
                  />
                </div>
              )}
              <div className="field full">
                <label htmlFor="rem-msg">Reminder Message</label>
                <input
                  id="rem-msg"
                  className="input"
                  required
                  placeholder="What discipline action should this prompt?"
                  value={remMessage}
                  onChange={(e) => setRemMessage(e.target.value)}
                  data-error="rem-msg-err"
                />
                <span id="rem-msg-err" className="error-msg">
                  Error: Enter a prompt message.
                </span>
              </div>
            </div>
            <button type="submit" className="btn btn-sm btn-primary" style={{ alignSelf: 'flex-start' }}>
              <Plus size={14} aria-hidden="true" /> Add Reminder
            </button>
          </form>
        </section>

        {/* Live Match Cue Rules */}
        <section className="card stack-md">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h2 className="card-title">
              <Zap size={18} color="var(--gold)" aria-hidden="true" />
              Live Game Cue Rules
            </h2>
          </div>

          <div className="stack-sm">
            {state.liveCues.map((cue) => (
              <div key={cue.id} className="info-block" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <span className="pill pill-gold tabular">{formatGameTime(cue.triggerAtSec)}</span>
                    <strong style={{ fontSize: '0.86rem' }}>{cue.label}</strong>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                    {cue.message}
                  </div>
                </div>
                <div className="action-row">
                  <input
                    type="checkbox"
                    aria-label={`Toggle ${cue.label}`}
                    checked={cue.enabled}
                    onChange={() => onToggleLiveCue(cue.id)}
                  />
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    aria-label={`Delete ${cue.label}`}
                    onClick={() => onDeleteLiveCue(cue.id)}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form className="info-block stack-sm" onSubmit={handleAddCue}>
            <div className="info-block-label">Add Custom Live Match Cue</div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="cue-label">Cue Name</label>
                <input
                  id="cue-label"
                  className="input"
                  required
                  placeholder="e.g. Cannon Wave Reset Check"
                  value={cueLabel}
                  onChange={(e) => setCueLabel(e.target.value)}
                  data-error="cue-label-err"
                />
                <span id="cue-label-err" className="error-msg">
                  Error: Enter a cue name.
                </span>
              </div>
              <div className="field">
                <label htmlFor="cue-time">Trigger Time (MM:SS)</label>
                <input
                  id="cue-time"
                  className="input"
                  required
                  pattern="\d{1,2}:[0-5]\d"
                  placeholder="07:45"
                  value={cueTime}
                  onChange={(e) => setCueTime(e.target.value)}
                  data-error="cue-time-err"
                />
                <span id="cue-time-err" className="error-msg">
                  Error: Use MM:SS format (e.g. 07:45).
                </span>
              </div>
              <div className="field">
                <label htmlFor="cue-cat">Category</label>
                <select
                  id="cue-cat"
                  className="select"
                  value={cueCategory}
                  onChange={(e) => setCueCategory(e.target.value as LiveCueRule['category'])}
                >
                  <option value="level6">Level 6 Spike</option>
                  <option value="first-item">First Item Window</option>
                  <option value="wave">Wave Control</option>
                  <option value="objective">Objective</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
              <div className="field full">
                <label htmlFor="cue-msg">Alert Message</label>
                <input
                  id="cue-msg"
                  className="input"
                  required
                  placeholder="Message displayed & spoken at trigger time"
                  value={cueMessage}
                  onChange={(e) => setCueMessage(e.target.value)}
                  data-error="cue-msg-err"
                />
                <span id="cue-msg-err" className="error-msg">
                  Error: Enter an alert message.
                </span>
              </div>
            </div>
            <button type="submit" className="btn btn-sm btn-primary" style={{ alignSelf: 'flex-start' }}>
              <Plus size={14} aria-hidden="true" /> Add Live Cue
            </button>
          </form>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onResetSeed}>
              <RotateCcw size={13} aria-hidden="true" /> Restore Starter Mid Pool Data
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
