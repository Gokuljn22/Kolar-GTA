import type { EventBus } from '../core/EventBus';
import type { GameEvents, MoneyStorage } from '../core/missionTypes';

/** Holds the player's money; adds delivery pay and persists through a storage adapter. */
export class WalletSystem {
  money = 0;
  private readonly off: () => void;

  constructor(
    private readonly bus: EventBus<GameEvents>,
    private readonly store: MoneyStorage,
  ) {
    this.off = bus.on('mission:delivered', ({ pay }) => this.add(pay));
  }

  async load(): Promise<void> {
    this.money = await this.store.load();
    this.bus.emit('money:changed', { money: this.money });
  }

  dispose(): void {
    this.off();
  }

  private add(amount: number): void {
    this.money += amount;
    this.bus.emit('money:changed', { money: this.money });
    this.store.save(this.money).catch(() => undefined);
  }
}
