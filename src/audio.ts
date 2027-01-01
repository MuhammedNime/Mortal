/**
 * Web Audio API counterpart to AudioOutput.java.
 * Manages audio context state respecting mute, volume, pause, menu, and edit flags.
 */
export class AudioEngine {
  private context: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private muted = false;
  private volume = 0.8;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.context) {
      this.context = new AudioCtx();
      this.gainNode = this.context.createGain();
      this.gainNode.gain.value = this.muted ? 0 : this.volume;
      this.gainNode.connect(this.context.destination);
    }
    if (this.context.state === 'suspended') {
      this.context.resume().catch(() => {
        // Ignore autoplay restrictions until user gesture
      });
    }
    return this.context;
  }

  public configure(muted: boolean, volume: number): void {
    this.muted = muted;
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.gainNode && this.context) {
      this.gainNode.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.context.currentTime, 0.015);
    }
  }

  public playFeedbackTone(frequency = 520, durationSec = 0.045): void {
    if (this.muted || this.volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.gainNode) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(frequency, now);
    env.gain.setValueAtTime(0.08, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(env);
    env.connect(this.gainNode);
    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  }

  public dispose(): void {
    if (this.context) {
      this.context.close().catch(() => {});
      this.context = null;
      this.gainNode = null;
    }
  }
}
