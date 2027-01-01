// Colisões por círculos. Cada função chama o callback para cada par que se sobrepõe.
export const overlap = (x1, y1, r1, x2, y2, r2) => {
  const dx = x1 - x2, dy = y1 - y2, r = r1 + r2;
  return dx * dx + dy * dy < r * r;
};

export const Collision = {
  // tiros do jogador x inimigos (um tiro atinge no máximo um inimigo)
  bulletsVsEnemies(bullets, enemies, cb) {
    for (const b of bullets) {
      if (b.dead || b.owner !== 'player') continue;
      for (const e of enemies) {
        if (e.dead || !e.alive) continue;
        if (e.hitCircle) {
          const seg = e.hitCircle(b.x, b.y, b.radius);
          if (seg >= 0) { cb(b, e, seg); break; }
        } else if (overlap(b.x, b.y, b.radius, e.x, e.y, e.radius)) { cb(b, e, 0); break; }
      }
    }
  },

  // tiros inimigos x um jogador
  bulletsVsPlayer(bullets, player, cb) {
    if (!player.vulnerable) return;
    for (const b of bullets) {
      if (b.dead || b.owner !== 'enemy') continue;
      for (const c of player.hitCircles) {
        if (overlap(b.x, b.y, b.radius, c.x, c.y, c.r)) { cb(b, c); return; }
      }
    }
  },

  // tiros inimigos x lista de jogadores (Co-op simultâneo)
  bulletsVsPlayers(bullets, players, cb) {
    for (const b of bullets) {
      if (b.dead || b.owner !== 'enemy') continue;
      for (const pl of players) {
        if (!pl.vulnerable) continue;
        let hit = false;
        for (const c of pl.hitCircles) {
          if (overlap(b.x, b.y, b.radius, c.x, c.y, c.r)) { cb(b, pl, c); hit = true; break; }
        }
        if (hit) break;
      }
    }
  },

  // inimigos x um jogador (colisão corpo a corpo)
  enemiesVsPlayer(enemies, player, cb) {
    if (!player.vulnerable) return;
    for (const e of enemies) {
      if (e.dead || !e.alive || e.harmless) continue; // harmless: fase de bônus
      for (const c of player.hitCircles) {
        const hit = e.hitCircle ? e.hitCircle(c.x, c.y, c.r) >= 0 : overlap(e.x, e.y, e.radius, c.x, c.y, c.r);
        if (hit) { cb(e, c); return; }
      }
    }
  },

  // inimigos x lista de jogadores (Co-op simultâneo)
  enemiesVsPlayers(enemies, players, cb) {
    for (const e of enemies) {
      if (e.dead || !e.alive || e.harmless) continue;
      for (const pl of players) {
        if (!pl.vulnerable) continue;
        for (const c of pl.hitCircles) {
          const hit = e.hitCircle ? e.hitCircle(c.x, c.y, c.r) >= 0 : overlap(e.x, e.y, e.radius, c.x, c.y, c.r);
          if (hit) { cb(e, pl, c); return; }
        }
      }
    }
  },
};
