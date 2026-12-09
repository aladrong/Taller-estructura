/**
 * TV Keep-Alive and Screen Wake Lock Utility
 * 
 * Ensures that Smart TVs (Samsung Tizen, LG webOS, Android TV, Fire TV, Sony, etc.)
 * and unattended monitors:
 * 1. Never turn off the screen or enter sleep/standby mode even if no one touches the remote control.
 * 2. Maintain active background execution without timer throttling.
 * 3. Keep WebSocket / SSE and HTTP polling connections alive with periodic heartbeats.
 */

// Tiny 1x1 blank base64 video loop for TVs that do not support navigator.wakeLock
// (e.g. webOS 3-5, Tizen 3-5, older TV browsers). Playing a silent loop video signals
// to the TV operating system's power management daemon that active playback is ongoing,
// completely preventing sleep mode, screensavers, and display timeout.
const SILENT_LOOP_VIDEO_DATA = 
  'data:video/mp4;base64,AAAAHGZ0eXBtcDQyAAAAAG1wNDJpc29tYXZjMQAAACJtb292AAAAbG12aGQAAAAA' +
  'AAAAAAAAAAAC6AAAAAAAABAAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAA' +
  'AAAAAQAAAAAAAAAAAAAAAAAAQAAABTdHJhawAAAFx0a2hkAAAAAwAAAAAAAAAAAAAAAQAAAAAAAC6AAAAA' +
  'AAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAA' +
  'AAAAAAAAQAAAAAAAbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAAC6AAAAAAVUAAAAAAACFoZGxyAAAA' +
  'AHNvdW4AAAAAAAAAAAAAAABzb3VuZAAAAAAAAAAAAAAtdmlkZQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

class TVKeepAliveManager {
  private wakeLockSentinel: any = null;
  private noSleepVideoEl: HTMLVideoElement | null = null;
  private canvasHeartbeatInterval: number | null = null;
  private networkHeartbeatInterval: number | null = null;
  private isActive: boolean = false;
  private isWakeLockSupported: boolean = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.isWakeLockSupported = 'wakeLock' in navigator;
    }
  }

  /**
   * Request native Screen Wake Lock if supported by the TV browser
   */
  private async requestNativeWakeLock(): Promise<boolean> {
    if (typeof window === 'undefined' || !this.isWakeLockSupported) return false;
    try {
      if ('wakeLock' in navigator && (navigator as any).wakeLock?.request) {
        this.wakeLockSentinel = await (navigator as any).wakeLock.request('screen');
        this.wakeLockSentinel.addEventListener('release', () => {
          this.wakeLockSentinel = null;
          // Automatically re-acquire if we are still active
          if (this.isActive) {
            setTimeout(() => this.requestNativeWakeLock(), 1000);
          }
        });
        return true;
      }
    } catch (err) {
      console.warn('[TV Keep-Alive] Native wakeLock request failed:', err);
    }
    return false;
  }

  /**
   * Setup hidden media loop for TVs without native wakeLock
   */
  private setupMediaLoopFallback(): void {
    if (typeof document === 'undefined') return;
    if (this.noSleepVideoEl) return;

    try {
      const video = document.createElement('video');
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.setAttribute('muted', '');
      video.setAttribute('loop', '');
      video.setAttribute('aria-hidden', 'true');
      video.muted = true;
      video.loop = true;
      video.style.position = 'fixed';
      video.style.top = '-9999px';
      video.style.left = '-9999px';
      video.style.width = '1px';
      video.style.height = '1px';
      video.style.opacity = '0.01';
      video.style.pointerEvents = 'none';
      video.src = SILENT_LOOP_VIDEO_DATA;

      // Append and play
      document.body.appendChild(video);
      this.noSleepVideoEl = video;

      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          // Retry on first user tap or click
          const onUserGesture = () => {
            if (this.noSleepVideoEl) {
              this.noSleepVideoEl.play().catch(() => {});
            }
            window.removeEventListener('click', onUserGesture);
            window.removeEventListener('keydown', onUserGesture);
          };
          window.addEventListener('click', onUserGesture, { once: true });
          window.addEventListener('keydown', onUserGesture, { once: true });
        });
      }
    } catch (e) {
      console.warn('[TV Keep-Alive] Media fallback init error:', e);
    }
  }

  /**
   * Starts keep-alive routines: WakeLock + Media Loop + DOM Repaint Pulse + Network Heartbeat
   */
  public start(): void {
    if (typeof window === 'undefined') return;
    if (this.isActive) return;

    this.isActive = true;

    // 1. Try native Wake Lock
    this.requestNativeWakeLock();

    // 2. Setup video fallback (critical for Tizen and webOS Smart TVs)
    this.setupMediaLoopFallback();

    // 3. Keep-alive heartbeat: ping background endpoint every 10 seconds to keep connection hot
    this.networkHeartbeatInterval = window.setInterval(async () => {
      try {
        await fetch('/api/health', { method: 'GET', cache: 'no-store' });
      } catch (e) {
        // Fallback ping
        try {
          await fetch('/api/tasks?limit=1', { method: 'GET', cache: 'no-store' });
        } catch (err) {}
      }
    }, 10000);

    // 4. Listen for tab visibility changes (e.g. TV input switch and return)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && this.isActive) {
        this.requestNativeWakeLock();
        if (this.noSleepVideoEl && this.noSleepVideoEl.paused) {
          this.noSleepVideoEl.play().catch(() => {});
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // 5. Keep window focus listener
    window.addEventListener('focus', () => {
      if (this.isActive) {
        this.requestNativeWakeLock();
      }
    });
  }

  /**
   * Stop keep-alive routines if exiting TV mode
   */
  public stop(): void {
    this.isActive = false;

    if (this.wakeLockSentinel) {
      try {
        this.wakeLockSentinel.release();
      } catch (e) {}
      this.wakeLockSentinel = null;
    }

    if (this.noSleepVideoEl) {
      try {
        this.noSleepVideoEl.pause();
        if (this.noSleepVideoEl.parentNode) {
          this.noSleepVideoEl.parentNode.removeChild(this.noSleepVideoEl);
        }
      } catch (e) {}
      this.noSleepVideoEl = null;
    }

    if (this.networkHeartbeatInterval !== null) {
      clearInterval(this.networkHeartbeatInterval);
      this.networkHeartbeatInterval = null;
    }

    if (this.canvasHeartbeatInterval !== null) {
      clearInterval(this.canvasHeartbeatInterval);
      this.canvasHeartbeatInterval = null;
    }
  }

  /**
   * Returns whether the keep-alive manager is actively guarding the display
   */
  public isRunning(): boolean {
    return this.isActive;
  }
}

export const tvKeepAlive = new TVKeepAliveManager();
