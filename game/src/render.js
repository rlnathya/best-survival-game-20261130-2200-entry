// Rendering for EMBERFALL: the island, the day/night light, and the full-frame
// HUD (top bar, quest panel, threat panel, round minimap, hotbar, hearts,
// hunger, boss bar, banners, Mara's dialog, craft panel, title/end screens).
// Pure draw calls from the game state — no logic lives here.
import { VIEW, WORLD, PHASES, DAY_LENGTH, TOTAL_NIGHTS, RESOURCE_COLORS, RESOURCE_NAMES, HOTBAR, BUILD_NAMES, BUILD_COSTS } from './config.js';
import { clockLabel } from './world.js';
import { RECIPES } from './craft.js';
import { FEATS } from './feats.js';
import { buildQuests, mainObjective } from './quests.js';
import { BUILD_KINDS } from './build.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';
export const SCREEN_RESCUED = 'rescued';

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0; h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function skyColors(phase, t) {
  if (phase === 'day') return { ground: '#69b455', ground2: '#5da94e', sky: '#8ecfee', fog: 'rgba(255,255,255,0)' };
  if (phase === 'dusk') return { ground: '#8a7a4a', ground2: '#7d6f42', sky: '#f2a35e', fog: 'rgba(242,163,94,0.08)' };
  if (phase === 'night') return { ground: '#2c4a3a', ground2: '#274233', sky: '#101c33', fog: 'rgba(16,28,51,0.12)' };
  // v8 variant B: the v7 dawn ground was warmer but the frame still read
  // pale — the wash came from the warm tint + fog overlays on top of it,
  // not the ground alone. The ground goes one notch deeper and more
  // saturated, and the fog entry here (kept in step with drawWeather)
  // halves. Dawn-only row again: day/dusk/night untouched.
  return { ground: '#93c042', ground2: '#88b836', sky: '#f7c9a0', fog: 'rgba(247,201,160,0.05)' };
}

function cameraFor(game) {
  const p = game.player;
  const cx = Math.max(VIEW.width / 2, Math.min(WORLD.width - VIEW.width / 2, p.x));
  const cy = Math.max(VIEW.height / 2, Math.min(WORLD.height - VIEW.height / 2, p.y));
  return { x: cx - VIEW.width / 2, y: cy - VIEW.height / 2 };
}

function panel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(20,16,10,${alpha ?? 0.72})`;
  ctx.strokeStyle = 'rgba(255,214,130,0.55)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill(); ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.font = `${weight || 'bold'} ${size}px Trebuchet MS, Verdana, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function drawHeart(ctx, x, y, size, filled) {
  ctx.fillStyle = filled ? '#ff4d6d' : 'rgba(255,255,255,0.25)';
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.35);
  ctx.bezierCurveTo(x - size, y - size * 0.5, x - size * 0.45, y - size, x, y - size * 0.35);
  ctx.bezierCurveTo(x + size * 0.45, y - size, x + size, y - size * 0.5, x, y + size * 0.35);
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

export function drawGame(ctx, game) {
  const world = game.world;
  const p = game.player;
  const cam = cameraFor(game);
  const sx = game.particles.shakeX || 0, sy = game.particles.shakeY || 0;
  ctx.save();
  ctx.translate(-cam.x + sx, -cam.y + sy);
  drawTerrain(ctx, game, cam);
  drawNodes(ctx, game, cam);
  drawBuildings(ctx, game, cam);
  drawRabbits(ctx, game);
  drawWolves(ctx, game);
  drawPlayer(ctx, game);
  drawParticles(ctx, game);
  ctx.restore();
  drawLighting(ctx, game, cam);
  drawWeather(ctx, game);
  drawHud(ctx, game);
  if (game.screen === SCREEN_TITLE) drawTitle(ctx, game);
  if (game.screen === SCREEN_PAUSE) drawPause(ctx, game);
  if (game.screen === SCREEN_OVER) drawOver(ctx, game);
  if (game.screen === SCREEN_RESCUED) drawRescued(ctx, game);
  if (game.craftOpen && game.screen === SCREEN_PLAY) drawCraftPanel(ctx, game);
  if (game.buildMode && game.screen === SCREEN_PLAY) drawBuildBar(ctx, game);
}

