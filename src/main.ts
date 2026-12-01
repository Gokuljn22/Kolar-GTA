import { Game } from './app/Game';
import { Stage } from './app/Stage';
import { buildMinimapModel, buildMinimapWorld, MINIMAP_DEF } from './app/minimap';
import { View } from './app/View';
import { DEFS } from './app/defs';
import { GameLoop } from './core/GameLoop';
import { HUD_CONFIG, LOOP_CONFIG, MOUSE_CONFIG } from './data/config';
import { InputManager } from './engine/input';
import { MouseSettings } from './engine/MouseSettings';
import { DebugOverlay } from './ui/DebugOverlay';
import { Hud } from './ui/Hud';
import { Minimap } from './ui/Minimap';
import { buildHudModel } from './ui/hudModel';
import { PauseMenu } from './ui/PauseMenu';

const MS_PER_SECOND = 1000;
const stage = new Stage();
const game = new Game();
const mouse = new MouseSettings(MOUSE_CONFIG);
const view = new View(stage, game, mouse);
const input = new InputManager(DEFS.controls, stage.renderer.domElement);
const hud = new Hud(game.bus, HUD_CONFIG);
const minimap = new Minimap(MINIMAP_DEF, buildMinimapWorld());
hud.attach(minimap.canvas);
const debug = new DebugOverlay(HUD_CONFIG.debugSmoothing);
// Open the page with ?debug to start with the F3 overlay showing.
if (new URLSearchParams(window.location.search).has('debug')) {
  debug.toggle();
  // Lets test scripts reach the game (e.g. to move the player next to people).
  Object.assign(window, { avani: { game, view } });
}

let paused = false;
const setPaused = (p: boolean): void => {
  paused = p;
  if (p) {
    pauseMenu.show();
    input.unlock();
  } else {
    pauseMenu.hide();
    input.requestLock();
  }
  view.setPaused(p);
};
const pauseMenu = new PauseMenu(
  {
    onResume: () => setPaused(false),
    onMarket: () => {
      game.backToMarket();
      setPaused(false);
    },
  },
  {
    min: MOUSE_CONFIG.sensitivityMin,
    max: MOUSE_CONFIG.sensitivityMax,
    step: MOUSE_CONFIG.sensitivityStep,
    value: mouse.sensitivity,
    onChange: (v) => mouse.setSensitivity(v),
  },
);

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
    const look = input.consumeLook();
    view.render(alpha, frameDt, paused ? { dx: 0, dy: 0, wheel: 0 } : look);
    minimap.draw(buildMinimapModel(game, performance.now() / MS_PER_SECOND));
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
  // Esc makes the browser release the mouse (and may not send a key event): treat that as "pause".
  const pausePressed = input.consumePress('pause');
  const lockLost = input.consumeLockLost();
  if (lockLost && !paused) setPaused(true);
  else if (pausePressed) setPaused(!paused);
  hud.setLockHint(!input.isLocked && !paused);
  if (input.consumePress('debug')) debug.toggle();
  if (input.consumePress('rain') && !paused) view.atmosphere.weather.toggle();
  if (paused) {
    input.consumePress('horn');
    input.consumePress('enter');
  }
  frameDt = paused ? 0 : real;
  loop.frame(frameDt);
  const stats = view.renderStats;
  debug.update(real, stats.calls, stats.triangles);
});

import.meta.hot?.dispose(() => {
  stage.renderer.setAnimationLoop(null);
  [input, hud, minimap, debug, pauseMenu, view, game, stage].forEach((s) => s.dispose());
  loop.dispose();
});
