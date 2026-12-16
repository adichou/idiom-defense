/** 预览音频由本地振荡器生成，无需网络或额外音频包。 */
export class i_GameAudio {
  private context: AudioContext | null = null;
  private bgm = true;
  private sfx = true;
  private active = false;
  private note = 0;
  private next = 0;

  unlock(): void {
    if (!this.context) {
      try {
        this.context = new AudioContext();
      } catch {
        return;
      }
    }
    void this.context.resume();
    if (this.next === 0) {
      this.next = window.setInterval(() => {
        if (!this.active || !this.bgm || this.context?.state !== "running")
          return;
        const notes = [261.63, 293.66, 329.63, 392, 440, 392, 329.63, 293.66];
        this.tone(notes[this.note++ % notes.length] / 2, 0.65, 0.012);
      }, 850);
    }
  }
  configure(bgm: boolean, sfx: boolean, active: boolean): void {
    this.bgm = bgm;
    this.sfx = sfx;
    this.active = active;
  }
  suspend(): void {
    void this.context?.suspend();
  }
  event(type: string): void {
    if (!this.sfx) return;
    const sounds: Record<string, number> = {
      hit: 659,
      placed: 440,
      merged: 880,
      baseHpChanged: 146,
      win: 1046,
      lose: 196,
      generalAttack: 300,
    };
    if (sounds[type])
      this.tone(
        sounds[type],
        type === "generalAttack" ? 0.025 : 0.18,
        type === "generalAttack" ? 0.006 : 0.045,
      );
  }
  private tone(frequency: number, duration: number, volume: number): void {
    const c = this.context;
    if (!c || c.state !== "running") return;
    const oscillator = c.createOscillator(),
      gain = c.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(c.destination);
    oscillator.start();
    oscillator.stop(c.currentTime + duration);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
  }
}
