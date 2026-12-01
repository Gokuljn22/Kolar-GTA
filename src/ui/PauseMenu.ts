import './hud.css';

export interface PauseActions {
  onResume: () => void;
  onMarket: () => void;
}

export interface SensitivitySlider {
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}

/** Pause overlay with Resume, Back to market and a mouse sensitivity slider. */
export class PauseMenu {
  private readonly root = document.createElement('div');

  constructor(actions: PauseActions, slider: SensitivitySlider) {
    this.root.className = 'pause';
    const box = document.createElement('div');
    box.className = 'pause-box';
    const title = document.createElement('h2');
    title.textContent = 'Avani Ramayana – Paused';
    const resume = this.button('Resume', actions.onResume);
    const market = this.button('Back to market', actions.onMarket);
    const hint = document.createElement('div');
    hint.className = 'pause-hint';
    hint.textContent = 'P or Esc to resume';
    box.append(title, resume, market, this.slider(slider), hint);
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

  private slider(cfg: SensitivitySlider): HTMLElement {
    const row = document.createElement('label');
    row.className = 'pause-slider';
    const text = document.createElement('span');
    const show = (v: number): void => {
      text.textContent = `Mouse sensitivity ${v.toFixed(1)}`;
    };
    const range = document.createElement('input');
    range.type = 'range';
    range.min = String(cfg.min);
    range.max = String(cfg.max);
    range.step = String(cfg.step);
    range.value = String(cfg.value);
    show(cfg.value);
    range.addEventListener('input', () => {
      const v = Number(range.value);
      show(v);
      cfg.onChange(v);
    });
    row.append(text, range);
    return row;
  }
}