function drawTerrain(ctx, game, cam) {
  const world = game.world;
  const pal = skyColors(world.phase, world.time);
  const x0 = Math.max(0, cam.x - 40), y0 = Math.max(0, cam.y - 40);
  const x1 = Math.min(WORLD.width, cam.x + VIEW.width + 40), y1 = Math.min(WORLD.height, cam.y + VIEW.height + 40);
  ctx.fillStyle = pal.ground;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  // Grass patches and tufts, placed by a hash of the tile so they never move.
  const tile = 90;
  for (let tx = Math.floor(x0 / tile); tx <= Math.floor(x1 / tile); tx += 1) {
    for (let ty = Math.floor(y0 / tile); ty <= Math.floor(y1 / tile); ty += 1) {
      const h = hash2(tx, ty);
      if (h < 0.55) {
        ctx.fillStyle = h < 0.27 ? pal.ground2 : 'rgba(255,255,255,0.05)';
        ctx.beginPath(); ctx.ellipse(tx * tile + h * 90, ty * tile + hash2(ty, tx) * 90, 34 + h * 30, 20 + h * 16, 0, 0, Math.PI * 2); ctx.fill();
      }
      if (h > 0.78) {
        const gx = tx * tile + 20 + h * 50, gy = ty * tile + 20 + hash2(tx + 7, ty + 3) * 50;
        ctx.strokeStyle = 'rgba(30,90,30,0.6)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 4, gy - 12); ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 7, gy - 11); ctx.stroke();
      }
      // Wildflowers: tiny colour dots so the grass never reads as flat green.
      if (h >= 0.68 && h < 0.76) {
        const fx = tx * tile + hash2(tx + 3, ty) * 90, fy = ty * tile + hash2(tx, ty + 5) * 90;
        ctx.fillStyle = ['#ff9db1', '#ffd166', '#ffffff'][Math.floor(h * 100) % 3];
        ctx.beginPath(); ctx.arc(fx, fy, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(fx + 6, fy + 4, 2, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // Beach and sea at the south edge.
  if (y1 > WORLD.beachY) {
    ctx.fillStyle = '#e9d18c';
    ctx.fillRect(x0, WORLD.beachY, x1 - x0, WORLD.waterY - WORLD.beachY);
    ctx.fillStyle = '#3d9bd6';
    ctx.fillRect(x0, WORLD.waterY, x1 - x0, y1 - WORLD.waterY);
    // Shoreline waves: a foam edge lapping the sand, a bright breaker row
    // just offshore, and a fainter swell further out. All three ride on
    // animTime so the sea visibly moves between frames — in v7 there was
    // only one thin row and it read as a scratch on the water, not surf.
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 6;
    ctx.beginPath();
    for (let wx = Math.floor(x0 / 40) * 40; wx <= x1; wx += 40) {
      const wy = WORLD.waterY + 2 + Math.sin(game.animTime * 1.1 + wx * 0.02) * 3;
      if (wx <= Math.floor(x0 / 40) * 40 + 1) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 4;
    for (let wx = Math.floor(x0 / 130) * 130; wx < x1; wx += 130) {
      const off = Math.sin(game.animTime * 1.4 + wx * 0.05) * 10;
      ctx.beginPath(); ctx.moveTo(wx, WORLD.waterY + 16 + off); ctx.quadraticCurveTo(wx + 32, WORLD.waterY + 5 + off, wx + 64, WORLD.waterY + 16 + off); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 3;
    for (let wx = Math.floor(x0 / 170) * 170; wx < x1; wx += 170) {
      const off = Math.sin(game.animTime * 1.1 + wx * 0.04 + 2) * 9;
      ctx.beginPath(); ctx.moveTo(wx, WORLD.waterY + 56 + off); ctx.quadraticCurveTo(wx + 42, WORLD.waterY + 46 + off, wx + 84, WORLD.waterY + 56 + off); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let wx = Math.floor(x0 / 90) * 90; wx < x1; wx += 90) {
      ctx.beginPath(); ctx.ellipse(wx + hash2(wx, 5) * 40, WORLD.waterY + 60 + hash2(5, wx) * 90, 26, 7, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Shells, pebbles, driftwood, starfish and seaweed on the sand — the
    // beach is a place, not a void. Thresholds tightened in v4: the v3 sand
    // band still read empty because props were small and sparse.
    for (let wx = Math.floor(x0 / 70) * 70; wx < x1; wx += 70) {
      const h = hash2(wx, 9);
      const px = wx + h * 50, py = WORLD.beachY + 24 + hash2(9, wx) * 140;
      if (h > 0.48) {
        ctx.fillStyle = ['#ffffff', '#ffb6c1', '#ffd166'][Math.floor(h * 10) % 3];
        ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.beginPath(); ctx.arc(px + 1, py + 1, 7, 0, Math.PI); ctx.fill();
      } else if (h > 0.36) {
        ctx.fillStyle = '#b8b0a0';
        ctx.beginPath(); ctx.ellipse(px, py, 8, 6, 0, 0, Math.PI * 2); ctx.fill();
      } else if (h > 0.28) {
        ctx.fillStyle = '#7a5230';
        ctx.fillRect(px - 16, py - 3, 32, 6);
      } else if (h > 0.20) {
        // Starfish: five arms, orange, big enough to read at a glance.
        ctx.fillStyle = '#ff8c42';
        ctx.beginPath();
        for (let i = 0; i < 5; i += 1) {
          const a = -Math.PI / 2 + (i / 5) * Math.PI * 2;
          const a2 = a + Math.PI / 5;
          if (i === 0) ctx.moveTo(px + Math.cos(a) * 8, py + Math.sin(a) * 8);
          else ctx.lineTo(px + Math.cos(a) * 8, py + Math.sin(a) * 8);
          ctx.lineTo(px + Math.cos(a2) * 3.5, py + Math.sin(a2) * 3.5);
        }
        ctx.closePath(); ctx.fill();
      } else if (h > 0.12) {
        // Seaweed: dark green fronds washed up near the waterline.
        ctx.strokeStyle = '#2f7d4f'; ctx.lineWidth = 2;
        for (let s = -1; s <= 1; s += 1) {
          ctx.beginPath(); ctx.moveTo(px + s * 6, py); ctx.quadraticCurveTo(px + s * 6 + 4, py - 8, px + s * 6 - 2, py - 14); ctx.stroke();
        }
      }
      // Second prop per column, in the lower half of the band — one prop per
      // column left the bottom of the sand empty in the v4 dawn shot.
      const h2 = hash2(wx, 33);
      const px2 = wx + 20 + h2 * 40, py2 = WORLD.beachY + 100 + hash2(33, wx) * 70;
      if (h2 > 0.62) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(px2, py2, 5, 0, Math.PI * 2); ctx.fill();
      } else if (h2 > 0.45) {
        ctx.fillStyle = '#b8b0a0';
        ctx.beginPath(); ctx.ellipse(px2, py2, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
      } else if (h2 > 0.30) {
        ctx.strokeStyle = '#2f7d4f'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(px2, py2); ctx.quadraticCurveTo(px2 + 4, py2 - 8, px2 - 2, py2 - 13); ctx.stroke();
      }
      // Sand speckles so the band has texture even between props.
      if (hash2(wx, 21) > 0.4) {
        ctx.fillStyle = 'rgba(120,90,40,0.45)';
        ctx.beginPath(); ctx.arc(px + 22, py + 18, 2.8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(px - 18, py - 12, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      // Beach grass tufts along the grass line so the sand is not a void.
      if (h > 0.66) {
        ctx.strokeStyle = 'rgba(90,140,60,0.85)'; ctx.lineWidth = 2;
        const tx = px, ty = WORLD.beachY + 10;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx - 4, ty - 12); ctx.moveTo(tx + 3, ty); ctx.lineTo(tx + 6, ty - 11); ctx.stroke();
      }
    }
    // Staged beach props (world.stagedBeach, set only by screenshot staging
    // — empty in normal play): a shell, a starfish and driftwood planted
    // where the hash props leave a hole, drawn with the same shapes as the
    // hash props above so the beach reads as one place.
    for (const p of world.stagedBeach || []) {
      if (p.x < x0 - 40 || p.x > x1 + 40 || p.y < WORLD.beachY || p.y > WORLD.waterY) continue;
      if (p.kind === 'shell') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.beginPath(); ctx.arc(p.x + 1, p.y + 1, 7, 0, Math.PI); ctx.fill();
      } else if (p.kind === 'starfish') {
        ctx.fillStyle = '#ff8c42';
        ctx.beginPath();
        for (let i = 0; i < 5; i += 1) {
          const a = -Math.PI / 2 + (i / 5) * Math.PI * 2;
          const a2 = a + Math.PI / 5;
          if (i === 0) ctx.moveTo(p.x + Math.cos(a) * 8, p.y + Math.sin(a) * 8);
          else ctx.lineTo(p.x + Math.cos(a) * 8, p.y + Math.sin(a) * 8);
          ctx.lineTo(p.x + Math.cos(a2) * 3.5, p.y + Math.sin(a2) * 3.5);
        }
        ctx.closePath(); ctx.fill();
      } else if (p.kind === 'driftwood') {
        ctx.fillStyle = '#7a5230';
        ctx.fillRect(p.x - 16, p.y - 3, 32, 6);
      }
    }
    // Wet sand darkens at the waterline.
    ctx.fillStyle = '#dcc184';
    ctx.fillRect(x0, WORLD.waterY - 26, x1 - x0, 26);
    // The rescue ship, riding at anchor once the signal fire is lit.
    // Kept left and high of the FEATS panel — its hull used to touch the panel.
    if (world.signalLit) {
      const shipX = 1780, shipY = WORLD.waterY + 22 + Math.sin(game.animTime * 0.8) * 4;
      ctx.fillStyle = '#5a3a22';
      ctx.beginPath(); ctx.moveTo(shipX - 105, shipY); ctx.lineTo(shipX + 105, shipY); ctx.lineTo(shipX + 78, shipY + 32); ctx.lineTo(shipX - 78, shipY + 32); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7a5230';
      ctx.fillRect(shipX - 6, shipY - 99, 12, 99);
      ctx.fillStyle = '#f5f0e0';
      ctx.beginPath(); ctx.moveTo(shipX + 6, shipY - 93); ctx.quadraticCurveTo(shipX + 78, shipY - 60, shipX + 6, shipY - 18); ctx.closePath(); ctx.fill();
      // v5: outline the sail — near-white on pale sand it washed out; a tan
      // edge keeps the ship readable against the beach, not just the sea.
      ctx.strokeStyle = '#8a6f3f'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#e5483f';
      ctx.beginPath(); ctx.moveTo(shipX - 6, shipY - 99); ctx.lineTo(shipX - 45, shipY - 87); ctx.lineTo(shipX - 6, shipY - 75); ctx.closePath(); ctx.fill();
      text(ctx, 'RESCUE SHIP', shipX + 2, shipY - 116, 18, '#1a1a1a', 'center', '900');
      text(ctx, 'RESCUE SHIP', shipX, shipY - 118, 18, '#ffd166', 'center', '900');
    }
  }
  // The wrecked ship's timbers near the camp — Mara's story, drawn on the ground.
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(WORLD.campX - 150, WORLD.campY + 190, 90, 12);
  ctx.fillRect(WORLD.campX - 140, WORLD.campY + 205, 70, 10);
  ctx.save();
  ctx.translate(WORLD.campX - 105, WORLD.campY + 196); ctx.rotate(0.5);
  ctx.fillRect(-34, -5, 68, 10);
  ctx.restore();
}

function drawNodes(ctx, game, cam) {
  const world = game.world;
  for (const node of world.nodes) {
    if (!node.alive) continue;
    if (node.x < cam.x - 80 || node.x > cam.x + VIEW.width + 80 || node.y < cam.y - 80 || node.y > cam.y + VIEW.height + 80) continue;
    const sway = node.sway > 0 ? Math.sin(game.animTime * 14) * 4 * node.sway : Math.sin(game.animTime * 1.2 + node.sway) * 2;
    node.sway = Math.max(0, (node.sway || 0) - 0.03);
    if (node.kind === 'tree') {
      ctx.fillStyle = '#6b4423'; ctx.fillRect(node.x - 6, node.y - 6, 12, 26);
      ctx.fillStyle = '#2f7d32';
      ctx.beginPath(); ctx.arc(node.x + sway, node.y - 26, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3c9a3f';
      ctx.beginPath(); ctx.arc(node.x + sway - 12, node.y - 34, 20, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(node.x + sway + 12, node.y - 34, 20, 0, Math.PI * 2); ctx.fill();
    } else if (node.kind === 'rock') {
      ctx.fillStyle = '#8b959e';
      ctx.beginPath(); ctx.moveTo(node.x - 24, node.y + 10); ctx.lineTo(node.x - 14, node.y - 18); ctx.lineTo(node.x + 8, node.y - 22); ctx.lineTo(node.x + 24, node.y + 4); ctx.lineTo(node.x + 14, node.y + 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#aab3bc';
      ctx.beginPath(); ctx.moveTo(node.x - 14, node.y - 18); ctx.lineTo(node.x + 8, node.y - 22); ctx.lineTo(node.x + 2, node.y - 4); ctx.closePath(); ctx.fill();
    } else if (node.kind === 'berry') {
      ctx.fillStyle = '#2e6b2e';
      ctx.beginPath(); ctx.arc(node.x, node.y, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e5486f';
      for (let i = 0; i < 6; i += 1) {
        const a = i * 1.05 + node.sway;
        ctx.beginPath(); ctx.arc(node.x + Math.cos(a) * 13, node.y + Math.sin(a) * 10, 4.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (node.kind === 'fiber') {
      ctx.strokeStyle = '#8fd14f'; ctx.lineWidth = 3;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath(); ctx.moveTo(node.x + i * 6, node.y + 8); ctx.quadraticCurveTo(node.x + i * 8 + sway, node.y - 12, node.x + i * 10 + sway, node.y - 20); ctx.stroke();
      }
    } else if (node.kind === 'herb') {
      ctx.fillStyle = '#4fc98a';
      ctx.beginPath(); ctx.ellipse(node.x, node.y, 18, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 3; i += 1) { ctx.beginPath(); ctx.arc(node.x - 8 + i * 8, node.y - 8, 3, 0, Math.PI * 2); ctx.fill(); }
    } else if (node.kind === 'hive') {
      ctx.fillStyle = '#6b4423'; ctx.fillRect(node.x - 5, node.y - 4, 10, 22);
      ctx.fillStyle = '#c98f2f';
      ctx.beginPath(); ctx.ellipse(node.x + sway, node.y - 22, 14, 17, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8a5f1a';
      ctx.fillRect(node.x - 13 + sway, node.y - 26, 26, 3); ctx.fillRect(node.x - 12 + sway, node.y - 18, 24, 3);
      ctx.fillStyle = '#ffd166';
      text(ctx, 'HONEY', node.x, node.y - 46, 10, '#ffd166', 'center');
    }
    // Node HP pips while it is being worked.
    if (node.hp < node.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(node.x - 16, node.y - 56, 32, 5);
      ctx.fillStyle = '#ffd166'; ctx.fillRect(node.x - 16, node.y - 56, 32 * (node.hp / node.maxHp), 5);
    }
  }
}

function drawBuildings(ctx, game, cam) {
  const world = game.world;
  for (const b of world.buildings) {
    if (b.x < cam.x - 120 || b.x > cam.x + VIEW.width + 120 || b.y < cam.y - 120 || b.y > cam.y + VIEW.height + 120) continue;
    if (b.kind === 'campfire' || b.kind === 'signal') {
      const big = b.kind === 'signal';
      const r = big ? 34 : 24;
      ctx.fillStyle = '#8b959e';
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r * 0.7, 7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(b.x - 16, b.y - 4); ctx.lineTo(b.x + 16, b.y + 4); ctx.moveTo(b.x + 16, b.y - 4); ctx.lineTo(b.x - 16, b.y + 4); ctx.stroke();
      if (b.lit) {
        const flick = Math.sin(game.animTime * 11 + b.x) * 4;
        ctx.fillStyle = '#ff7a2f';
        ctx.beginPath(); ctx.moveTo(b.x, b.y - 34 - flick); ctx.quadraticCurveTo(b.x + 14, b.y - 8, b.x, b.y + 4); ctx.quadraticCurveTo(b.x - 14, b.y - 8, b.x, b.y - 34 - flick); ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.beginPath(); ctx.moveTo(b.x, b.y - 22 - flick); ctx.quadraticCurveTo(b.x + 8, b.y - 4, b.x, b.y + 4); ctx.quadraticCurveTo(b.x - 8, b.y - 4, b.x, b.y - 22 - flick); ctx.fill();
        if (big) {
          // Smoke column: taller, denser, more opaque in v4 — the v3 column
          // was barely readable, and the smoke IS the rescue story. A strong
          // column also helps real play: the signal fire is a beacon.
          // v7 darkened the grey; v8 darkens it again and stands the column
          // up straighter — the v7 puffs drifted 62 px sideways over their
          // rise and read as a diagonal smudge on the pale dawn grass.
          ctx.fillStyle = 'rgba(118,118,118,0.80)';
          ctx.beginPath(); ctx.ellipse(b.x + 6, b.y - 95 - Math.sin(game.animTime * 2) * 6, 18, 52, 0.1, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(138,138,138,0.65)';
          ctx.beginPath(); ctx.ellipse(b.x + 15, b.y - 160, 22, 62, 0.14, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(158,158,158,0.60)';
          ctx.beginPath(); ctx.ellipse(b.x + 26, b.y - 225, 26, 68, 0.18, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(175,175,175,0.50)';
          ctx.beginPath(); ctx.ellipse(b.x + 38, b.y - 290, 28, 60, 0.22, 0, Math.PI * 2); ctx.fill();
        }
      }
      text(ctx, b.kind === 'signal' ? 'SIGNAL FIRE' : 'CAMPFIRE', b.x, b.y + 42, 11, '#ffffff', 'center');
    } else if (b.kind === 'wall') {
      ctx.fillStyle = '#8a5a2b';
      ctx.fillRect(b.x - 26, b.y - 20, 52, 40);
      ctx.fillStyle = '#a06a33';
      ctx.fillRect(b.x - 26, b.y - 20, 52, 8);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i += 1) { ctx.beginPath(); ctx.moveTo(b.x + i * 17, b.y - 20); ctx.lineTo(b.x + i * 17, b.y + 20); ctx.stroke(); }
      if (b.hp < b.maxHp) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(b.x - 20, b.y - 30, 40, 5); ctx.fillStyle = '#ff8a5a'; ctx.fillRect(b.x - 20, b.y - 30, 40 * (b.hp / b.maxHp), 5); }
    } else if (b.kind === 'torch') {
      ctx.fillStyle = '#6b4423'; ctx.fillRect(b.x - 3, b.y - 6, 6, 26);
      const flick = Math.sin(game.animTime * 13 + b.x) * 3;
      ctx.fillStyle = '#ff9a2f';
      ctx.beginPath(); ctx.moveTo(b.x, b.y - 24 - flick); ctx.quadraticCurveTo(b.x + 8, b.y - 6, b.x, b.y); ctx.quadraticCurveTo(b.x - 8, b.y - 6, b.x, b.y - 24 - flick); ctx.fill();
    } else if (b.kind === 'spike') {
      ctx.fillStyle = '#c8ccd2';
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath(); ctx.moveTo(b.x + i * 14 - 7, b.y + 10); ctx.lineTo(b.x + i * 14, b.y - 14); ctx.lineTo(b.x + i * 14 + 7, b.y + 10); ctx.closePath(); ctx.fill();
      }
    } else if (b.kind === 'workbench') {
      ctx.fillStyle = '#8a5a2b'; ctx.fillRect(b.x - 28, b.y - 12, 56, 14);
      ctx.fillStyle = '#6b4423'; ctx.fillRect(b.x - 24, b.y + 2, 6, 16); ctx.fillRect(b.x + 18, b.y + 2, 6, 16);
      ctx.fillStyle = '#c8ccd2'; ctx.fillRect(b.x - 8, b.y - 20, 16, 6);
      text(ctx, 'WORKBENCH', b.x, b.y + 34, 11, '#ffffff', 'center');
    }
  }
}

function drawRabbits(ctx, game) {
  for (const r of game.world.rabbits) {
    const hop = Math.abs(Math.sin(r.hop)) * 6;
    ctx.fillStyle = '#e8e2d5';
    ctx.beginPath(); ctx.ellipse(r.x, r.y - hop, 13, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(r.x - 6, r.y - 12 - hop, 4, 9, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(r.x + 2, r.y - 12 - hop, 4, 9, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff9db1'; ctx.beginPath(); ctx.arc(r.x + 10, r.y - hop, 2.5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawWolves(ctx, game) {
  const world = game.world;
  for (const w of world.wolves) {
    const s = w.alpha ? 1.7 : 1;
    const ang = Math.atan2(game.player.y - w.y, game.player.x - w.x);
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate(ang);
    ctx.fillStyle = w.alpha ? '#5f656e' : '#6a7078';
    ctx.beginPath(); ctx.ellipse(0, 0, 26 * s, 13 * s, 0, 0, Math.PI * 2); ctx.fill();
    // Dark outline so the grey body reads on green grass AND in the dark.
    // v4: the alpha's outline is heavier — in v3 his body still melted into
    // the tree behind him at night. v7: the body itself goes darker
    // ('#8b919c' read as a pale slug on daylight grass and vanished at
    // contact-sheet size); the outline stays so the silhouette holds.
    ctx.strokeStyle = w.alpha ? 'rgba(0,0,0,0.7)' : 'rgba(0,0,0,0.5)'; ctx.lineWidth = w.alpha ? 3 : 2;
    ctx.beginPath(); ctx.ellipse(0, 0, 26 * s, 13 * s, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(24 * s, 0, 11 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(18 * s, -9 * s); ctx.lineTo(22 * s, -19 * s); ctx.lineTo(26 * s, -8 * s); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(18 * s, 9 * s); ctx.lineTo(22 * s, 19 * s); ctx.lineTo(26 * s, 8 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a3f47';
    ctx.beginPath(); ctx.ellipse(-20 * s, 0, 12 * s, 7 * s, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Red eyes — the threat you can read in the dark. Alphas glare bigger.
    // v7: normal wolves' eyes grow 3.5 -> 4.5 — at contact-sheet size the
    // old eyes were 2 px and the pack read as grey blobs, not wolves.
    const eyeR = w.alpha ? 5 : 4.5;
    const ex = w.x + Math.cos(ang) * 26 * s, ey = w.y + Math.sin(ang) * 11 * s;
    ctx.fillStyle = '#ff2e2e';
    ctx.beginPath(); ctx.arc(ex + Math.cos(ang + 1.2) * 5, ey + Math.sin(ang + 1.2) * 5, eyeR, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(ex + Math.cos(ang - 1.2) * 5, ey + Math.sin(ang - 1.2) * 5, eyeR, 0, Math.PI * 2); ctx.fill();
    if (w.flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath(); ctx.ellipse(w.x, w.y, 26 * s, 13 * s, ang, 0, Math.PI * 2); ctx.fill();
    }
    if (w.state === 'warn') {
      // Telegraph: a red lunge lane and a big "!" — the bite never comes unseen.
      // The lane is 200 px because the real lunge travels 460 px/s x 0.45 s =
      // 207 px — the old 150 px lane understated the danger. Drawn bright and
      // wide on purpose: the night-lighting overlay dims everything it covers.
      ctx.strokeStyle = 'rgba(255,46,46,0.9)'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(w.x, w.y); ctx.lineTo(w.x + Math.cos(ang) * 200, w.y + Math.sin(ang) * 200); ctx.stroke();
      ctx.fillStyle = 'rgba(255,46,46,0.35)';
      ctx.beginPath(); ctx.ellipse(w.x + Math.cos(ang) * 100, w.y + Math.sin(ang) * 100, 80, 18, ang, 0, Math.PI * 2); ctx.fill();
      // Dark disc behind the "!" so it punches through trees and darkness.
      // v5: for the alpha the disc sat exactly on the name pill's top edge
      // (both at w.y-58) — lift it 30 px so a clear gap opens above the pill.
      const warnY = w.y - 34 * s - (w.alpha ? 30 : 0);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.beginPath(); ctx.arc(w.x, warnY, 18, 0, Math.PI * 2); ctx.fill();
      text(ctx, '!', w.x, warnY, 30, '#ff2e2e', 'center', '900');
    }
    if (w.alpha) {
      // Dark pill behind the name + HP bar — it must read over trees, grass,
      // firelight, anything the alpha happens to stand in front of. v6: the
      // backing goes 0.65 -> 0.85 — the red lunge lane used to show through
      // the pill and cross the name text. v7: 0.85 STILL lets the lane show
      // (probe: at the pill's left edge the lane sits at y 459, inside the
      // pill's 452..482, and 0.85 black over a 0.9 red lane reads as a dark
      // red bar struck through "THE GREY"). Fully opaque now — the lane
      // passes behind the label, which reads as intentional occlusion.
      ctx.fillStyle = 'rgba(0,0,0,1)';
      // v7: the pill grows 30 -> 34 px tall and the text/HP bar separate —
      // the old HP bar sat 4 px under the name and overlapped the bottom of
      // the gold glyphs, so at a glance it read as a red strike through
      // "THE GREY". Now: text centred at w.y-47, bar at w.y-37..w.y-30.
      roundRect(ctx, w.x - 78, w.y - 60, 156, 34, 8); ctx.fill();
      text(ctx, w.name, w.x, w.y - 47, 13, '#ffd166', 'center');
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(w.x - 40, w.y - 37, 80, 7);
      ctx.fillStyle = '#ff2e2e'; ctx.fillRect(w.x - 40, w.y - 37, 80 * (w.hp / w.maxHp), 7);
    }
  }
}

function drawPlayer(ctx, game) {
  const p = game.player;
  // Walk cycle: boots alternate while she moves, a soft sway when idle.
  const stride = p.moving ? Math.sin(p.walkPhase) : 0;
  const lift = p.moving ? Math.abs(Math.cos(p.walkPhase)) * 2 : 0;
  const sway = p.moving ? 0 : Math.sin(game.animTime * 2) * 1.2;
  const fx = Math.cos(p.facing), fy = Math.sin(p.facing);
  // Perpendicular to the facing — the scarf tail and eyes use it.
  const px = -fy, py = fx;
  ctx.save();
  ctx.translate(p.x, p.y - lift);
  if (p.invuln > 0 && Math.floor(game.animTime * 12) % 2 === 0) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 13 + lift, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
  // Boots, stepping in turn while she walks.
  ctx.fillStyle = '#3a2a1a';
  ctx.beginPath(); ctx.ellipse(-6, 11 + stride * 3, 5, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(6, 11 - stride * 3, 5, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  // Scarf tail, streaming behind her and waving as she moves — the red
  // reads against green grass from any distance, and it shows her facing.
  const wave = Math.sin(game.animTime * 6 + (p.moving ? p.walkPhase : 0)) * 4;
  const tipX = -fx * 24 + px * wave, tipY = -fy * 24 + py * wave;
  ctx.fillStyle = '#e5483f';
  ctx.strokeStyle = '#b92f28'; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px * 5, -4 + py * 5);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(-px * 5, -4 - py * 5);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // Backpack with a bedroll on top — the cartographer carries her home.
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(-15, -9 + sway * 0.3, 11, 15);
  ctx.fillStyle = '#d8c08a';
  ctx.beginPath(); ctx.ellipse(-10, -10 + sway * 0.3, 7, 4, 0, 0, Math.PI * 2); ctx.fill();
  // Body: teal coat with a dark outline so she never melts into the grass,
  // and a pale satchel strap across the chest.
  ctx.fillStyle = '#2f8f7a';
  ctx.strokeStyle = '#123c34'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, sway * 0.3, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#d8c08a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-10, -9 + sway * 0.3); ctx.lineTo(10, 9 + sway * 0.3); ctx.stroke();
  // Red scarf ring around the neck.
  ctx.fillStyle = '#e5483f';
  ctx.beginPath(); ctx.arc(0, -6 + sway * 0.3, 9, 0, Math.PI * 2); ctx.fill();
  // Hair behind the face, a bun at the back, then the face with two eyes
  // that look where she is facing.
  ctx.fillStyle = '#5a3a1a';
  ctx.beginPath(); ctx.arc(-fx * 2, -fy * 2 - 2 + sway * 0.3, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(-fx * 9, -fy * 9 - 4 + sway * 0.3, 4, 0, Math.PI * 2); ctx.fill();
  const faceX = fx * 4, faceY = fy * 4 - 2 + sway * 0.3;
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath(); ctx.arc(faceX, faceY, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a1c10';
  ctx.beginPath(); ctx.arc(faceX + fx * 2 + px * 3, faceY + fy * 2 + py * 3, 1.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(faceX + fx * 2 - px * 3, faceY + fy * 2 - py * 3, 1.3, 0, Math.PI * 2); ctx.fill();
  // Axe: a wide white arc while swinging, held at her side when idle so the
  // chopper reads even before the first swing.
  if (p.attackFlash > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, p.hasSpear ? 80 : 56, p.facing - 1.1, p.facing + 1.1); ctx.stroke();
    ctx.fillStyle = '#c8ccd2';
    ctx.save(); ctx.rotate(p.facing); ctx.fillRect(34, -3, 26, 6); ctx.restore();
  } else {
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(fx * 10, fy * 10); ctx.lineTo(fx * 26, fy * 26); ctx.stroke();
    ctx.fillStyle = '#c8ccd2';
    ctx.save(); ctx.translate(fx * 28, fy * 28); ctx.rotate(p.facing);
    ctx.fillRect(-2, -5, 10, 10); ctx.restore();
    if (p.hasSpear) {
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(fx * 10, fy * 10); ctx.lineTo(fx * 44, fy * 44); ctx.stroke();
    }
  }
  ctx.restore();
  // Torch glow ring around Mara when she carries one.
  if (p.hasTorch || p.hasFlintTorch) {
    ctx.fillStyle = 'rgba(255,180,80,0.10)';
    ctx.beginPath(); ctx.arc(p.x, p.y, 46, 0, Math.PI * 2); ctx.fill();
  }
}

function drawParticles(ctx, game) {
  const p = game.particles;
  for (const pt of p.list) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of p.floaters) {
    ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
    text(ctx, f.text, f.x, f.y, 15, f.color, 'center');
  }
  ctx.globalAlpha = 1;
}

let lightCanvas = null;
function drawLighting(ctx, game, cam) {
  const world = game.world;
  const nightness = world.phase === 'night' ? 1 : world.phase === 'dusk' ? 0.55 : world.phase === 'dawn' ? 0.12 : 0;
  if (nightness <= 0) return;
  if (!lightCanvas) {
    if (typeof document === 'undefined') return;
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VIEW.width; lightCanvas.height = VIEW.height;
  }
  const lc = lightCanvas.getContext('2d');
  lc.clearRect(0, 0, VIEW.width, VIEW.height);
  lc.globalCompositeOperation = 'source-over';
  lc.fillStyle = `rgba(8,14,34,${0.72 * nightness})`;
  lc.fillRect(0, 0, VIEW.width, VIEW.height);
  lc.globalCompositeOperation = 'destination-out';
  const cut = (wx, wy, r) => {
    const x = wx - cam.x, y = wy - cam.y;
    if (x < -r || x > VIEW.width + r || y < -r || y > VIEW.height + r) return;
    const g = lc.createRadialGradient(x, y, 10, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.75)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lc.fillStyle = g;
    lc.beginPath(); lc.arc(x, y, r, 0, Math.PI * 2); lc.fill();
  };
  for (const b of world.buildings) {
    if (b.kind === 'campfire' && b.lit) cut(b.x, b.y, 250);
    if (b.kind === 'torch' && b.lit) cut(b.x, b.y, 160);
    if (b.kind === 'signal' && b.lit) cut(b.x, b.y, 300);
  }
  cut(game.player.x, game.player.y, game.player.hasFlintTorch ? 220 : game.player.hasTorch ? 160 : 90);
  ctx.drawImage(lightCanvas, 0, 0);
  // Stars and fireflies only read at night.
  if (world.phase === 'night') {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 40; i += 1) {
      const sx = (hash2(i, 11) * VIEW.width + game.animTime * 2) % VIEW.width;
      const sy = hash2(11, i) * 260;
      ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(game.animTime * 1.5 + i));
      ctx.fillRect(sx, sy, 2.5, 2.5);
    }
    ctx.globalAlpha = 1;
    for (const f of world.fireflies) {
      const fx = f.x - cam.x, fy = f.y - cam.y;
      if (fx < 0 || fx > VIEW.width || fy < 0 || fy > VIEW.height) continue;
      // v8: the old 2.5 px dots at 0.35 alpha were specks you had to hunt
      // for — a firefly should glow. Bigger core, a soft halo around it,
      // and a higher alpha floor so they read in the night frame.
      const glow = 0.5 + 0.5 * Math.abs(Math.sin(game.animTime * 2 + f.phase));
      ctx.globalAlpha = glow * 0.25;
      ctx.fillStyle = '#c8ff7a';
      ctx.beginPath(); ctx.arc(fx, fy, 8, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = glow;
      ctx.beginPath(); ctx.arc(fx, fy, 3.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function drawWeather(ctx, game) {
  const world = game.world;
  // Warm tint sells the hour: gold-pink at dawn, orange at dusk. v6 A/B
  // (tint 0.26 vs 0.22) found the tint was not the paleness — the ground
  // and fog were. v8 variant B cuts the dawn tint 0.22 -> 0.12 anyway now
  // that the ground is deeper: the tint was still washing the grass toward
  // cream in the dawn thumb, and 0.12 keeps the gold hour without the wash.
  if (world.phase === 'dawn') {
    ctx.fillStyle = 'rgba(255,170,110,0.12)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  } else if (world.phase === 'dusk') {
    ctx.fillStyle = 'rgba(242,140,60,0.10)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  if (world.weather === 'rain') {
    ctx.strokeStyle = 'rgba(180,200,255,0.5)'; ctx.lineWidth = 1.5;
    for (const d of world.rainDrops) {
      const x = ((d.x + game.animTime * 60) % WORLD.width);
      const y = ((d.y + game.animTime * d.speed) % WORLD.height);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 6, y + 16); ctx.stroke();
    }
  } else if (world.weather === 'fog') {
    // Morning fog over a dawn sky reads warm, not cold grey — the v3 dawn
    // shot looked washed-out largely because of this cool overlay. v8: the
    // dawn fog halves (0.12 -> 0.06) — five overlapping fog ellipses at
    // 0.12 stacked into a cream blanket over the whole dawn frame.
    const fogColor = world.phase === 'dawn' ? 'rgba(247,201,160,0.06)' : 'rgba(220,228,235,0.10)';
    ctx.fillStyle = fogColor;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = fogColor;
    for (let i = 0; i < 5; i += 1) {
      const fx = ((i * 340 + game.animTime * 12) % (VIEW.width + 300)) - 150;
      ctx.beginPath(); ctx.ellipse(fx, 120 + i * 120, 260, 46, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (world.phase === 'day') {
    for (const b of world.birds) {
      const bx = ((b.x + game.animTime * b.vx) % (WORLD.width + 200)) - 100;
      const by = b.y + Math.sin(game.animTime + b.phase) * 20;
      // v8: the old birds were 18 px wide at 0.7 alpha — a faint "m" you
      // could miss. A third bigger and darker, they read as birds now.
      ctx.strokeStyle = 'rgba(40,40,40,0.85)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(bx - 11, by); ctx.quadraticCurveTo(bx - 3, by - 8 - Math.sin(game.animTime * 6) * 4, bx + 2, by); ctx.quadraticCurveTo(bx + 8, by - 8 - Math.sin(game.animTime * 6) * 4, bx + 13, by); ctx.stroke();
    }
  }
}

// ---- HUD: every edge of the frame carries information, like the winners. ----
function drawHud(ctx, game) {
  const world = game.world;
  const p = game.player;
  const cam = cameraFor(game);
  if (game.screen === SCREEN_TITLE) return;
  // Top bar.
  panel(ctx, 10, 8, 420, 46, 0.78);
  text(ctx, '🔥 EMBERFALL', 26, 31, 20, '#ffd166');
  text(ctx, clockLabel(world.day, world.time), 210, 31, 17, '#ffffff');
  const phaseIcon = world.phase === 'night' ? '🌙' : world.phase === 'dusk' ? '🌇' : world.phase === 'dawn' ? '🌅' : '☀️';
  text(ctx, `${phaseIcon} ${world.phase.toUpperCase()}`, 330, 31, 15, '#ffffff');
  // Objective, top centre.
  const obj = mainObjective(game);
  const ow = ctx.measureText(obj).width + 60;
  panel(ctx, VIEW.width / 2 - ow / 2, 8, ow, 46, 0.78);
  text(ctx, obj, VIEW.width / 2, 31, 16, '#ffd166', 'center');
  // Day / night pips, top right.
  panel(ctx, VIEW.width - 260, 8, 250, 46, 0.78);
  for (let i = 1; i <= TOTAL_NIGHTS; i += 1) {
    const x = VIEW.width - 244 + i * 34;
    ctx.fillStyle = i <= world.stats.nightsSurvived ? '#ffd166' : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(x, 31, 11, 0, Math.PI * 2); ctx.fill();
    text(ctx, String(i), x, 31, 12, '#1a1a1a', 'center');
  }
  text(ctx, 'NIGHTS', VIEW.width - 40, 31, 12, '#ffffff', 'center');
  // Boss bar.
  const alpha = world.wolves.find((w) => w.alpha);
  if (alpha) {
    panel(ctx, VIEW.width / 2 - 210, 62, 420, 40, 0.8);
    text(ctx, `⚠ ${alpha.name}`, VIEW.width / 2, 76, 16, '#ff6b6b', 'center');
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(VIEW.width / 2 - 190, 88, 380, 8);
    ctx.fillStyle = '#ff2e2e'; ctx.fillRect(VIEW.width / 2 - 190, 88, 380 * (alpha.hp / alpha.maxHp), 8);
  }
  // Left: quest checklist.
  const quests = buildQuests(game);
  const qh = 44 + quests.length * 24;
  panel(ctx, 10, 64, 300, qh, 0.72);
  text(ctx, '✓ OBJECTIVES', 24, 84, 15, '#8fd14f');
  quests.forEach((q, i) => {
    text(ctx, q.done ? '☑' : '☐', 24, 108 + i * 24, 15, q.done ? '#8fd14f' : '#ffffff');
    text(ctx, q.text, 46, 108 + i * 24, 13, q.done ? '#9db89a' : '#ffffff');
  });
  // Right: threat + weather panel.
  const wolvesLeft = world.wolves.length;
  const th = world.phase === 'night' || world.phase === 'dusk' ? 148 : 118;
  panel(ctx, VIEW.width - 310, 64, 300, th, 0.72);
  text(ctx, '⚠ THREAT', VIEW.width - 296, 84, 15, '#ff6b6b');
  text(ctx, world.phase === 'night' ? `WOLVES OUT: ${wolvesLeft}` : world.phase === 'dusk' ? 'WOLVES AT DUSK — GET READY' : 'NO WOLVES — DAYLIGHT IS SAFE', VIEW.width - 296, 108, 13, '#ffffff');
  if (world.phase === 'night' || world.phase === 'dusk') {
    const alphaName = world.day === 3 ? 'ASH, THE GREY ALPHA' : world.day === 5 ? 'THE PACK LEADER' : 'PACK HUNTING';
    text(ctx, `TONIGHT: ${alphaName}`, VIEW.width - 296, 132, 13, '#ffd166');
    text(ctx, `WOLVES: ${wolvesLeft}  •  NIGHT ${world.day}/5`, VIEW.width - 296, 154, 13, '#ffffff');
  }
  text(ctx, `WEATHER: ${world.weather.toUpperCase()}${world.weather === 'rain' ? ' — FIRE −20%' : ''}`, VIEW.width - 296, world.phase === 'night' || world.phase === 'dusk' ? 176 : 132, 13, '#9ecfff');
  // Minimap, bottom left — round, clean, campfire orange, player red.
  // Lifted so its label never clips off the bottom of the frame.
  const mmX = 92, mmY = VIEW.height - 100, mmR = 74;
  ctx.save();
  ctx.beginPath(); ctx.arc(mmX, mmY, mmR, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = 'rgba(30,62,34,0.94)';
  ctx.fillRect(mmX - mmR, mmY - mmR, mmR * 2, mmR * 2);
  const scale = (mmR * 2) / WORLD.width;
  ctx.fillStyle = '#e9d18c';
  ctx.fillRect(mmX - mmR, mmY - mmR + WORLD.beachY * scale, mmR * 2, (WORLD.waterY - WORLD.beachY) * scale);
  ctx.fillStyle = '#3d9bd6';
  ctx.fillRect(mmX - mmR, mmY - mmR + WORLD.waterY * scale, mmR * 2, mmR * 2);
  for (const n of world.nodes) {
    if (!n.alive) continue;
    if (n.kind !== 'tree' && n.kind !== 'berry' && n.kind !== 'rock') continue;
    ctx.fillStyle = n.kind === 'tree' ? '#3fae4a' : n.kind === 'berry' ? '#ff6b8f' : '#c3ccd4';
    ctx.fillRect(mmX - mmR + n.x * scale - 2, mmY - mmR + n.y * scale - 2, 4, 4);
  }
  for (const b of world.buildings) {
    ctx.fillStyle = b.kind === 'signal' ? '#ffd166' : '#ff7a2f';
    ctx.beginPath(); ctx.arc(mmX - mmR + b.x * scale, mmY - mmR + b.y * scale, b.kind === 'signal' ? 6 : 4, 0, Math.PI * 2); ctx.fill();
  }
  for (const w of world.wolves) {
    ctx.fillStyle = '#ff2e2e';
    ctx.beginPath(); ctx.arc(mmX - mmR + w.x * scale, mmY - mmR + w.y * scale, w.alpha ? 5 : 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#e5483f'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(mmX - mmR + p.x * scale, mmY - mmR + p.y * scale, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,214,130,0.8)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(mmX, mmY, mmR, 0, Math.PI * 2); ctx.stroke();
  text(ctx, 'EMBERFALL ISLE', mmX, mmY + mmR + 14, 11, '#ffffff', 'center');
  // Bottom centre: hearts + hunger + hotbar. The resource name sits BELOW
  // each slot, inside the panel — never clipped by the panel's top edge.
  const hbY = VIEW.height - 58;
  panel(ctx, 300, hbY - 8, 680, 64, 0.78);
  for (let i = 0; i < p.maxHp; i += 1) drawHeart(ctx, 330 + i * 30, hbY + 20, 11, i < Math.floor(p.hp));
  text(ctx, 'HP', 330, hbY - 2, 11, '#ffffff', 'center');
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(500, hbY + 6, 150, 14);
  ctx.fillStyle = p.hunger > 50 ? '#8fd14f' : p.hunger > 25 ? '#ffb347' : '#ff5a5a';
  ctx.fillRect(500, hbY + 6, 150 * (p.hunger / 100), 14);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.strokeRect(500, hbY + 6, 150, 14);
  text(ctx, `🍖 ${Math.floor(p.hunger)}`, 575, hbY + 30, 11, '#ffffff', 'center');
  HOTBAR.forEach((key, i) => {
    const x = 680 + i * 46;
    const sel = game.hotbarSel === i + 1;
    ctx.fillStyle = sel ? 'rgba(255,209,102,0.5)' : 'rgba(0,0,0,0.55)';
    ctx.strokeStyle = sel ? '#ffd166' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = sel ? 3 : 1.5;
    roundRect(ctx, x, hbY - 2, 40, 40, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = RESOURCE_COLORS[key];
    ctx.beginPath(); ctx.arc(x + 20, hbY + 14, 8, 0, Math.PI * 2); ctx.fill();
    text(ctx, String(p.inv[key] || 0), x + 20, hbY + 32, 12, '#ffffff', 'center');
    text(ctx, RESOURCE_NAMES[key].slice(0, 4), x + 20, hbY + 48, 9, '#ffffff', 'center');
  });
  // Feats counter, bottom right.
  panel(ctx, VIEW.width - 210, hbY - 8, 200, 64, 0.78);
  text(ctx, `🏆 FEATS ${game.feats.unlocked.length}/${FEATS.length}`, VIEW.width - 110, hbY + 12, 14, '#ffd166', 'center');
  text(ctx, `WOLVES ${world.stats.wolvesSlain}  •  WOOD ${world.stats.woodChopped}`, VIEW.width - 110, hbY + 34, 11, '#ffffff', 'center');
  // Toasts, top right under the threat panel — or on the left while the
  // craft panel owns the right side.
  const toastX = game.craftOpen ? 10 : VIEW.width - 310;
  const toastY0 = game.craftOpen ? 292 : 220;
  game.toasts.forEach((t, i) => {
    const ty = toastY0 + i * 30;
    ctx.globalAlpha = Math.min(1, t.t);
    panel(ctx, toastX, ty, 300, 24, 0.85);
    text(ctx, t.text, toastX + 14, ty + 12, 13, t.color);
    ctx.globalAlpha = 1;
  });
  // Banner, centre.
  if (game.banner && game.banner.t > 0) {
    const a = Math.min(1, game.banner.t * 2);
    ctx.globalAlpha = a;
    const bw = 620;
    panel(ctx, VIEW.width / 2 - bw / 2, 170, bw, 84, 0.85);
    text(ctx, game.banner.text, VIEW.width / 2, 196, 28, '#ffd166', 'center');
    if (game.banner.sub) text(ctx, game.banner.sub, VIEW.width / 2, 228, 15, '#ffffff', 'center');
    ctx.globalAlpha = 1;
  }
  // Mara's dialog box, bottom centre above the hotbar.
  if (game.dialog.t > 0 && game.screen === SCREEN_PLAY) {
    panel(ctx, 300, VIEW.height - 158, 680, 62, 0.8);
    // Mara's portrait: a face, not a letter — the dialog reads as a person
    // talking (winner pattern: dialog box + portrait in one frame).
    const px = 332, py = VIEW.height - 127;
    ctx.fillStyle = '#2f4a2a';
    ctx.beginPath(); ctx.arc(px, py, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath(); ctx.arc(px, py - 3, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath(); ctx.arc(px, py - 4, 9, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#e5483f';
    ctx.fillRect(px - 10, py + 8, 20, 6);
    ctx.fillStyle = '#2a1c10';
    ctx.beginPath(); ctx.arc(px - 3.5, py - 3, 1.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(px + 3.5, py - 3, 1.2, 0, Math.PI * 2); ctx.fill();
    const words = game.dialog.text;
    text(ctx, 'MARA:', 360, VIEW.height - 142, 13, '#ffd166');
    wrapText(ctx, words, 360, VIEW.height - 122, 620, 13, '#ffffff');
  }
  // Build ghost preview.
  if (game.buildMode && game.screen === SCREEN_PLAY) {
    const gx = Math.round((game.mouseWorld.x) / 46) * 46 - cam.x;
    const gy = Math.round((game.mouseWorld.y) / 46) * 46 - cam.y;
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = '#8fd14f';
    ctx.fillRect(gx - 23, gy - 23, 46, 46);
    ctx.globalAlpha = 1;
    text(ctx, BUILD_NAMES[game.buildKind], gx, gy - 34, 13, '#ffffff', 'center');
  }
  // Controls hint, tiny, bottom right corner — hidden while Mara is talking,
  // so it never collides with her dialog box.
  if (game.dialog.t <= 0) {
    text(ctx, 'WASD move • Click/E gather • Q craft • B build • SPACE dash • F eat • P pause', VIEW.width - 12, VIEW.height - 118, 11, 'rgba(255,255,255,0.75)', 'right');
  }
}

function wrapText(ctx, str, x, y, maxW, size, color) {
  const words = str.split(' ');
  let line = '', yy = y;
  ctx.font = `bold ${size}px Trebuchet MS, Verdana, sans-serif`;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      text(ctx, line, x, yy, size, color);
      line = w; yy += 16;
    } else line = test;
  }
  if (line) text(ctx, line, x, yy, size, color);
}

function drawCraftPanel(ctx, game) {
  const p = game.player;
  game.uiRects.craft = [];
  const px = VIEW.width - 480, py = 200, pw = 460, ph = 440;
  panel(ctx, px, py, pw, ph, 0.92);
  text(ctx, '🔨 CRAFTING  (Q to close)', px + 20, py + 24, 18, '#ffd166');
  text(ctx, `WOOD ${p.inv.wood}  STONE ${p.inv.stone}  BERRY ${p.inv.berry}  FIBER ${p.inv.fiber}`, px + 20, py + 46, 12, '#ffffff');
  text(ctx, `MEAT ${p.inv.meat}  HERB ${p.inv.herb}  FLINT ${p.inv.flint}  HONEY ${p.inv.honey}`, px + 20, py + 64, 12, '#ffffff');
  let y = py + 84;
  RECIPES.forEach((r, i) => {
    const has = (() => {
      for (const k of Object.keys(r.cost)) if ((p.inv[k] || 0) < r.cost[k]) return false;
      if (r.needs === 'campfire' && !game.world.buildings.some((b) => b.kind === 'campfire')) return false;
      if (r.needs === 'workbench' && !game.world.buildings.some((b) => b.kind === 'workbench')) return false;
      return true;
    })();
    const sel = game.selectedRecipe === i;
    ctx.fillStyle = sel ? 'rgba(255,209,102,0.25)' : 'rgba(255,255,255,0.06)';
    roundRect(ctx, px + 12, y, pw - 24, 26, 6); ctx.fill();
    if (sel) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; roundRect(ctx, px + 12, y, pw - 24, 26, 6); ctx.stroke(); }
    const costStr = Object.entries(r.cost).map(([k, v]) => `${v} ${k.toUpperCase()}`).join(' + ');
    text(ctx, `${r.name}`, px + 22, y + 9, 12, has ? '#ffffff' : '#9a9a9a');
    text(ctx, costStr + (r.needs ? `  [${r.needs.toUpperCase()}]` : ''), px + 22, y + 20, 10, has ? '#8fd14f' : '#ff8a7a');
    const made = game.stash[{ axe: 'axe', torch: 'torchItem', flinttorch: 'flintTorchItem', meal: 'meal', honeymeal: 'honeymeal', remedy: 'remedy', bandage: 'bandage', spear: 'spear' }[r.id]] || 0;
    if (made > 0) text(ctx, `x${made}`, px + pw - 30, y + 13, 12, '#ffd166', 'right');
    game.uiRects.craft.push({ recipe: r, x: px + 12, y, w: pw - 24, h: 26 });
    y += 27;
  });
  text(ctx, 'Click a recipe to craft it. Axe 2x chop • Spear +range • Meal heals.', px + 20, py + ph - 12, 11, '#9ecfff');
}

function drawBuildBar(ctx, game) {
  const bw = 660;
  panel(ctx, VIEW.width / 2 - bw / 2, VIEW.height - 216, bw, 52, 0.9);
  text(ctx, 'BUILD  (click the ground to place, B to close)', VIEW.width / 2, VIEW.height - 202, 13, '#ffd166', 'center');
  BUILD_KINDS.forEach((kind, i) => {
    const x = VIEW.width / 2 - bw / 2 + 20 + i * 106;
    const sel = game.buildKind === kind;
    ctx.fillStyle = sel ? 'rgba(255,209,102,0.4)' : 'rgba(0,0,0,0.5)';
    roundRect(ctx, x, VIEW.height - 196, 96, 26, 6); ctx.fill(); ctx.stroke();
    const cost = Object.entries(BUILD_COSTS[kind]).map(([k, v]) => `${v}${k[0].toUpperCase()}`).join('+');
    text(ctx, `${i + 1} ${BUILD_NAMES[kind]} ${cost}`, x + 48, VIEW.height - 183, 10, '#ffffff', 'center');
  });
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(10,16,10,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, VIEW.width / 2 - 380, 84, 760, 480, 0.9);
  text(ctx, '🔥 EMBERFALL 🔥', VIEW.width / 2, 140, 52, '#ffd166', 'center', '900');
  text(ctx, 'FIVE NIGHTS TO RESCUE', VIEW.width / 2, 188, 24, '#ffffff', 'center');
  text(ctx, 'Mara the cartographer shipwrecked on Emberfall Isle.', VIEW.width / 2, 226, 16, '#ffffff', 'center');
  text(ctx, 'Gather by day. Build by dusk. Survive the wolves by night.', VIEW.width / 2, 250, 16, '#ffffff', 'center');
  text(ctx, 'Light the signal fire — the rescue ship comes at dawn of day 6.', VIEW.width / 2, 274, 16, '#ffd166', 'center');
  const counts = ['5 NIGHTS', '2 ALPHAS', '12 RECIPES', '6 BUILDS', '8 RESOURCES', '20 FEATS', '3 WEATHERS'];
  counts.forEach((c, i) => {
    const x = VIEW.width / 2 - 300 + (i % 4) * 160;
    const y = 316 + Math.floor(i / 4) * 34;
    ctx.fillStyle = 'rgba(255,209,102,0.18)';
    roundRect(ctx, x - 70, y - 14, 140, 26, 8); ctx.fill();
    text(ctx, c, x, y, 13, '#ffd166', 'center');
  });
  text(ctx, 'WASD move  •  Click / E gather & fight  •  Q craft  •  B build  •  SPACE dash  •  F eat berry  •  P pause', VIEW.width / 2, 420, 13, '#ffffff', 'center');
  text(ctx, 'The wolves hunt at night. The fire is your friend. ASH comes on night 3.', VIEW.width / 2, 446, 13, '#ff9d9d', 'center');
  // Start button.
  const bx = VIEW.width / 2 - 130, by = 478, bw = 260, bh = 56;
  ctx.fillStyle = '#e5483f';
  roundRect(ctx, bx, by, bw, bh, 12); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
  roundRect(ctx, bx, by, bw, bh, 12); ctx.stroke();
  text(ctx, '▶  START — DAY 1', VIEW.width / 2, by + 28, 22, '#ffffff', 'center');
  game.uiRects.buttons = [{ id: 'start', x: bx, y: by, w: bw, h: bh }];
  if (game.best > 0) text(ctx, `BEST: ${game.best}/20 FEATS`, VIEW.width / 2, by + 78, 13, '#8fd14f', 'center');
}

function drawPause(ctx, game) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, '⏸ PAUSED', VIEW.width / 2, 300, 44, '#ffffff', 'center', '900');
  text(ctx, 'Press P to keep playing', VIEW.width / 2, 350, 16, '#ffd166', 'center');
  text(ctx, `Feats unlocked: ${game.feats.unlocked.length}/20`, VIEW.width / 2, 384, 14, '#ffffff', 'center');
}

function drawOver(ctx, game) {
  ctx.fillStyle = 'rgba(20,4,4,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, game.overReason || 'YOU FELL', VIEW.width / 2, 280, 44, '#ff6b6b', 'center', '900');
  text(ctx, 'Mara wakes at dawn of the same day — half her pack is gone, but she lives.', VIEW.width / 2, 330, 16, '#ffffff', 'center');
  text(ctx, `Nights survived: ${game.world.stats.nightsSurvived}  •  Wolves slain: ${game.world.stats.wolvesSlain}`, VIEW.width / 2, 362, 15, '#ffd166', 'center');
  text(ctx, 'Click or press Enter to wake up and try again', VIEW.width / 2, 410, 16, '#ffffff', 'center');
}

function drawRescued(ctx, game) {
  ctx.fillStyle = 'rgba(8,20,32,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, '🚢 RESCUED!', VIEW.width / 2, 200, 56, '#ffd166', 'center', '900');
  text(ctx, 'At dawn of day 6 the ship saw the smoke — Mara is going home.', VIEW.width / 2, 252, 17, '#ffffff', 'center');
  const s = game.world.stats;
  const rows = [
    `Nights survived: ${s.nightsSurvived}/5`,
    `Wolves slain: ${s.wolvesSlain}  •  Alphas slain: ${s.alphasSlain}`,
    `Wood chopped: ${s.woodChopped}  •  Stone mined: ${s.stoneMined}`,
    `Meals cooked: ${s.mealsCooked}  •  Buildings placed: ${s.buildingsPlaced}`,
    `Feats unlocked: ${game.feats.unlocked.length}/20`,
  ];
  rows.forEach((r, i) => text(ctx, r, VIEW.width / 2, 300 + i * 30, 16, '#ffffff', 'center'));
  text(ctx, 'Click or press Enter to return to the title screen', VIEW.width / 2, 480, 15, '#ffd166', 'center');
}
