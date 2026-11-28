import type { NotificationLogItem, NotificationSettings } from '../types/discipline';
import {
  isTauriRuntime,
  requestNativeDesktopNotificationPermission,
  sendNativeDesktopNotification,
} from './tauriBridge';

export type SoundKind = NotificationLogItem['severity'];

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => undefined);
  }
  return sharedAudioCtx;
}

export function playCueSound(kind: SoundKind, volume = 0.65): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const patterns: Record<SoundKind, Array<{ freq: number; delay: number; dur: number; type: OscillatorType }>> = {
    info: [
      { freq: 523.25, delay: 0, dur: 0.12, type: 'sine' },
      { freq: 659.25, delay: 0.11, dur: 0.16, type: 'sine' },
    ],
    spike: [
      { freq: 440, delay: 0, dur: 0.11, type: 'triangle' },
      { freq: 587.33, delay: 0.1, dur: 0.12, type: 'triangle' },
      { freq: 880, delay: 0.21, dur: 0.22, type: 'triangle' },
    ],
    window: [
      { freq: 587.33, delay: 0, dur: 0.1, type: 'sine' },
      { freq: 783.99, delay: 0.09, dur: 0.12, type: 'sine' },
      { freq: 1046.5, delay: 0.18, dur: 0.28, type: 'triangle' },
    ],
    reminder: [
      { freq: 392.0, delay: 0, dur: 0.14, type: 'sine' },
      { freq: 523.25, delay: 0.14, dur: 0.2, type: 'sine' },
    ],
  };

  const now = ctx.currentTime;
  const gainLevel = Math.max(0.05, Math.min(0.4, volume * 0.35));

  for (const note of patterns[kind]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = note.type;
    osc.frequency.setValueAtTime(note.freq, now + note.delay);

    gain.gain.setValueAtTime(0.0001, now + note.delay);
    gain.gain.exponentialRampToValueAtTime(gainLevel, now + note.delay + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + note.delay + note.dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + note.delay);
    osc.stop(now + note.delay + note.dur + 0.02);
  }
}

export function speakCue(text: string, volume = 0.7): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.04;
    utterance.pitch = 1.0;
    utterance.volume = Math.max(0.1, Math.min(1, volume));
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on restricted platforms
  }
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (isTauriRuntime()) {
    return 'granted';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (isTauriRuntime()) {
    return requestNativeDesktopNotificationPermission();
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function sendBrowserNotification(title: string, body: string, tag?: string): Promise<boolean> {
  if (isTauriRuntime()) {
    return sendNativeDesktopNotification(title, body);
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const options: NotificationOptions = {
    body,
    icon: '/icon.svg',
    badge: '/icon.svg',
    tag: tag || `disciplinegg-${Date.now()}`,
    silent: false,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export function announceToScreenReader(message: string): void {
  if (typeof document === 'undefined') return;
  const docWithNotify = document as Document & {
    ariaNotify?: (text: string, options?: { priority?: 'normal' | 'high' }) => void;
  };
  if (typeof docWithNotify.ariaNotify === 'function') {
    docWithNotify.ariaNotify(message, { priority: 'normal' });
    return;
  }
  const region = document.getElementById('dgg-live-announcer');
  if (region) {
    region.textContent = '';
    requestAnimationFrame(() => {
      region.textContent = message;
    });
  }
}

export async function triggerMultiChannelAlert(params: {
  title: string;
  body: string;
  voiceText?: string;
  severity: SoundKind;
  settings: NotificationSettings;
  tag?: string;
}): Promise<void> {
  const { title, body, voiceText, severity, settings, tag } = params;

  if (settings.soundEnabled) {
    playCueSound(severity, settings.volume);
  }
  if (settings.voiceEnabled && (voiceText || body)) {
    speakCue(voiceText || `${title}. ${body}`, settings.volume);
  }
  if (settings.browserEnabled) {
    await sendBrowserNotification(title, body, tag);
  }
  announceToScreenReader(`${title}. ${body}`);
}
