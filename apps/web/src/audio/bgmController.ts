import { findTrack, type MusicChannel } from './musicCatalog';
import { loadSettings, subscribeSettings, type GameSettings } from './settingsStore';

/** Lobby ↔ battle track swaps */
const CROSSFADE_MS = 1400;
/** Mute / unmute only */
const MUTE_FADE_MS = 350;

type ChannelMode = MusicChannel | 'none';

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

function absUrl(src: string) {
  return new URL(src, window.location.origin).href;
}

function makeAudio(): HTMLAudioElement {
  const el = new Audio();
  el.loop = true;
  el.preload = 'auto';
  return el;
}

/**
 * Dual-element BGM player with crossfade.
 * Home channel plays outside /room; battle channel only on /room.
 */
class BgmController {
  private primary = makeAudio();
  private secondary = makeAudio();
  private active = this.primary;
  private idle = this.secondary;
  private preview = makeAudio();
  private fadeToken = 0;
  private unlocked = false;
  private channel: ChannelMode = 'none';
  private settings: GameSettings = loadSettings();
  private currentSrc = '';
  private previewingId: string | null = null;

  constructor() {
    this.preview.loop = false;
    subscribeSettings((s) => this.applySettings(s));
  }

  getPreviewingId() {
    return this.previewingId;
  }

  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    this.syncPlayback('soft');
  }

  setChannel(channel: ChannelMode) {
    if (this.channel === channel) {
      this.syncPlayback('soft');
      return;
    }
    this.channel = channel;
    this.stopPreview();
    this.syncPlayback('crossfade');
  }

  private applySettings(s: GameSettings) {
    const prev = this.settings;
    this.settings = s;

    if (!s.bgm) {
      this.fadeToSilence();
      return;
    }

    const turnedOn = !prev.bgm && s.bgm;
    const trackChanged =
      (this.channel === 'home' && prev.homeTrackId !== s.homeTrackId) ||
      (this.channel === 'battle' && prev.battleTrackId !== s.battleTrackId);

    if (turnedOn || trackChanged) {
      // Re-enable must actually call play(); do not only poke volume on a paused element.
      this.syncPlayback(turnedOn ? 'fadein' : 'crossfade');
      return;
    }

    if (prev.volume !== s.volume && !this.active.paused) {
      this.active.volume = this.targetVolume();
    }
  }

  private targetVolume() {
    if (!this.settings.bgm) return 0;
    return clamp01(this.settings.volume / 100);
  }

  private trackSrcFor(channel: MusicChannel): string | null {
    const id = channel === 'home' ? this.settings.homeTrackId : this.settings.battleTrackId;
    return findTrack(channel, id)?.src ?? null;
  }

  private syncPlayback(mode: 'soft' | 'fadein' | 'crossfade') {
    if (!this.unlocked) return;

    if (this.channel === 'none' || !this.settings.bgm) {
      this.fadeToSilence();
      return;
    }

    const src = this.trackSrcFor(this.channel);
    if (!src) {
      this.fadeToSilence();
      return;
    }

    const target = this.targetVolume();
    const activeAbs = this.active.src ? this.active.src : '';
    const wantAbs = absUrl(src);

    // Same buffer already loaded on active — just resume (fast mute→unmute path)
    if (activeAbs === wantAbs) {
      this.currentSrc = src;
      if (!this.active.paused) {
        this.active.volume = target;
        return;
      }
      void this.resumeFade(this.active, mode === 'soft' ? 0 : MUTE_FADE_MS, target);
      return;
    }

    // Idle already has the track buffered — swap without re-fetching
    if (this.idle.src === wantAbs) {
      void this.swapToIdle(src, mode === 'crossfade' ? CROSSFADE_MS : MUTE_FADE_MS, target);
      return;
    }

    void this.crossfadeTo(src, mode === 'crossfade' ? CROSSFADE_MS : MUTE_FADE_MS, target);
  }

  private async resumeFade(el: HTMLAudioElement, fadeMs: number, target: number) {
    const token = ++this.fadeToken;
    try {
      el.volume = fadeMs > 0 ? 0 : target;
      await el.play();
    } catch {
      return;
    }
    if (token !== this.fadeToken) return;
    if (fadeMs <= 0) {
      el.volume = target;
      return;
    }
    this.animateVolume(el, 0, target, fadeMs, token, () => {
      el.volume = target;
    });
  }

  private async swapToIdle(src: string, fadeMs: number, target: number) {
    const token = ++this.fadeToken;
    const next = this.idle;
    const prev = this.active;

    try {
      next.currentTime = 0;
      next.volume = fadeMs > 0 ? 0 : target;
      await next.play();
    } catch {
      return;
    }
    if (token !== this.fadeToken) return;

    this.idle = prev;
    this.active = next;
    this.currentSrc = src;

    if (fadeMs <= 0) {
      prev.pause();
      prev.volume = 0;
      next.volume = target;
      return;
    }

    const fromVol = prev.paused ? 0 : prev.volume;
    this.animateCross(prev, next, fromVol, target, fadeMs, token);
  }

  private async crossfadeTo(src: string, fadeMs: number, target: number) {
    const token = ++this.fadeToken;
    const next = this.idle;
    const prev = this.active;

    try {
      await this.ensureSrc(next, src);
      if (token !== this.fadeToken) return;
      next.currentTime = 0;
      next.volume = fadeMs > 0 ? 0 : target;
      await next.play();
    } catch {
      return;
    }

    if (token !== this.fadeToken) return;

    this.idle = prev;
    this.active = next;
    this.currentSrc = src;

    if (fadeMs <= 0) {
      prev.pause();
      prev.volume = 0;
      next.volume = target;
      return;
    }

    const fromVol = prev.paused ? 0 : prev.volume;
    this.animateCross(prev, next, fromVol, target, fadeMs, token);
  }

  private ensureSrc(el: HTMLAudioElement, src: string): Promise<void> {
    const want = absUrl(src);
    if (el.src === want && el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const onReady = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error('bgm load failed'));
      };
      const cleanup = () => {
        el.removeEventListener('canplay', onReady);
        el.removeEventListener('error', onError);
      };

      el.addEventListener('canplay', onReady, { once: true });
      el.addEventListener('error', onError, { once: true });

      if (el.src !== want) {
        el.src = src;
        el.load();
      } else if (el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        cleanup();
        resolve();
      }
    });
  }

  private fadeToSilence() {
    const token = ++this.fadeToken;
    const el = this.active;
    if (!el.src || el.paused) {
      this.currentSrc = '';
      return;
    }
    const from = el.volume;
    this.animateVolume(el, from, 0, MUTE_FADE_MS, token, () => {
      el.pause();
      el.volume = 0;
      // Keep el.src so unmute can resume without re-downloading multi-MB tracks.
      this.currentSrc = '';
    });
  }

  private animateCross(
    prev: HTMLAudioElement,
    next: HTMLAudioElement,
    fromVol: number,
    target: number,
    ms: number,
    token: number,
  ) {
    const start = performance.now();
    const tick = (now: number) => {
      if (token !== this.fadeToken) return;
      const t = clamp01((now - start) / ms);
      const eased = t * t * (3 - 2 * t);
      prev.volume = fromVol * (1 - eased);
      next.volume = target * eased;
      if (t < 1) {
        requestAnimationFrame(tick);
        return;
      }
      prev.pause();
      prev.volume = 0;
      next.volume = target;
    };
    requestAnimationFrame(tick);
  }

  private animateVolume(
    el: HTMLAudioElement,
    from: number,
    to: number,
    ms: number,
    token: number,
    done?: () => void,
  ) {
    const start = performance.now();
    const tick = (now: number) => {
      if (token !== this.fadeToken) return;
      const t = clamp01((now - start) / ms);
      const eased = t * t * (3 - 2 * t);
      el.volume = from + (to - from) * eased;
      if (t < 1) {
        requestAnimationFrame(tick);
        return;
      }
      el.volume = to;
      done?.();
    };
    requestAnimationFrame(tick);
  }

  async previewTrack(channel: MusicChannel, trackId: string) {
    this.unlock();
    const track = findTrack(channel, trackId);
    if (!track) return;

    if (this.previewingId === trackId && !this.preview.paused) {
      this.stopPreview();
      return;
    }

    if (!this.active.paused) {
      this.active.volume = Math.min(this.active.volume, 0.12);
    }

    this.preview.pause();
    this.previewingId = trackId;
    this.preview.src = track.src;
    this.preview.currentTime = 0;
    this.preview.volume = this.targetVolume() || 0.6;
    try {
      await this.preview.play();
    } catch {
      this.previewingId = null;
    }

    this.preview.onended = () => {
      this.previewingId = null;
      if (this.settings.bgm && this.channel !== 'none' && !this.active.paused) {
        this.active.volume = this.targetVolume();
      }
    };
  }

  stopPreview() {
    this.preview.pause();
    this.preview.removeAttribute('src');
    this.previewingId = null;
    if (this.settings.bgm && this.channel !== 'none' && !this.active.paused) {
      this.active.volume = this.targetVolume();
    }
  }
}

export const bgm = new BgmController();
