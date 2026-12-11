// Rendering: everything the player sees. The world is drawn top-down through
// a camera that follows the player; the HUD (cash, mission, wanted stars,
// health, ammo, minimap, speed) is drawn in screen space on top. Screens
// (title, pause, wasted, busted, failed, story complete) are overlays.

import { BLOCKS, CITY_SIZE, PITCH, ROAD_W } from './config.js';
import { DISTRICTS, LANDMARKS, PARK_BLOCK, districtOf } from './city.js';

// The camera: follow the player, clamped to the city.
function camera(world, w, h) {
  const p = world.player;
  const x = Math.max(0, Math.min(CITY_SIZE - w, p.x - w / 2));
  const y = Math.max(0, Math.min(CITY_SIZE - h, p.y - h / 2));
  return { x, y };
}

export function render(ctx, world, w, h) {
  ctx.clearRect(0, 0, w, h);
  const cam = camera(world, w, h);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawGround(ctx, world);
  drawRoads(ctx);
  drawPark(ctx);
  drawBuildings(ctx, world);
  drawLandmarks(ctx, world);
  drawDestination(ctx, world);
  drawCars(ctx, world);
  drawPeds(ctx, world);
  drawCops(ctx, world);
  drawPlayer(ctx, world);
  drawBullets(ctx, world);
  drawHeli(ctx, world);
  ctx.restore();
  drawHUD(ctx, world, w, h);
  const screen = world.screen;
  if (screen === 'title') drawTitle(ctx, world, w, h);
  else if (screen === 'pause') drawCenter(ctx, w, h, 'PAUSED', 'Press P to resume');
  else if (screen === 'wasted') drawCenter(ctx, w, h, 'WASTED', 'You lost 10% of your cash. Press SPACE to continue.');
  else if (screen === 'busted') drawCenter(ctx, w, h, 'BUSTED', 'The cops got you. You lost 10% of your cash. Press SPACE to continue.');
  else if (screen === 'failed') drawCenter(ctx, w, h, 'MISSION FAILED', 'The fare got away. Press SPACE to continue.');
  else if (screen === 'story') drawCenter(ctx, w, h, 'STORY COMPLETE', 'You paid off Vince Karrow. Free roam and fares are open. Press SPACE to keep playing.');
}

// The ground: one dark slab, then each block tinted by its district.
function drawGround(ctx, world) {
  ctx.fillStyle = '#17181d';
  ctx.fillRect(0, 0, CITY_SIZE, CITY_SIZE);
  for (let by = 0; by < BLOCKS; by += 1) {
    for (let bx = 0; bx < BLOCKS; bx += 1) {
      const d = DISTRICTS[districtOf(bx, by)];
      ctx.fillStyle = d.ground;
      ctx.fillRect(bx * PITCH + ROAD_W / 2, by * PITCH + ROAD_W / 2, PITCH - ROAD_W, PITCH - ROAD_W);
    }
  }
}

