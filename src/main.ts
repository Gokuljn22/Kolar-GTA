import { Game } from './app/Game';
import { Stage } from './app/Stage';
import { View } from './app/View';
import { DEFS } from './app/defs';
import { GameLoop } from './core/GameLoop';
import { HUD_CONFIG, LOOP_CONFIG } from './data/config';
import { InputManager } from './engine/input';
import { Hud } from './ui/Hud';
import { buildHudModel } from './ui/hudModel';
import { PauseMenu } from './ui/PauseMenu';

const stage = new Stage();
const game = new Game();
const view = new View(stage, game);
const input = new InputManager(DEFS.controls);
const hud = new Hud(game.bus, HUD_CONFIG);

let paused = false;
const setPaused = (p: boolean): void => {
  paused = p;
  if (p) pauseMenu.show();
  else pauseMenu.hide();
  view.setPaused(p);
};
const pauseMenu = new PauseMenu({
  onResume: () => setPaused(false),
  onMarket: () => {
    game.backToMarket();
    setPaused(false);
  },
});

let frameDt = 0;
const loop = new GameLoop(
  LOOP_CONFIG,
  (step) => {
    game.step(step, {
      drive: input.read(),
      run: input.isHeld('run'),
      enter: input.consumePress('enter'),
      horn: input.consumePress('horn'),
      camYaw: view.cameraYaw,
    });
  },
  (alpha) => {
    view.render(alpha, frameDt, input.consumeDrag());
    const env = {
      hour: view.atmosphere.clock.hour,
      rain: view.atmosphere.weather.raining,
      heat: game.heat.heat,
      heatName: game.heat.name,
    };
    hud.render(
      buildHudModel(
        game.missions.snapshot(),
        game.player.sample(),
        game.wallet.money,
        DEFS.mission,
        env,
        game.player.prompt(),
      ),
    );
  },
);

let last = performance.now();
stage.renderer.setAnimationLoop((now: number) => {
  const real = (now - last) / 1000;
  last = now;
  if (input.consumePress('pause')) setPaused(!paused);
  if (input.consumePress('rain') && !paused) view.atmosphere.weather.toggle();
  if (paused) {
    input.consumePress('horn');
    input.consumePress('enter');
  }
  frameDt = paused ? 0 : real;
  loop.frame(frameDt);
});

import.meta.hot?.dispose(() => {
  stage.renderer.setAnimationLoop(null);
  [input, hud, pauseMenu, view, game, stage].forEach((s) => s.dispose());
  loop.dispose();
});
