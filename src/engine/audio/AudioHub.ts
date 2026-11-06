/** One shared AudioContext. Browsers only allow audio after a user gesture, so it is created on the first key or click. */
export class AudioHub {
  private ctx: AudioContext | null = null;
  private readonly unlock = (): void => {
    if (!this.ctx && typeof AudioContext !== 'undefined') this.ctx = new AudioContext();
    void this.ctx?.resume();
  };

  constructor(private readonly target: Window = window) {
    target.addEventListener('keydown', this.unlock);
    target.addEventListener('pointerdown', this.unlock);
  }

  get context(): AudioContext | null {
    return this.ctx;
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    void this.ctx?.resume();
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.unlock);
    this.target.removeEventListener('pointerdown', this.unlock);
    void this.ctx?.close();
    this.ctx = null;
  }
}