// Roads: dark asphalt along every grid line, with a dashed centre line.
function drawRoads(ctx) {
  ctx.fillStyle = '#24262c';
  for (let k = 0; k <= BLOCKS; k += 1) {
    ctx.fillRect(k * PITCH - ROAD_W / 2, 0, ROAD_W, CITY_SIZE);
    ctx.fillRect(0, k * PITCH - ROAD_W / 2, CITY_SIZE, ROAD_W);
  }
  ctx.strokeStyle = 'rgba(232, 232, 180, 0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([18, 22]);
  ctx.beginPath();
  for (let k = 0; k <= BLOCKS; k += 1) {
    ctx.moveTo(k * PITCH, 0);
    ctx.lineTo(k * PITCH, CITY_SIZE);
    ctx.moveTo(0, k * PITCH);
    ctx.lineTo(CITY_SIZE, k * PITCH);
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

// The park: a green block with trees.
function drawPark(ctx) {
  const x = PARK_BLOCK.bx * PITCH + ROAD_W / 2;
  const y = PARK_BLOCK.by * PITCH + ROAD_W / 2;
  const s = PITCH - ROAD_W;
  ctx.fillStyle = '#2e5a2e';
  ctx.fillRect(x, y, s, s);
  ctx.fillStyle = '#3a7a3a';
  // Trees: deterministic pseudo-random dots from the block position.
  for (let i = 0; i < 14; i += 1) {
    const tx = x + 24 + ((i * 67) % (s - 48));
    const ty = y + 24 + ((i * 113) % (s - 48));
    ctx.beginPath();
    ctx.arc(tx, ty, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  // A pond.
  ctx.fillStyle = '#3a7a9c';
  ctx.beginPath();
  ctx.ellipse(x + s * 0.62, y + s * 0.6, 42, 26, 0, 0, Math.PI * 2);
  ctx.fill();
}

// Buildings: a filled rectangle, a darker edge, a lighter roof, and windows.
// Tall downtown buildings get a drop shadow to read as height.
function drawBuildings(ctx, world) {
  for (const b of world.city.buildings) {
    if (b.tall) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(b.x + 10, b.y + 12, b.w, b.h);
    }
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(b.x + 5, b.y + 5, b.w - 10, 8);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    // Windows: a grid of small lit panes.
    ctx.fillStyle = 'rgba(255, 236, 160, 0.5)';
    const cols = Math.max(1, Math.floor(b.w / 26));
    const rows = Math.max(1, Math.floor(b.h / 26));
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if ((r * 7 + c * 3 + Math.floor(b.x)) % 3 === 0) {
          ctx.fillRect(b.x + 10 + c * 26, b.y + 16 + r * 26, 8, 10);
        }
      }
    }
  }
}

// Landmark markers: a small diamond and a label.
function drawLandmarks(ctx, world) {
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  for (const key of Object.keys(LANDMARKS)) {
    const lm = LANDMARKS[key];
    const d = DISTRICTS[districtOf(Math.floor(lm.x / PITCH), Math.floor(lm.y / PITCH))];
    ctx.fillStyle = d.accent;
    ctx.beginPath();
    ctx.arc(lm.x, lm.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(lm.name, lm.x, lm.y - 12);
  }
}

// The mission destination: a pulsing yellow diamond.
function drawDestination(ctx, world) {
  const obj = world.objective();
  if (!obj.target) return;
  const t = world.time;
  const r = 12 + Math.sin(t * 4) * 3;
  ctx.save();
  ctx.translate(obj.target.x, obj.target.y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#ffd23a';
  ctx.fillRect(-r / 2, -r / 2, r, r);
  ctx.strokeStyle = '#7a5a00';
  ctx.lineWidth = 2;
  ctx.strokeRect(-r / 2, -r / 2, r, r);
  ctx.restore();
}

// Cars: a rotated body, a windshield, wheels, and headlights on the player's
// car. Smoke when damaged, a wreck slumps dark.
function drawCars(ctx, world) {
  for (const car of world.cars) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    const L = 40;
    const W = 20;
    if (car.wreck) {
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(-L / 2, -W / 2, L, W);
    } else {
      ctx.fillStyle = '#111111';
      ctx.fillRect(-L / 2 - 2, -W / 2 - 3, 9, 5);
      ctx.fillRect(-L / 2 - 2, W / 2 - 2, 9, 5);
      ctx.fillRect(L / 2 - 7, -W / 2 - 3, 9, 5);
      ctx.fillRect(L / 2 - 7, W / 2 - 2, 9, 5);
      ctx.fillStyle = car.color;
      ctx.fillRect(-L / 2, -W / 2, L, W);
      ctx.fillStyle = 'rgba(180, 220, 255, 0.75)';
      ctx.fillRect(L / 2 - 14, -W / 2 + 3, 8, W - 6);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(-L / 2 + 4, -W / 2 + 3, 6, W - 6);
      if (car.driver === 'player') {
        ctx.fillStyle = '#fff6b0';
        ctx.fillRect(L / 2 - 1, -W / 2 + 2, 3, 4);
        ctx.fillRect(L / 2 - 1, W / 2 - 6, 3, 4);
      }
      if (car.kind === 'cop') {
        ctx.fillStyle = '#2244aa';
        ctx.fillRect(-4, -W / 2, 8, 4);
        ctx.fillRect(-4, W / 2 - 4, 8, 4);
      }
    }
    ctx.restore();
    if (car.smoke > 0 && !car.wreck) {
      ctx.fillStyle = `rgba(120, 120, 120, ${0.25 + car.smoke * 0.4})`;
      ctx.beginPath();
      ctx.arc(car.x - Math.cos(car.angle) * 18, car.y - Math.sin(car.angle) * 18, 8 + car.smoke * 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPeds(ctx, world) {
  for (const p of world.peds) {
    if (p.dead) continue;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(p.angle) * 3, p.y + Math.sin(p.angle) * 3, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCops(ctx, world) {
  for (const cop of world.footCops) {
    ctx.fillStyle = '#2b4fd8';
    ctx.beginPath();
    ctx.arc(cop.x, cop.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#16255e';
    ctx.fillRect(cop.x - 6, cop.y - 11, 12, 5);
  }
}

// The player on foot: a circle with a direction tick and a gun barrel when
// aiming. In a car the player is the car.
function drawPlayer(ctx, world) {
  const p = world.player;
  if (!p.onFoot) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.fillStyle = '#e8e8e8';
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c94b4b';
  ctx.fillRect(0, -3, 20, 6);
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(4, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (p.hurtT > 0) {
    ctx.fillStyle = `rgba(255, 40, 40, ${p.hurtT * 0.7})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBullets(ctx, world) {
  ctx.fillStyle = '#ffe14d';
  for (const b of world.bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The helicopter: a shadow on the ground and the body above it, with a
// searchlight cone when the player is wanted.
function drawHeli(ctx, world) {
  const heli = world.heli;
  if (!heli) return;
  const p = world.player;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(heli.x, heli.y, 26, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 200, 0.10)';
  ctx.beginPath();
  ctx.moveTo(heli.x, heli.y);
  ctx.lineTo(p.x - 40, p.y - 40);
  ctx.lineTo(p.x + 40, p.y + 40);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a3f45';
  ctx.beginPath();
  ctx.ellipse(heli.x, heli.y - 18, 22, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#888';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(heli.x - 30, heli.y - 18);
  ctx.lineTo(heli.x + 30, heli.y - 18);
  ctx.stroke();
}

// The HUD: cash, mission and objective, wanted stars, health, ammo, the
// minimap and the speed.
function drawHUD(ctx, world, w, h) {
  const p = world.player;
  ctx.textAlign = 'left';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`$${world.cash.toLocaleString()}`, 16, 34);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#ffb0b0';
  ctx.fillText(`Debt: $${(50000).toLocaleString()}`, 16, 54);

  // Mission, top centre.
  const obj = world.objective();
  ctx.textAlign = 'center';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillStyle = '#ffd23a';
  ctx.fillText(world.missionLabel(), w / 2, 28);
  ctx.font = '14px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(obj.text, w / 2, 50);

  // Wanted stars, top right.
  ctx.textAlign = 'right';
  ctx.font = '26px sans-serif';
  let stars = '';
  for (let i = 0; i < 5; i += 1) stars += i < world.stars ? '★' : '☆';
  ctx.fillStyle = world.stars > 0 ? '#ff4040' : 'rgba(255, 255, 255, 0.4)';
  ctx.fillText(stars, w - 16, 34);

  // Health bar and ammo, bottom left.
  const bw = 180;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(16, h - 44, bw, 14);
  ctx.fillStyle = p.health > 40 ? '#4dd07a' : '#ff4040';
  ctx.fillRect(16, h - 44, bw * (p.health / 100), 14);
  ctx.fillStyle = '#ffffff';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`HP ${Math.ceil(p.health)}`, 16, h - 50);
  ctx.fillText(`Ammo ${p.ammo} / 8${p.reloadT > 0 ? '  reloading…' : ''}`, 16, h - 16);
  if (!p.onFoot && p.car) {
    const mph = Math.round(Math.hypot(p.car.vx, p.car.vy) * 0.12);
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`${mph} MPH`, 16, h - 66);
  }

  drawMinimap(ctx, world, w, h);
}

// The minimap: the whole city shrunk into a corner, with the player, the
// police, the van and the destination on it.
function drawMinimap(ctx, world, w, h) {
  const size = 168;
  const x0 = w - size - 14;
  const y0 = h - size - 14;
  const s = size / CITY_SIZE;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillRect(x0 - 4, y0 - 4, size + 8, size + 8);
  // Districts.
  for (let by = 0; by < BLOCKS; by += 1) {
    for (let bx = 0; bx < BLOCKS; bx += 1) {
      ctx.fillStyle = DISTRICTS[districtOf(bx, by)].ground;
      ctx.fillRect(x0 + bx * PITCH * s, y0 + by * PITCH * s, PITCH * s, PITCH * s);
    }
  }
  // Landmarks.
  ctx.fillStyle = '#ffffff';
  for (const key of Object.keys(LANDMARKS)) {
    const lm = LANDMARKS[key];
    ctx.fillRect(x0 + lm.x * s - 1, y0 + lm.y * s - 1, 3, 3);
  }
  // The van.
  if (world.van && !world.van.wreck) {
    ctx.fillStyle = '#ff8c2b';
    ctx.fillRect(x0 + world.van.x * s - 2, y0 + world.van.y * s - 2, 5, 5);
  }
  // Police.
  ctx.fillStyle = '#ff4040';
  for (const c of world.cops) {
    ctx.fillRect(x0 + c.car.x * s - 2, y0 + c.car.y * s - 2, 4, 4);
  }
  // Destination.
  const obj = world.objective();
  if (obj.target) {
    ctx.fillStyle = '#ffd23a';
    ctx.beginPath();
    ctx.arc(x0 + obj.target.x * s, y0 + obj.target.y * s, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // The player.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x0 + world.player.x * s, y0 + world.player.y * s, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 - 4, y0 - 4, size + 8, size + 8);
}

// A centred full-screen message (pause, wasted, busted, failed, story).
function drawCenter(ctx, w, h, title, sub) {
  ctx.fillStyle = 'rgba(10, 10, 14, 0.72)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText(title, w / 2, h / 2 - 10);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#cccccc';
  ctx.fillText(sub, w / 2, h / 2 + 30);
}

// The title screen: the city behind, the name, the story, the controls.
function drawTitle(ctx, world, w, h) {
  ctx.fillStyle = 'rgba(10, 10, 16, 0.66)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23a';
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText('SOLMARA', w / 2, h / 2 - 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px sans-serif';
  ctx.fillText('A getaway driver. A $50,000 debt. One city that never sleeps.', w / 2, h / 2 - 92);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#dddddd';
  const lines = [
    'You are Rae Delgado. You owe the fixer Vince Karrow $50,000.',
    'Work it off across four jobs — then the city is yours.',
    '',
    'WASD move / drive    Mouse aim    Click shoot    E enter / exit car',
    'R reload    Shift sprint    Space handbrake / confirm    P pause    M mute',
  ];
  lines.forEach((line, i) => ctx.fillText(line, w / 2, h / 2 - 48 + i * 24));
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = '#4dd07a';
  if (world.save) {
    ctx.fillText(`Press ENTER to continue — Mission ${world.save.mission + 1}, $${world.save.cash.toLocaleString()}`, w / 2, h / 2 + 92);
    ctx.fillStyle = '#ffffff';
    ctx.font = '18px sans-serif';
    ctx.fillText('or press SPACE to start a new game', w / 2, h / 2 + 122);
  } else {
    ctx.fillText('Press SPACE to start', w / 2, h / 2 + 92);
  }
}
