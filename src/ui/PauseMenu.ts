import './hud.css';

export interface PauseActions {
  onResume: () => void;
  onMarket: () => void;
}

/** Pause overlay with Resume and Back to market. */
export class PauseMenu {
  private readonly root = document.createElement('div');

  constructor(actions: PauseActions) {
    this.root.className = 'pause';
    const box = document.createElement('div');
    box.className = 'pause-box';
    const title = document.createElement('h2');
    title.textContent = 'Paused';
    const resume = this.button('Resume', actions.onResume);
    const market = this.button('Back to market', actions.onMarket);
    const hint = document.createElement('div');
    hint.className = 'pause-hint';
    hint.textContent = 'P or Esc to resume';
    box.append(title, resume, market, hint);
    this.root.appendChild(box);
    document.body.appendChild(this.root);
  }

  get visible(): boolean {
    return this.root.classList.contains('open');
  }

  show(): void {
    this.root.classList.add('open');
  }

  hide(): void {
    this.root.classList.remove('open');
  }

  dispose(): void {
    this.root.remove();
  }

  private button(label: string, onClick: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }
}
