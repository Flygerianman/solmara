// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between screens: title, play,
// paused, wasted, busted, mission failed and story complete. Progress and
// cash are saved to localStorage when a mission ends, and the title screen
// offers to continue the story from the last job.
//
// ?seed=N fixes the city. ?shot=chase|street|mission|start (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady.

import { CITY_SIZE, STEP } from './config.js';
import { World } from './world.js';
import { render } from './render.js';
import { stageShot } from './shots.js';
import { Input } from './input.js';
import { makeFare } from './missions.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shotName = params.get('shot');

const save = World.loadSave();
const world = new World(seed, save);
world.save = save;
const input = new Input();
input.attach(window);

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// The mouse in world coordinates (for aiming), from the screen position and
// the camera. The camera follows the player, clamped to the city.
function updateMouseWorld() {
  const w = canvas.width;
  const h = canvas.height;
  const p = world.player;
  const camX = Math.max(0, Math.min(CITY_SIZE - w, p.x - w / 2));
  const camY = Math.max(0, Math.min(CITY_SIZE - h, p.y - h / 2));
  world.mouseWorld = { x: input.mouse.x + camX, y: input.mouse.y + camY };
}

// Audio needs a user gesture; unlock it on the first press or click.
function unlockAudio() {
  world.audio.ensure();
}
window.addEventListener('keydown', unlockAudio, { once: true });
window.addEventListener('pointerdown', unlockAudio, { once: true });

// For the play-test and for debugging: the live world, and the shot flag.
window.__world = world;
window.__shotReady = false;

// A deterministic screenshot: stage the scene, paint it twice, and say so.
if (shotName) {
  const staged = stageShot(shotName, world);
  world.screen = staged.screen;
  updateMouseWorld();
  render(ctx, world, canvas.width, canvas.height);
  render(ctx, world, canvas.width, canvas.height);
  window.__shotReady = true;
} else {
  // The live game.
  world.audio.startMusic();
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    updateMouseWorld();

    // Screen transitions.
    if (world.screen === 'title') {
      if (input.pressed('Space')) {
        world.reset();
        world.save = null;
        world.screen = 'play';
        world.audio.ensure();
      } else if (input.pressed('Enter') && world.save) {
        world.screen = 'play';
        world.audio.ensure();
      }
    } else if (world.screen === 'play') {
      if (input.pressed('KeyP')) world.screen = 'pause';
      if (input.pressed('KeyM')) world.audio.setMuted(!world.audio.muted);
    } else if (world.screen === 'pause') {
      if (input.pressed('KeyP') || input.pressed('Space')) world.screen = 'play';
    } else if (world.screen === 'wasted' || world.screen === 'busted') {
      if (input.pressed('Space') || input.pressed('Enter')) world.screen = 'play';
    } else if (world.screen === 'failed') {
      if (input.pressed('Space') || input.pressed('Enter')) {
        world.fare = makeFare(world.rng);
        world.fareT = 0;
        world.failedFare = false;
        world.screen = 'play';
      }
    } else if (world.screen === 'story') {
      if (input.pressed('Space') || input.pressed('Enter')) world.screen = 'play';
    }

    // Step the world in fixed slices.
    acc += dt;
    while (acc >= STEP) {
      world.step(STEP, input);
      acc -= STEP;
    }
    render(ctx, world, canvas.width, canvas.height);
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
