// Everything the eye sees: the Reach (stars, nebulae, planets, stations,
// asteroids), the Kestrel, and the whole interface — HUD, log, minimap,
// panels and screens. It only paints state; the rules live in world.js.
import { CARGO_MAX, FLARE_WARN_SECONDS, ORE_NAMES, ORE_VALUES, SHIP, SURVEY_SECONDS, UPGRADE_NAMES, UPGRADE_PRICES } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = "'Segoe UI', system-ui, sans-serif";
const MONO = "'Cascadia Code', Consolas, monospace";

function bar(ctx, x, y, w, h, fraction, fill, empty) {
  ctx.fillStyle = empty;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, fraction)), h);
}

function panel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(8, 14, 28, ${alpha ?? 0.78})`;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(127, 212, 232, 0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.font = `${weight ?? 400} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align ?? 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let scale = 1;

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = Math.max(0.45, Math.min(1.05, width / 1400));
  }
  resize();
  window.addEventListener('resize', resize);

  function worldToScreen(x, y, camX, camY) {
    return { x: (x - camX) * scale + width / 2, y: (y - camY) * scale + height / 2 };
  }
  function screenToWorld(sx, sy, camX, camY) {
    return { x: (sx - width / 2) / scale + camX, y: (sy - height / 2) / scale + camY };
  }

  function drawStars(state, camX, camY) {
    for (const star of state.stars) {
      const par = 1 - star.layer * 0.18;
      const sx = (star.x - camX * par) * scale + width / 2;
      const sy = (star.y - camY * par) * scale + height / 2;
      if (sx < -4 || sx > width + 4 || sy < -4 || sy > height + 4) continue;
      const twinkle = 0.55 + 0.45 * Math.sin(state.time * 2 + star.tw);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = star.layer === 0 ? '#ffffff' : '#9fc4e8';
      ctx.fillRect(sx, sy, star.r, star.r);
    }
    ctx.globalAlpha = 1;
  }

  function drawNebulae(state, camX, camY) {
    for (const neb of state.nebulae) {
      const p = worldToScreen(neb.x, neb.y, camX, camY);
      const r = neb.r * scale;
      if (p.x < -r || p.x > width + r || p.y < -r || p.y > height + r) continue;
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      grad.addColorStop(0, neb.color + '77');
      grad.addColorStop(1, neb.color + '00');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlanet(ctx2, planet, camX, camY, time) {
    const p = worldToScreen(planet.x, planet.y, camX, camY);
    const r = planet.r * scale;
    if (p.x < -r - 80 || p.x > width + r + 80 || p.y < -r - 80 || p.y > height + r + 80) return;
    // Atmosphere glow.
    const glow = ctx2.createRadialGradient(p.x, p.y, r * 0.8, p.x, p.y, r * 1.35);
    glow.addColorStop(0, planet.color + '33');
    glow.addColorStop(1, planet.color + '00');
    ctx2.fillStyle = glow;
    ctx2.beginPath();
    ctx2.arc(p.x, p.y, r * 1.35, 0, Math.PI * 2);
    ctx2.fill();
    if (planet.ring) {
      ctx2.strokeStyle = planet.accent;
      ctx2.lineWidth = Math.max(2, r * 0.08);
      ctx2.beginPath();
      ctx2.ellipse(p.x, p.y, r * 1.5, r * 0.42, -0.4, 0, Math.PI * 2);
      ctx2.stroke();
    }
    const grad = ctx2.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
    grad.addColorStop(0, planet.color);
    grad.addColorStop(1, planet.accent);
    ctx2.fillStyle = grad;
    ctx2.beginPath();
    ctx2.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx2.fill();
    // Craters.
    ctx2.fillStyle = planet.accent + 'aa';
    for (const crater of planet.craters) {
      const cx = p.x + Math.cos(crater.a) * crater.d * r;
      const cy = p.y + Math.sin(crater.a) * crater.d * r;
      ctx2.beginPath();
      ctx2.arc(cx, cy, crater.r * scale, 0, Math.PI * 2);
      ctx2.fill();
    }
    // Surveyed marker, above the planet — only when it fits on screen.
    if (planet.surveyed && p.y - r - 14 > 0) {
      ctx2.strokeStyle = '#7dff9a';
      ctx2.lineWidth = 2;
      ctx2.beginPath();
      ctx2.arc(p.x, p.y, r + 8, 0, Math.PI * 2);
      ctx2.stroke();
      ctx2.fillStyle = '#7dff9a';
      ctx2.font = `700 ${Math.max(11, 13 * scale)}px ${FONT}`;
      ctx2.textAlign = 'center';
      ctx2.fillText('✓ SURVEYED', p.x, p.y - r - 14);
    }
    // Name label, below the planet — only when it fits on screen.
    if (p.y + r + 38 < height && p.y + r + 22 > 12) {
      ctx2.fillStyle = '#e8f2ff';
      ctx2.font = `700 ${Math.max(12, 15 * scale)}px ${FONT}`;
      ctx2.textAlign = 'center';
      ctx2.fillText(planet.name.toUpperCase(), p.x, p.y + r + 22);
      ctx2.font = `400 ${Math.max(10, 12 * scale)}px ${FONT}`;
      ctx2.fillStyle = '#9fc4e8';
      ctx2.fillText(`${ORE_NAMES[planet.ore]} · ${planet.surveyed ? 'mapped' : 'unsurveyed'}`, p.x, p.y + r + 38);
    }
    // Moon.
    if (planet.moon) {
      const ma = planet.moon.phase + time * planet.moon.speed;
      const mx = p.x + Math.cos(ma) * planet.moon.orbit * scale;
      const my = p.y + Math.sin(ma) * planet.moon.orbit * scale;
      ctx2.fillStyle = '#c8ccd4';
      ctx2.beginPath();
      ctx2.arc(mx, my, planet.moon.r * scale, 0, Math.PI * 2);
      ctx2.fill();
    }
  }

  function drawStation(station, camX, camY) {
    const p = worldToScreen(station.x, station.y, camX, camY);
    const r = station.r * scale;
    if (p.x < -r - 60 || p.x > width + r + 60 || p.y < -r - 60 || p.y > height + r + 60) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(station.spin);
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 215, 106, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#3a5a7a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    // Name label, below the station — only when it fits on screen.
    if (p.y + r + 38 < height && p.y + r + 22 > 12) {
      ctx.fillStyle = '#e8f2ff';
      ctx.font = `700 ${Math.max(12, 15 * scale)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(station.name.toUpperCase(), p.x, p.y + r + 22);
      ctx.font = `400 ${Math.max(10, 12 * scale)}px ${FONT}`;
      ctx.fillStyle = '#ffd76a';
      ctx.fillText('STATION · refuel · repair · trade', p.x, p.y + r + 38);
    }
  }

  function drawAsteroids(state, camX, camY) {
    ctx.fillStyle = '#8a8f98';
    ctx.strokeStyle = '#5a5f68';
    ctx.lineWidth = 1.5;
    for (const rock of state.asteroids) {
      const p = worldToScreen(rock.x, rock.y, camX, camY);
      const r = rock.r * scale;
      if (p.x < -r - 20 || p.x > width + r + 20 || p.y < -r - 20 || p.y > height + r + 20) continue;
      ctx.beginPath();
      for (let i = 0; i < rock.verts.length; i += 1) {
        const a = rock.rot + (i / rock.verts.length) * Math.PI * 2;
        const rr = r * rock.verts[i];
        const px = p.x + Math.cos(a) * rr;
        const py = p.y + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawShip(state, camX, camY) {
    const ship = state.ship;
    const p = worldToScreen(ship.x, ship.y, camX, camY);
    ctx.save();
    ctx.translate(p.x, p.y);
    if (ship.hitFlash > 0) {
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(state.time * 40);
    }
    if (ship.thrusting) {
      const flick = 14 + Math.random() * 10;
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.moveTo(-12, 6);
      ctx.lineTo(-12 - flick, 0);
      ctx.lineTo(-12, -6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.moveTo(-12, 3.5);
      ctx.lineTo(-12 - flick * 0.6, 0);
      ctx.lineTo(-12, -3.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.rotate(ship.angle);
    // The Kestrel: a dart hull with swept wings, pale against the dark.
    ctx.fillStyle = '#dfe9f5';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, -11);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2f6fb2';
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-6, -7);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7fd4ff';
    ctx.beginPath();
    ctx.arc(4, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
    // Waypoint marker and the line that leads to it.
    if (state.waypoint) {
      const w = worldToScreen(state.waypoint.x, state.waypoint.y, camX, camY);
      ctx.strokeStyle = 'rgba(125, 255, 154, 0.5)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(w.x, w.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#7dff9a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w.x, w.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w.x - 14, w.y);
      ctx.lineTo(w.x + 14, w.y);
      ctx.moveTo(w.x, w.y - 14);
      ctx.lineTo(w.x, w.y + 14);
      ctx.stroke();
    }
    // Particles: exhaust, drill sparks, wreckage.
    for (const pt of state.particles) {
      const pp = worldToScreen(pt.x, pt.y, camX, camY);
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life * 2));
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawMinimap(state) {
    const mw = 190;
    const mh = 124;
    const x = width - mw - 14;
    const y = 14;
    panel(ctx, x, y, mw, mh, 0.72);
    const sx = mw / 6400;
    const sy = mh / 4200;
    for (const planet of state.planets) {
      ctx.fillStyle = planet.surveyed ? '#7dff9a' : planet.color;
      ctx.beginPath();
      ctx.arc(x + planet.x * sx, y + planet.y * sy, planet.surveyed ? 4 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const station of state.stations) {
      ctx.fillStyle = '#ffd76a';
      ctx.fillRect(x + station.x * sx - 3, y + station.y * sy - 3, 6, 6);
    }
    if (state.waypoint) {
      ctx.strokeStyle = '#7dff9a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x + state.waypoint.x * sx, y + state.waypoint.y * sy, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    const ship = state.ship;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + ship.x * sx, y + ship.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + ship.x * sx, y + ship.y * sy, 7, 0, Math.PI * 2);
    ctx.stroke();
    text(ctx, 'VELA REACH', x + 6, y + mh - 8, 10, '#9fc4e8');
    text(ctx, `${state.surveyed} / 9 SURVEYED`, x + mw - 6, y + mh - 8, 10, '#7dff9a', 'right', 700);
  }

  function drawHud(state, screen, formatTime, oreCarried, fuelMax) {
    const ship = state.ship;
    // Top-left: credits, fuel, hull, cargo.
    panel(ctx, 14, 14, 300, 118, 0.72);
    text(ctx, 'SS KESTREL', 26, 36, 13, '#e8f2ff', 'left', 700);
    text(ctx, `${Math.round(ship.credits)} CR`, 302, 36, 16, '#ffd76a', 'right', 700);    text(ctx, 'FUEL', 26, 58, 11, '#9fc4e8', 'left', 700);
    bar(ctx, 70, 48, 180, 10, ship.fuel / fuelMax(), '#ff9a3c', 'rgba(255,255,255,0.12)');
    text(ctx, `${Math.round(ship.fuel)} / ${fuelMax()}`, 256, 58, 11, '#e8f2ff', 'left', 700);
    text(ctx, 'HULL', 26, 80, 11, '#9fc4e8', 'left', 700);
    bar(ctx, 70, 70, 180, 10, ship.hull / SHIP.hullMax, ship.hull > 40 ? '#7dff9a' : '#ff5a5a', 'rgba(255,255,255,0.12)');
    text(ctx, `${Math.round(ship.hull)}%`, 256, 80, 11, '#e8f2ff', 'left', 700);
    const oreEntries = Object.entries(ship.ore).filter(([, n]) => n >= 0.5);
    const oreText = oreEntries.length === 0
      ? 'CARGO empty'
      : `CARGO ${oreCarried().toFixed(0)} / ${CARGO_MAX} — ` + oreEntries.map(([k, n]) => `${ORE_NAMES[k]} ${n.toFixed(0)}`).join(' · ');
    text(ctx, oreText, 26, 104, 12, '#e8f2ff');
    text(ctx, `SHIELD Mk${ship.upgrades.shield} · ENGINE Mk${ship.upgrades.engine} · DRILL Mk${ship.upgrades.drill}`, 26, 122, 10, '#9fc4e8');
    // Top-centre: the active contract and the mission clock.
    const active = state.contracts.find((c) => !c.done);
    text(ctx, `T+ ${formatTime(state.time)}`, width / 2, 32, 13, '#9fc4e8', 'center', 700);
    if (active) {
      text(ctx, `◆ ${active.text}  ${Math.floor(Math.min(active.progress, active.target))} / ${active.target}  (+${active.reward} CR)`, width / 2, 52, 13, '#ffd76a', 'center', 700);
    }
    if (state.flare.warn > 0) {
      text(ctx, `⚠ SOLAR FLARE IN ${Math.ceil(state.flare.warn)}s — TAKE SHELTER`, width / 2, 78, 15, '#ff5a5a', 'center', 700);
    } else if (state.flare.active > 0) {
      text(ctx, '☀ SOLAR FLARE — SHELTERED BEHIND A BODY OR TAKING DAMAGE', width / 2, 78, 15, '#ff5a5a', 'center', 700);
    }
    drawMinimap(state);
    // Bottom-left: the discovery log — what was found, newest last. It sits
    // above the context bar so the two never overlap.
    const logLines = state.log.slice(-5);
    panel(ctx, 14, height - 56 - logLines.length * 20 - 14, 520, logLines.length * 20 + 30, 0.66);
    text(ctx, 'DISCOVERY LOG', 26, height - 56 - logLines.length * 20 + 4, 11, '#7fd4ff', 'left', 700);
    logLines.forEach((entry, i) => {
      text(ctx, entry.text, 26, height - 56 - (logLines.length - 1 - i) * 20, 12, i === logLines.length - 1 ? '#ffffff' : '#b8cce0');
    });
  }

  function drawContext(state) {
    const ship = state.ship;
    let line = '';
    if (ship.docked) {
      line = `${ship.docked.name} — F refuel · R repair · C sell ore · 1–4 buy upgrade · thrust to undock`;
    } else if (ship.landed) {
      const planet = ship.landed;
      if (!planet.surveyed) line = `Surveying ${planet.name}… ${Math.min(100, Math.round((ship.surveyProgress / SURVEY_SECONDS) * 100))}%`;
      else line = `On ${planet.name} — hold E to drill ${ORE_NAMES[planet.ore]} (${ORE_VALUES[planet.ore]} CR each) · thrust to lift off`;
    } else if (ship.fuel <= 0) {
      line = 'Out of fuel — rescue drone inbound…';
    } else {
      line = 'W/S thrust & brake · A/D steer · click a planet for its card · click empty space to set a waypoint · hold T for autopilot · H help';
    }
    const w = ctx.measureText(line).width + 28;
    panel(ctx, (width - w) / 2, height - 40, w, 28, 0.72);
    text(ctx, line, width / 2, height - 21, 13, '#e8f2ff', 'center');
  }

  function drawSelectedPlanet(state) {
    const planet = state.selected;
    if (!planet) return;
    const x = width - 214;
    const y = 152;
    panel(ctx, x, y, 200, 132, 0.82);
    text(ctx, planet.name.toUpperCase(), x + 12, y + 24, 15, '#e8f2ff', 'left', 700);
    text(ctx, `Ore: ${ORE_NAMES[planet.ore]} — ${ORE_VALUES[planet.ore]} CR`, x + 12, y + 46, 12, '#ffd76a');
    text(ctx, `Richness: ${'●'.repeat(planet.richness)}${'○'.repeat(3 - planet.richness)}`, x + 12, y + 66, 12, '#e8f2ff');
    text(ctx, planet.surveyed ? 'Status: SURVEYED ✓' : 'Status: unsurveyed', x + 12, y + 86, 12, planet.surveyed ? '#7dff9a' : '#ff9a3c', 'left', 700);
    text(ctx, planet.anomaly, x + 12, y + 106, 11, '#9fc4e8');
    text(ctx, 'Click the map to set a waypoint there.', x + 12, y + 124, 10, '#7f93a8');
  }

  function drawStationPanel(state, fuelMaxValue) {
    const ship = state.ship;
    if (!ship.docked) return;
    const x = width - 214;
    const y = 152;
    panel(ctx, x, y, 200, 196, 0.85);
    text(ctx, ship.docked.name.toUpperCase(), x + 12, y + 24, 15, '#e8f2ff', 'left', 700);
    text(ctx, `F — Refuel  (${Math.ceil((fuelMaxValue - ship.fuel) * 0.34)} CR)`, x + 12, y + 48, 12, '#e8f2ff');
    text(ctx, `R — Repair  (${Math.ceil((SHIP.hullMax - ship.hull) * 0.5)} CR)`, x + 12, y + 68, 12, '#e8f2ff');
    text(ctx, `C — Sell ore  (${oreValue(state)} CR)`, x + 12, y + 88, 12, '#ffd76a');
    text(ctx, 'UPGRADES', x + 12, y + 112, 11, '#7fd4ff', 'left', 700);
    const kinds = ['engine', 'tank', 'drill', 'shield'];
    kinds.forEach((kind, i) => {
      const level = ship.upgrades[kind];
      const price = level >= 3 ? 'MAX' : `${UPGRADE_PRICES[kind][level]} CR`;
      text(ctx, `${i + 1} — ${UPGRADE_NAMES[kind]} Mk${level} → ${price}`, x + 12, y + 132 + i * 18, 12, level >= 3 ? '#7f93a8' : '#e8f2ff');
    });
  }

  function oreValue(state) {
    return Object.entries(state.ship.ore).reduce((sum, [k, n]) => sum + Math.floor(n) * ORE_VALUES[k], 0);
  }

  function drawSurveyRing(state, camX, camY) {
    const ship = state.ship;
    if (ship.landed === null || ship.landed.surveyed) return;
    const p = worldToScreen(ship.x, ship.y, camX, camY);
    const frac = ship.surveyProgress / SURVEY_SECONDS;
    ctx.strokeStyle = 'rgba(127, 255, 154, 0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#7dff9a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 34, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
  }

  function drawTitle(state, best) {
    const cx = width / 2;
    text(ctx, 'A STARLIGHT EXPEDITION', cx, height * 0.2, 16, '#7fd4ff', 'center', 700);
    text(ctx, 'VELA DRIFT', cx, height * 0.2 + 64, 64, '#ffffff', 'center', 700);
    text(ctx, 'Nine unsurveyed worlds. One small ship. A hold full of ore and a log full of wonders.', cx, height * 0.2 + 96, 16, '#b8cce0', 'center');
    panel(ctx, cx - 330, height * 0.42, 660, 168, 0.72);
    text(ctx, 'HOW TO FLY', cx - 314, height * 0.42 + 26, 13, '#7fd4ff', 'left', 700);
    const lines = [
      'W / ↑ thrust · S / ↓ brake · A D / ← → steer · hold T autopilot to waypoint',
      'Click a planet for its card · click empty space to set a waypoint',
      'Land slow on a planet to survey it, then hold E to drill its ore',
      'Dock at a station: F refuel · R repair · C sell ore · 1–4 buy upgrades',
      'Solar flares burn an exposed hull — shelter behind a planet or dock',
      'Survey all 9 planets to complete the expedition. P pause · H help · M mute',
    ];
    lines.forEach((line, i) => text(ctx, line, cx - 314, height * 0.42 + 52 + i * 20, 13, '#e8f2ff'));
    text(ctx, 'PRESS SPACE OR CLICK TO LAUNCH', cx, height * 0.42 + 196, 17, '#ffd76a', 'center', 700);
    if (best > 0) text(ctx, `Expeditions completed: ${best}`, cx, height * 0.42 + 224, 13, '#7dff9a', 'center', 700);
    text(ctx, 'Contracts on the board:', cx, height * 0.42 + 256, 13, '#9fc4e8', 'center', 700);
    state.contracts.forEach((c, i) => {
      text(ctx, `◆ ${c.text} — ${c.reward} CR`, cx, height * 0.42 + 280 + i * 20, 13, '#ffd76a', 'center');
    });
  }

  function drawHelp(state) {
    panel(ctx, width / 2 - 320, height / 2 - 210, 640, 420, 0.92);
    const cx = width / 2;
    text(ctx, 'FIELD MANUAL', cx, height / 2 - 178, 20, '#e8f2ff', 'center', 700);
    const lines = [
      ['FLY', 'W thrust · S brake · A/D steer · hold T autopilot toward waypoint'],
      ['MAP', 'Click a planet for its card · click empty space to set a waypoint'],
      ['SURVEY', 'Land slow (under 70 speed) — the survey runs itself, 2.5 s'],
      ['MINE', 'On a surveyed planet, hold E to drill ore into the hold (max 50)'],
      ['TRADE', 'Dock at Haven Ring or Wayfarer Depot: F refuel · R repair · C sell'],
      ['UPGRADE', 'At a station, 1 engine · 2 tank · 3 drill · 4 shield (3 levels each)'],
      ['HAZARDS', 'Asteroids dent the hull · solar flares burn an exposed ship'],
      ['RESCUE', 'Out of fuel? A drone tows you to Haven Ring for 40 credits'],
      ['GOAL', 'Survey all 9 planets. Contracts pay credits for surveys and ore'],
      ['KEYS', 'P pause · H this manual · M mute · Space launch / continue'],
    ];
    lines.forEach(([head, body], i) => {
      text(ctx, head, cx - 296, height / 2 - 148 + i * 34, 13, '#7fd4ff', 'left', 700);
      text(ctx, body, cx - 196, height / 2 - 148 + i * 34, 13, '#e8f2ff');
    });
    text(ctx, 'CONTRACTS', cx - 296, height / 2 + 172, 13, '#7fd4ff', 'left', 700);
    state.contracts.forEach((c, i) => {
      text(ctx, `${c.done ? '✓' : '◆'} ${c.text} — ${c.reward} CR`, cx - 196, height / 2 + 172 + i * 18, 12, c.done ? '#7dff9a' : '#ffd76a');
    });
    text(ctx, 'Press H or Esc to close', cx, height / 2 + 196, 12, '#9fc4e8', 'center');
  }

  function drawOver(state, best, formatTime) {
    const cx = width / 2;
    const ship = state.ship;
    panel(ctx, cx - 300, height / 2 - 150, 600, 300, 1);
    if (state.won) {
      text(ctx, 'EXPEDITION COMPLETE', cx, height / 2 - 104, 34, '#7dff9a', 'center', 700);
      text(ctx, 'All nine worlds of the Vela Reach are mapped. The Kestrel comes home.', cx, height / 2 - 74, 14, '#e8f2ff', 'center');
    } else {
      text(ctx, 'THE KESTREL IS LOST', cx, height / 2 - 104, 34, '#ff5a5a', 'center', 700);
      text(ctx, state.lostReason || 'The expedition ends here.', cx, height / 2 - 74, 14, '#e8f2ff', 'center');
    }
    const stats = [
      `Time in the Reach: ${formatTime(state.time)}`,
      `Planets surveyed: ${state.surveyed} / 9`,
      `Ore mined: ${Math.floor(state.minedTotal)} units · sold: ${Math.floor(state.soldTotal)}`,
      `Credits earned: ${Math.round(state.earnedTotal)} · on board: ${Math.round(ship.credits)}`,
      `Contracts completed: ${state.contractsCompleted}`,
    ];
    stats.forEach((line, i) => text(ctx, line, cx, height / 2 - 36 + i * 24, 14, '#b8cce0', 'center'));
    text(ctx, 'PRESS SPACE TO FLY AGAIN', cx, height / 2 + 108, 16, '#ffd76a', 'center', 700);
    if (best > 0) text(ctx, `Expeditions completed: ${best}`, cx, height / 2 + 134, 13, '#7dff9a', 'center');
  }

  function draw(state, screen, best, helpers) {
    const { formatTime, oreCarried, fuelMax } = helpers;
    const ship = state.ship;
    // The title looks out over the Reach from beside a planet, so the first
    // frame already shows a world worth reaching.
    let camX = ship.x;
    let camY = ship.y;
    if (screen === SCREEN_TITLE) {
      const nearest = [...state.planets].sort((a, b) => Math.hypot(a.x - 3200, a.y - 2100) - Math.hypot(b.x - 3200, b.y - 2100))[0];
      camX = nearest.x + 420;
      camY = nearest.y + 180;
    }
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, width, height);
    drawStars(state, camX, camY);
    drawNebulae(state, camX, camY);
    for (const planet of state.planets) drawPlanet(ctx, planet, camX, camY, state.time);
    for (const station of state.stations) drawStation(station, camX, camY);
    drawAsteroids(state, camX, camY);
    if (screen !== SCREEN_TITLE) drawShip(state, camX, camY);
    drawSurveyRing(state, camX, camY);

    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
    } else if (screen === SCREEN_OVER) {
      drawHud(state, screen, formatTime, oreCarried, fuelMax);
      drawOver(state, best, formatTime);
    } else {
      drawHud(state, screen, formatTime, oreCarried, fuelMax);
      drawContext(state);
      drawSelectedPlanet(state);
      drawStationPanel(state, fuelMax());
      if (screen === SCREEN_PAUSED) {
        ctx.fillStyle = 'rgba(5, 7, 15, 0.6)';
        ctx.fillRect(0, 0, width, height);
        text(ctx, 'PAUSED', width / 2, height / 2 - 10, 44, '#ffffff', 'center', 700);
        text(ctx, 'Press P or Space to keep flying · H for the field manual', width / 2, height / 2 + 26, 15, '#b8cce0', 'center');
      }
    }
    if (screen === SCREEN_PLAY && helpers.helpOpen) drawHelp(state);
  }

  return {
    draw,
    screenToWorld,
    get width() { return width; },
    get height() { return height; },
  };
}
