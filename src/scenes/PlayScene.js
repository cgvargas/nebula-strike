import { Config } from '../core/Config.js';
import { rand } from '../core/Math.js';
import { Settings } from '../core/Settings.js';
import { Storage } from '../core/Storage.js';
import { PlayerInput, DEVICE_SHORT } from '../core/PlayerInput.js';
import { Background } from '../render/Background.js';
import { Player } from '../entities/Player.js';
import { CapturedShip } from '../entities/CapturedShip.js';
import { Missile } from '../entities/Missile.js';
import { FireworkBomb } from '../entities/FireworkBomb.js';
import { Particles } from '../systems/Particles.js';
import { Formation } from '../systems/Formation.js';
import { WaveManager } from '../systems/WaveManager.js';
import { AttackAI } from '../systems/AttackAI.js';
import { Collision, overlap } from '../systems/Collision.js';
import { TractorBeam } from '../systems/TractorBeam.js';
import { LaserBeam } from '../systems/LaserBeam.js';
import { Score } from '../systems/Score.js';
import { Hud } from '../ui/Hud.js';
import { drawPause, drawNameEntry, drawGameOver, drawRetroGameOver, makePauseButtons, makeGameOverButtons } from '../ui/Screens.js';

// Cena de jogo unificada:
//  mode 0: 1 JOGADOR (Teclado+Mouse ou Controle Xbox)
//  mode 1: 2J ALTERNADOS (um por vez, cada um com sua nave e controle)
//  mode 2: 2J CO-OP (os 2 simultaneamente na tela: J1 azul + J2 vermelha, controle + teclado/mouse ou 2 controles!)
export class PlayScene {
  // Aliases úteis para compatibilidade com depuração/console (`game.scene.player`, `game.scene.score`, ...)
  get ps() { return this.pstate[this.cur]; }
  get player() { return this.ps.player; }
  get score() { return this.ps.score; }
  get lives() { return this.ps.lives; }
  set lives(v) { this.ps.lives = v; }
  get laser() { return this.ps.player.laser; }
  get high() { return Math.max(this.hs, ...this.pstate.map((p) => p.score.value)); }

  activeStates() {
    return this.coop ? this.pstate : [this.pstate[this.cur]];
  }

  activePlayers() {
    return this.activeStates().map((s) => s.player);
  }

  makePlayerState(id) {
    const dev = id === 0 ? Settings.get('p1Input') : Settings.get('p2Input');
    const homeX = this.coop ? (id === 0 ? this.world.width * 0.36 : this.world.width * 0.64) : null;
    const pl = new Player(this.world, id, homeX);
    pl.style = id; // 0 = J1 azul, 1 = J2 vermelha (asas invertidas + tiro duplo)
    return {
      id,
      score: new Score(),
      lives: Settings.get('lives'),
      wave: 1,
      maxWave: 0,
      kills: 0,
      shots: 0,
      landed: 0,
      pairs: 0,
      bombs: 0,
      cmdKills: 0,
      earned: 0,
      respawnT: 0,
      captive: null,
      player: pl,
      ctrl: new PlayerInput(this.game.input, this.game.pads, dev),
      trailT: 0,
    };
  }

  enter(game) {
    this.game = game;
    this.r = game.renderer;
    this.ev = game.events;
    this.world = { width: this.r.width, height: this.r.height };
    this.bg = new Background(this.r.width, this.r.height);
    this.particles = new Particles();
    this.formation = new Formation(this.world);
    this.mode = Settings.get('mode');
    this.coop = this.mode === 2;
    this.numPlayers = this.mode === 0 ? 1 : 2;
    this.waves = new WaveManager(this.world, this.formation, this.ev, this.coop);
    this.attackAI = new AttackAI();
    this.pstate = Array.from({ length: this.numPlayers }, (_, i) => this.makePlayerState(i));
    this.cur = 0;
    this.hs = Storage.getHighScore();
    this.enemies = [];
    this.bullets = [];
    this.missiles = [];
    this.bombs = [];
    this.texts = [];
    this.bossFx = [];
    this.screenFlash = 0;
    this.danger = null; this.dangerStage = 0; this.retroEnding = false;
    this.time = 0;
    this.swapT = -1; this.swapTo = 0;
    this.overT = -1;
    this.state = 'playing';   // playing | entry | gameover
    this.gameOverT = 0;
    this.entryQueue = []; this.entryText = ''; this.entryT = 0; this.newRecord = false;
    this.banner = this.coop
      ? { text: 'MODO CO-OP', sub: `J1: ${DEVICE_SHORT[this.pstate[0].ctrl.device]}  ·  J2: ${DEVICE_SHORT[this.pstate[1].ctrl.device]}`, t: 2.6 }
      : this.numPlayers === 2 ? { text: 'JOGADOR 1', sub: 'PREPARE-SE', t: 2 } : null;
    this.paused = false;
    this.hud = this.hud || new Hud();
    this.hud.reset(0);
    this.pauseButtons = makePauseButtons();
    this.overButtons = makeGameOverButtons();
    game.input.textMode = false;
    game.music?.setPaused(false);
    game.music?.play('normal');

    if (!this._bound) { // eventos registrados uma única vez
      this._bound = true;
      window.addEventListener('blur', () => {
        if (this.game.scene === this && this.state === 'playing') {
          this.paused = true; this.stopAllLasers(); this.game.music?.setPaused(true);
        }
      });
      this.ev.on('waveStart', ({ wave, challenge, boss, guard }) => {
        for (const s of this.activeStates()) { s.cmdKills = 0; s.earned = 0; }
        if (boss) {
          this.banner = guard
            ? { text: 'REFORÇO INIMIGO!', sub: `${boss.name} entrou em combate`, t: 2.6 }
            : { text: boss.name, sub: boss.sub, t: 3.0 };
          this.bg.speedMul = 2.1;
          this.game.music?.play('boss', boss.id);
          this.ev.emit('bossAlert');
          this.game.pads?.rumbleAll(0.45, 0.7, 320);
          for (const s of this.activeStates()) {
            const ls = s.player.laser;
            ls.ammo = 1; ls.wait = 0; ls.locked = false; this.stopLaser(s.player);
            if (s.pairs < Config.missile.maxPairs && (s.lives > 0 || s.player.alive)) {
              s.pairs++;
              this.addText(s.player.x, s.player.y - 64, 'MÍSSEIS +1 PAR', '#ffb347');
            }
          }
        } else if (challenge) {
          this.banner = { text: 'FASE DE BÔNUS', sub: 'Sem tiros inimigos: acerte todos os esquadrões!', t: 2.8 };
          this.bg.speedMul = 1.9;
          this.game.music?.play('normal');
        } else {
          this.banner = { text: `ONDA ${wave}`, t: 2.2 };
          this.bg.speedMul = 1 + Math.min(0.8, wave * 0.07);
          this.game.music?.play('normal');
        }
      });
      this.ev.on('ultimatePrepare', ({ stage }) => {
        const st = Config.ultimate.stages[stage], tot = Config.ultimate.stages.length;
        this.dangerStage = stage;
        this.danger = {
          t: 0,
          dur: Config.ultimate.alertDur,
          sub: stage === 0
            ? 'SERPENTE CÓSMICA SE APROXIMA!'
            : stage === tot - 1
              ? `BATALHA FINAL · NÍVEL ${tot}/${tot} (${st.label})`
              : `SHENLONG OMEGA RETORNOU · NÍVEL ${stage + 1}/${tot} (${st.label})`,
        };
        this.stopAllLasers();
        this.game.music?.stop();
        this.bg.speedMul = 2.6;
        this.r.addShake(0.6);
        this.game.pads?.rumbleAll(0.7, 1.0, 500);
        this.ev.emit('ultimateAlert');
      });
      this.ev.on('ultimateSpawn', ({ boss, stage }) => {
        const st = Config.ultimate.stages[stage], tot = Config.ultimate.stages.length;
        this.banner = { text: boss.name, sub: stage === tot - 1 ? 'BATALHA FINAL!' : `NÍVEL ${stage + 1}/${tot} · ${st.label}`, t: 2.4 };
        this.bg.speedMul = 2.2 + stage * 0.22;
        this.game.music?.play('boss', 3);
        this.game.music?.setIntensity(stage >= 1 ? 2 : 1);
        for (const s of this.activeStates()) {
          const ls = s.player.laser;
          ls.ammo = 1; ls.wait = 0; ls.locked = false; this.stopLaser(s.player);
          if (s.pairs < Config.missile.maxPairs && (s.lives > 0 || s.player.alive)) {
            s.pairs++;
            this.addText(s.player.x, s.player.y - 64, 'MÍSSEIS +1 PAR', '#ffb34d');
          }
        }
      });
      this.ev.on('bossEnd', ({ boss }) => {
        this.stopAllLasers();
        this.banner = { text: 'BOSS DERROTADO!', sub: `${boss.name} destruído  +${boss.pointsVal.toLocaleString('pt-BR')}`, t: 3.2 };
        this.bg.speedMul = 1;
        this.game.music?.play('normal');
      });
      this.ev.on('challengeEnd', (res) => {
        // em Co-op divide o bônus igualmente para os jogadores ativos
        const targets = this.activeStates();
        const share = Math.round(res.bonus / targets.length);
        for (const s of targets) s.score.add(share);
        const pct = res.total ? res.hits / res.total : 0;
        let prize = '';
        if (pct > Config.bomb.minAccuracy) {
          for (const s of targets) s.bombs = Math.min(Config.bomb.max, s.bombs + 1);
          prize = '  ·  ★ +1 FOGOS ESTELARES!';
        }
        this.banner = {
          text: res.perfect ? 'PERFEITO!' : 'FIM DA FASE DE BÔNUS',
          sub: `Acertos ${res.hits}/${res.total} (${Math.round(pct * 100)}%)   Bônus +${res.bonus}${prize}`, t: 3.6,
        };
        if (res.perfect || prize) this.ev.emit('perfect');
        this.bg.speedMul = 1;
      });
      this.ev.on('waveCleared', () => { this.banner = { text: 'ONDA COMPLETA', t: 1.8 }; });
    }

    this.r.onResize = (w, h) => {
      this.world.width = w; this.world.height = h;
      this.bg.resize(w, h);
      this.pstate.forEach((s, i) => {
        s.player.y = h - 130;
        if (this.coop) s.player.homeX = i === 0 ? w * 0.36 : w * 0.64;
        s.player.x = Math.min(s.player.x, w - s.player.halfWidth);
      });
    };
  }

  exit() {
    this.r.onResize = null;
    this.game.input.textMode = false;
    this.game.music?.setPaused(false);
    this.game.music?.stop();
    this.stopAllLasers();
    this.ev.emit('beamOff');
  }

  update(dt) {
    const { input, pads, audio } = this.game;
    const click = input.wasPressed('fire');
    const m = this.r.toWorld(input.mouse.x, input.mouse.y);
    const typing = this.state === 'entry';

    if (!typing) {
      if ((input.wasPressed('pause') || pads?.anyPressed('pause')) && this.state === 'playing') {
        this.paused = !this.paused;
        if (this.paused) this.stopAllLasers();
        this.game.music?.setPaused(this.paused);
      }
      if (input.wasPressed('mute') || pads?.anyPressed('mute')) audio?.toggleMute();
    }
    if (click && this.hud.hitMute(m)) audio?.toggleMute();
    if (this.paused) {
      if ((click && this.pauseButtons[0].contains(m)) || pads?.anyPressed('confirm')) {
        this.paused = false; this.game.music?.setPaused(false);
      } else if ((click && this.pauseButtons[1].contains(m)) || pads?.anyPressed('back')) {
        this.game.change('menu');
      }
      return;
    }

    this.time += dt;
    this.bg.update(dt);
    this.particles.update(dt);
    this.r.updateShake(dt);
    this.screenFlash = Math.max(0, this.screenFlash - dt * 1.45);
    this.texts = this.texts.filter((t) => (t.life -= dt) > 0);

    for (const fx of this.bossFx) {
      fx.t -= dt;
      if (fx.t <= 0 && !fx.done) {
        fx.done = true;
        this.particles.explosion(fx.x, fx.y, fx.size, fx.color);
        this.particles.shockwave(fx.x, fx.y, 170, fx.color);
        this.r.addShake(0.32);
      }
    }
    this.bossFx = this.bossFx.filter((fx) => !fx.done);
    if (this.banner && (this.banner.t -= dt) <= 0) this.banner = null;

    if (this.state === 'entry') { this.updateEntry(dt, input); return; }
    if (this.state === 'gameover') {
      this.gameOverT += dt;
      if (this.gameOverT > 0.8) {
        if (input.wasPressed('restart') || pads?.anyPressed('confirm') || (click && this.overButtons[0].contains(m))) this.enter(this.game);
        else if ((click && this.overButtons[1].contains(m)) || pads?.anyPressed('back')) this.game.change('menu');
      }
      return;
    }

    const active = this.activeStates();
    const players = active.map((s) => s.player);
    this.formation.update(dt);

    for (const s of active) {
      s.maxWave = Math.max(s.maxWave, this.waves.wave);
      const actions = s.ctrl.pollActions();
      const fired = s.player.update(dt, s.ctrl, this.bullets);
      if (fired) { this.ev.emit('playerFire'); s.shots += fired; }
      if (s.player.alive) {
        this.emitThrusters(dt, s);
        if (actions.missile) this.launchMissiles(s);
        if (actions.bomb) this.launchBomb(s);
      } else if (!this.coop && this.swapT >= 0) {
        if ((this.swapT -= dt) < 0) { this.swapT = -1; this.switchPlayer(); break; }
      } else if (s.lives > 0 && (s.respawnT -= dt) <= 0) {
        s.player.respawn();
      }
      if (s.player.justDocked) this.onDocked(s.player);
    }

    if (this.danger) {
      this.danger.t += dt;
      if (Math.random() < 0.25) this.r.addShake(0.18);
      if (this.danger.t >= this.danger.dur) {
        const stage = this.dangerStage;
        this.danger = null;
        this.waves.spawnUltimate(this.enemies, stage);
      }
    }

    this.waves.update(dt, this.enemies);
    const ctx = { world: this.world, player: players[0], players, bullets: this.bullets, ev: this.ev };
    for (const e of this.enemies) {
      e.update(dt, ctx);
      if (e.isUltimate && e.retreatDone) e.dead = true;
    }
    const rules = { canCapture: this.canAnyCapture() };
    this.attackAI.update(dt, this.enemies, players, this.world, this.waves.params, rules);
    this.updateCapture(dt);
    for (const s of active) this.updateLaser(dt, s);
    for (const b of this.bullets) b.update(dt, this.world);
    this.updateMissiles(dt);
    this.updateBombs(dt);

    Collision.bulletsVsEnemies(this.bullets, this.enemies, (b, e, segIdx) => this.onEnemyHit(b, e, segIdx));
    this.bulletsVsCaptive();
    Collision.bulletsVsPlayers(this.bullets, players, (b, pl, c) => { b.dead = true; this.hitPlayer(this.pstate[pl.id], c); });
    Collision.enemiesVsPlayers(this.enemies, players, (e, pl, c) => { this.killEnemy(e, false, pl.id); this.hitPlayer(this.pstate[pl.id], c); });

    this.bullets = this.bullets.filter((b) => !b.dead);
    this.missiles = this.missiles.filter((mi) => !mi.dead);
    this.bombs = this.bombs.filter((bm) => !bm.dead);
    for (const e of this.enemies) if (e.dead && e.escaped) this.waves.stage?.onEscape();
    this.enemies = this.enemies.filter((e) => !e.dead);

    if (this.overT >= 0 && (this.overT -= dt) < 0) this.beginEntries();
  }

  ownerState(pid) {
    if (pid >= 0 && this.pstate[pid]) return this.pstate[pid];
    return this.pstate[this.cur];
  }

  // ---------- Combate ----------

  onEnemyHit(b, e, segIdx = 0) {
    b.dead = true;
    this.ownerState(b.pid).landed++;
    this.damageEnemy(e, b.damage, b.x, b.y, segIdx, b.pid);
  }

  damageEnemy(e, dmg, x, y, segIdx = 0, pid = -1) {
    const res = e.hit(dmg, segIdx);
    this.particles.hit(x, y, e.color);
    if (res === 'dead') this.killEnemy(e, true, pid);
    else if (res === 'retreat') this.onUltimateRetreat(e, pid);
    else if (res === 'phase') {
      this.particles.explosion(e.x, e.y, 1.9, e.color2);
      this.particles.shockwave(e.x, e.y, 260, e.color2);
      this.particles.shockwave(e.x, e.y, 160, '#ffffff');
      this.r.addShake(0.65);
      this.game.pads?.rumbleAll(0.6, 0.9, 360);
      this.banner = { text: 'SOBRECARGA!', sub: `${e.name} · FASE 2`, t: 1.9 };
      this.game.music?.setIntensity(2);
      this.ev.emit('bossPhase');
    } else if (res === 'shieldBreak') {
      this.particles.shockwave(e.x, e.y, 115, '#ff3d6e');
      this.particles.shockwave(e.x, e.y, 75, '#ffffff');
      this.r.addShake(0.22);
      this.ev.emit('shieldHit');
    } else if (res === 'shield') {
      this.particles.shockwave(e.x, e.y, 58, '#6cf');
      this.ev.emit('shieldHit');
    } else this.ev.emit('enemyHit');
  }

  onUltimateRetreat(e, pid = -1) {
    this.stopAllLasers();
    for (const b of this.bullets) if (b.owner === 'enemy') b.dead = true;
    const nextDef = Config.boss.defs[e.stage % Config.boss.defs.length];
    if (this.coop) {
      const share = Math.round(Config.ultimate.pointsPerStage / 2);
      for (const s of this.pstate) s.score.add(share);
    } else {
      this.ownerState(pid).score.add(Config.ultimate.pointsPerStage);
    }
    this.addText(e.x, e.y - 40, `+${Config.ultimate.pointsPerStage.toLocaleString('pt-BR')}`, e.color);
    this.banner = { text: 'SERPENTE RECUANDO!', sub: `${nextDef.name} SE APROXIMA!`, t: 2.3 };
    this.particles.shockwave(e.x, e.y, 260, e.color);
    this.particles.shockwave(e.x, e.y, 160, '#ffffff');
    for (let i = 0; i < e.segments.length; i += 2) {
      const s = e.segments[i];
      this.bossFx.push({ t: 0.06 * i, x: s.x, y: s.y, size: 1.1, color: i % 4 ? e.color : e.color2 });
    }
    this.r.addShake(0.8);
    this.game.pads?.rumbleAll(0.7, 1.0, 480);
    this.ev.emit('ultimateRetreat');
  }

  killEnemy(e, award = true, pid = -1) {
    e.dead = true;
    const os = this.ownerState(pid);
    if (award) {
      const pts = e.runner ? this.waves.stage?.onKill() ?? 0 : e.points();
      if (this.coop && e.isBoss && !e.isUltimate) {
        const share = Math.round(pts / 2);
        for (const s of this.pstate) s.score.add(share);
      } else {
        os.score.add(pts);
      }
      this.addText(e.x, e.y - 20, String(pts), e.color);
      if (e.kind === 'commander' && !e.runner) this.onCommanderKill(e, os);
    }
    os.kills++;
    this.particles.explosion(e.x, e.y, e.explosionSize, e.color);
    this.r.addShake(e.shake);

    if (e.isUltimate) {
      this.stopAllLasers();
      for (const b of this.bullets) if (b.owner === 'enemy') b.dead = true;
      this.particles.shockwave(e.x, e.y, 440, '#ffffff');
      this.particles.shockwave(e.x, e.y, 320, e.color);
      e.segments.forEach((s, i) => {
        this.bossFx.push({ t: 0.1 * (i + 1), x: s.x, y: s.y, size: i === 0 ? 2.4 : 1.35, color: i % 2 ? e.color2 : e.color });
      });
      this.waves.state = 'ultimate_finale';
      this.waves.boss = null;
      this.waves.ultActive = false;
      this.banner = { text: 'SHENLONG OMEGA DESTRUÍDO!', sub: `BÔNUS FINAL +${Config.ultimate.finalBonus.toLocaleString('pt-BR')}`, t: 3.0 };
      this.retroEnding = true;
      this.overT = 3.2;
      this.game.pads?.rumbleAll(0.9, 1.0, 700);
      this.ev.emit('bossDefeated');
    } else if (e.isBoss) {
      this.stopAllLasers();
      for (const b of this.bullets) if (b.owner === 'enemy') b.dead = true;
      this.particles.shockwave(e.x, e.y, 380, '#ffffff');
      this.particles.shockwave(e.x, e.y, 260, e.color);
      for (let i = 0; i < 7; i++) {
        this.bossFx.push({
          t: 0.14 * (i + 1),
          x: e.x + rand(-e.radius * 0.9, e.radius * 0.9),
          y: e.y + rand(-e.radius * 0.7, e.radius * 0.7),
          size: rand(1.1, 1.8),
          color: i % 2 ? e.color2 : '#ffd34d',
        });
      }
      this.game.pads?.rumbleAll(0.7, 1.0, 500);
      this.ev.emit('bossDefeated');
    } else {
      this.ev.emit('enemyKilled', { size: e.explosionSize });
    }

    if (e.beamOn) { e.beamOn = false; this.ev.emit('beamOff'); }
    if (e.captive) this.resolveCaptive(e);
  }

  // ---------- Laser contínuo (somente em Boss, por jogador) ----------

  stopLaser(pl) {
    const ls = pl.laser;
    if (ls.active) {
      ls.active = false;
      if (!this.activePlayers().some((p) => p.laser.active)) this.ev.emit('laserOff');
    }
    ls.beams = [];
  }

  stopAllLasers() {
    for (const s of this.pstate) this.stopLaser(s.player);
  }

  updateLaser(dt, ps) {
    const L = Config.laser, p = ps.player, ls = p.laser, boss = this.waves.boss;
    const canUse = boss && !boss.dead && p.alive && this.state === 'playing';
    const want = ps.ctrl.holdingLaser;
    if (!want) ls.locked = false;
    if (!canUse) { this.stopLaser(p); return; }

    if (want && ls.ammo > 0 && !ls.locked) {
      if (!ls.active) { ls.active = true; this.ev.emit('laserOn'); }
      ls.ammo = Math.max(0, ls.ammo - L.drain * dt);
      ls.wait = L.rechargeDelay;

      ls.beams = [];
      const y0 = p.y - 42;
      let hitCount = 0, hitSeg = 0;
      ls.cd -= dt;
      const tick = ls.cd <= 0;
      if (tick) ls.cd = L.tickRate;

      for (const o of p.offsets) {
        const bx = p.x + o;
        const h = LaserBeam.hitY(bx, y0, boss);
        ls.beams.push({ x: bx, y0, endY: h.hit ? h.y : 0, hit: h.hit });
        if (h.hit) {
          hitCount++;
          hitSeg = h.segIdx ?? 0;
          if (Math.random() < 0.75) {
            const side = Math.random() < 0.5 ? -1 : 1;
            this.particles.spawn({
              type: 'spark', x: bx + rand(-6, 6), y: h.y,
              vx: side * rand(140, 420), vy: rand(60, 260),
              life: rand(0.16, 0.34), drag: 2.2, size: rand(1.6, 3.0),
              color: Math.random() < 0.45 ? '#ffffff' : '#8ff3ff',
            });
          }
          if (tick) {
            this.particles.spawn({ type: 'glow', x: bx, y: h.y, size: 42, life: 0.14, color: '#8ff3ff', alpha: 0.85 });
            if (Math.random() < 0.4) this.particles.shockwave(bx, h.y, 68, '#8ff3ff');
          }
        }
      }
      if (hitCount > 0 && tick) {
        this.damageEnemySilent(boss, L.dps * L.tickRate * hitCount, hitSeg, ps.id);
        this.r.addShake(0.035);
        ps.ctrl.rumble(0.12, 0.08, 90);
      }
      if (ls.ammo <= 0) { ls.locked = true; this.stopLaser(p); }
    } else {
      this.stopLaser(p);
      if (ls.wait > 0) ls.wait -= dt;
      else ls.ammo = Math.min(1, ls.ammo + L.recharge * dt);
    }
  }

  damageEnemySilent(e, dmg, segIdx = 0, pid = -1) {
    if (e.dead) return;
    const res = e.hit(dmg, segIdx);
    if (res === 'dead') this.killEnemy(e, true, pid);
    else if (res === 'retreat') this.onUltimateRetreat(e, pid);
    else if (res === 'phase') {
      this.particles.explosion(e.x, e.y, 1.9, e.color2);
      this.particles.shockwave(e.x, e.y, 260, e.color2);
      this.particles.shockwave(e.x, e.y, 160, '#ffffff');
      this.r.addShake(0.65);
      this.banner = { text: 'SOBRECARGA!', sub: `${e.name} · FASE 2`, t: 1.9 };
      this.game.music?.setIntensity(2);
      this.ev.emit('bossPhase');
    }
  }

  // ---------- Explosivo de Fogos Estelares (prêmio >79% na Fase de Bônus) ----------

  launchBomb(ps = this.ps) {
    const p = ps.player;
    if (!p.alive || ps.bombs <= 0 || this.bombs.length > 0) return;
    ps.bombs--;
    this.bombs.push(new FireworkBomb(p.x, p.y - 36, this.world, ps.id));
    ps.ctrl.rumble(0.2, 0.35, 160);
    this.ev.emit('fireworkLaunch');
  }

  updateBombs(dt) {
    for (const b of this.bombs) {
      b.update(dt);
      // rastro cintilante de fogos enquanto sobe lentamente
      for (let i = 0; i < 2; i++) {
        this.particles.spawn({
          type: 'spark',
          x: b.x + rand(-5, 5), y: b.y + rand(-5, 5),
          vx: rand(-55, 55), vy: rand(40, 130),
          life: rand(0.28, 0.55), drag: 2.0, gravity: 90, size: rand(1.6, 3.0),
          color: Math.random() < 0.5 ? '#ffd34d' : '#ff2bd6',
        });
      }
      if (b.exploded) this.detonateBomb(b);
    }
  }

  detonateBomb(b) {
    const cx = b.x, cy = b.y;
    // ilumina e balança todo o ambiente
    this.screenFlash = 1.0;
    this.r.addShake(1.0);
    this.game.pads?.rumbleAll(0.95, 1.0, 650);
    this.ev.emit('fireworkBoom');

    // ondas de choque concêntricas + chuva multicolorida de fogos de artifício
    const colors = ['#ffffff', '#ffd34d', '#ff2bd6', '#33e6ff', '#7dff9a'];
    [520, 400, 290, 180].forEach((rad, i) => this.particles.shockwave(cx, cy, rad, colors[i]));
    this.particles.spawn({ type: 'glow', x: cx, y: cy, size: 220, grow: 260, life: 0.65, color: '#ffffff', alpha: 1 });
    this.particles.spawn({ type: 'glow', x: cx, y: cy, size: 180, grow: 300, life: 0.85, color: '#ffd34d', alpha: 0.9 });
    for (let i = 0; i < 85; i++) {
      const a = rand(0, 6.2832), sp = rand(180, 920);
      this.particles.spawn({
        type: 'spark', x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(0.6, 1.35), drag: 1.7, gravity: 150, size: rand(2.0, 4.2),
        color: colors[i % colors.length],
      });
    }

    // limpa tiros inimigos + atinge todos os inimigos (50% da barra de vida dos Bosses!)
    for (const bl of this.bullets) if (bl.owner === 'enemy') bl.dead = true;
    const targets = [...this.enemies];
    for (const e of targets) {
      if (e.dead || !e.alive) continue;
      if (e.isBoss) {
        const raw = Math.ceil(e.maxHp * Config.bomb.bossHpPct);
        const dmg = e.state === 'entering' ? raw * 4 : raw; // garante 50% reais mesmo entrando
        this.damageEnemy(e, dmg, e.x, e.y, 0, b.pid);
        this.addText(e.x, e.y - 40, `-${raw} HP (50%)`, '#ffd34d');
      } else {
        this.killEnemy(e, true, b.pid);
      }
    }
  }

  // ---------- Mísseis teleguiados ----------

  onCommanderKill(e, ps) {
    const M = Config.missile;
    ps.cmdKills++;
    if (ps.cmdKills % M.killsPerPair === 0 && ps.earned < M.pairsPerWave) {
      ps.earned++;
      ps.pairs = Math.min(M.maxPairs, ps.pairs + 1);
      this.addText(e.x, e.y - 52, 'MÍSSEIS +1 PAR', '#ffb347');
      this.ev.emit('missileReady');
    }
  }

  launchMissiles(ps = this.ps) {
    const p = ps.player;
    if (!p.alive || ps.pairs <= 0) return;
    ps.pairs--;
    const taken = new Set(), reach = 14 + (p.dual ? Config.capture.dualOffset : 0);
    for (const side of [-1, 1]) {
      const m = new Missile(p.x + side * reach, p.y - 24, side, ps.id);
      m.pickTarget(this.enemies, taken);
      this.missiles.push(m);
      this.particles.spawn({ type: 'glow', x: m.x, y: m.y, size: 34, life: 0.18, color: '#ffb347', alpha: 0.9 });
    }
    this.r.addShake(0.08);
    ps.ctrl.rumble(0.25, 0.4, 120);
    this.ev.emit('missileLaunch');
  }

  updateMissiles(dt) {
    for (const m of this.missiles) {
      m.update(dt, this.enemies, this.world);
      if (m.dead) continue;
      this.particles.spawn({ type: 'glow', x: m.x - Math.cos(m.angle) * 14, y: m.y - Math.sin(m.angle) * 14,
        vx: rand(-20, 20), vy: rand(-20, 20), life: rand(0.18, 0.3), size: rand(7, 11), color: '#ffb347', alpha: 0.6 });
      if (Math.random() < 0.35) {
        this.particles.spawn({ type: 'smoke', x: m.x - Math.cos(m.angle) * 20, y: m.y - Math.sin(m.angle) * 20,
          vx: rand(-25, 25), vy: rand(-25, 25), life: rand(0.4, 0.7), size: rand(8, 12), grow: 22, color: '#6b7a99', alpha: 0.6 });
      }
      for (const e of this.enemies) {
        if (e.dead || !e.alive) continue;
        const seg = e.hitCircle ? e.hitCircle(m.x, m.y, m.radius) : (overlap(m.x, m.y, m.radius, e.x, e.y, e.radius) ? 0 : -1);
        if (seg >= 0) { this.detonate(m, e, seg); break; }
      }
    }
  }

  detonate(m, target, segIdx = 0) {
    const M = Config.missile, pid = m.pid ?? -1;
    m.dead = true;
    this.particles.explosion(m.x, m.y, 0.8, '#ffb347');
    this.particles.shockwave(m.x, m.y, M.splashRadius * 1.3, '#ffb347');
    this.r.addShake(0.15);
    this.ev.emit('missileHit');
    // Míssil teleguiado destrói Commanders (naves do topo) na hora, atravessando o escudo!
    const dmg = target.kind === 'commander' && !target.runner ? target.hp + 1 : M.damage;
    this.damageEnemy(target, dmg, m.x, m.y, segIdx, pid);
    for (const o of this.enemies) {
      if (o === target || o.dead || !o.alive) continue;
      if (overlap(m.x, m.y, M.splashRadius, o.x, o.y, o.radius)) this.damageEnemy(o, M.splash, o.x, o.y, 0, pid);
    }
  }

  // ---------- Captura / resgate ----------

  resolveCaptive(cmd) {
    const cap = cmd.captive;
    const owner = this.pstate[cap.ownerId] || this.ps;
    if (['attacking', 'capturing', 'beaming'].includes(cmd.state)) {
      cap.release();
      owner.score.add(Config.capture.rescueScore);
      this.addText(cap.x, cap.y - 30, `RESGATE +${Config.capture.rescueScore}`, '#ffd34d');
      this.particles.shockwave(cap.x, cap.y, 120, '#33e6ff');
      this.particles.hit(cap.x, cap.y, '#33e6ff');
      this.ev.emit('rescued');
    } else {
      this.loseCaptive(cap);
    }
  }

  loseCaptive(cap) {
    if (!cap) return;
    const owner = this.pstate[cap.ownerId];
    cap.lose();
    if (owner && owner.captive === cap) owner.captive = null;
    this.particles.explosion(cap.x, cap.y, 1.2, '#ff3d6e');
    this.r.addShake(0.25);
    this.ev.emit('enemyKilled', { size: 1 });
  }

  bulletsVsCaptive() {
    for (const s of this.activeStates()) {
      const cap = s.captive;
      if (!cap || cap.state !== 'held') continue;
      for (const b of this.bullets) {
        if (b.dead || b.owner !== 'player') continue;
        if (overlap(b.x, b.y, b.radius, cap.x, cap.y, cap.radius)) { b.dead = true; this.loseCaptive(cap); break; }
      }
    }
  }

  // ---------- Dano e vidas ----------

  hitPlayer(ps, c) {
    const p = ps.player;
    if (p.dual) {
      const lost = p.loseShip(c.idx);
      this.particles.explosion(lost.x, lost.y, 1.4, ps.id === 1 ? '#ff334b' : '#33e6ff');
      this.particles.shockwave(lost.x, lost.y, 160, '#ffffff');
      this.r.addShake(0.6);
      ps.ctrl.rumble(0.6, 0.8, 220);
      this.ev.emit('playerHit');
      return;
    }
    this.destroyPlayer(ps);
  }

  destroyPlayer(ps = this.ps) {
    const p = ps.player;
    this.stopLaser(p);
    p.destroy();
    this.particles.explosion(p.x, p.y, 2, ps.id === 1 ? '#ff334b' : '#33e6ff');
    this.particles.shockwave(p.x, p.y, 260, '#ffffff');
    this.r.addShake(1);
    ps.ctrl.rumble(0.85, 1.0, 360);
    this.ev.emit('playerHit');
    ps.lives--;
    this.afterDeath(ps);
  }

  otherAlive() {
    if (this.numPlayers < 2) return -1;
    const o = 1 - this.cur;
    return this.pstate[o].lives > 0 ? o : -1;
  }

  afterDeath(ps) {
    if (this.coop) {
      if (ps.lives > 0) ps.respawnT = Config.player.respawn;
      else if (this.pstate.every((s) => s.lives <= 0 && !s.player.alive)) this.overT = 1.6;
      return;
    }
    const other = this.otherAlive();
    if (other >= 0) { this.swapT = Config.player.respawn + 0.8; this.swapTo = other; }
    else if (ps.lives > 0) ps.respawnT = Config.player.respawn;
    else this.overT = 1.6;
  }

  switchPlayer() {
    this.stopAllLasers();
    for (const e of this.enemies) if (e.beamOn) { e.beamOn = false; this.ev.emit('beamOff'); }
    this.ps.wave = Math.max(1, this.waves.state === 'active' ? this.waves.wave : this.waves.wave + 1);
    this.enemies = []; this.bullets = []; this.missiles = []; this.bombs = [];
    this.pstate.forEach((s) => { s.captive = null; });
    this.cur = this.swapTo;
    this.danger = null;
    this.waves.wave = this.ps.wave - 1;
    this.waves.state = 'intermission'; this.waves.timer = 2.6; this.waves.stage = null; this.waves.boss = null;
    this.waves.ultActive = false; this.waves.ultStage = 0;
    this.attackAI.reset();
    this.player.respawn();
    this.hud.reset(this.score.value);
    this.bg.speedMul = 1;
    this.game.music?.play('normal');
    this.banner = { text: `JOGADOR ${this.cur + 1}`, sub: `PREPARE-SE  (${DEVICE_SHORT[this.ps.ctrl.device]})`, t: 2.4 };
  }

  // ---------- Fim de jogo e nomes ----------

  beginEntries() {
    this.stopAllLasers();
    this.game.music?.stop();
    this.entryQueue = this.pstate.filter((p) => Storage.qualifies(p.score.value)).map((p) => p.id);
    this.gameOverT = 0;
    if (this.entryQueue.length) {
      this.state = 'entry'; this.entryText = ''; this.entryT = 0;
      this.game.input.textMode = true; this.game.input.consumeChars();
    } else this.state = 'gameover';
  }

  updateEntry(dt, input) {
    this.entryT += dt;
    for (const c of input.consumeChars()) {
      if (c === '\b') this.entryText = this.entryText.slice(0, -1);
      else if (this.entryText.length < 4) this.entryText += c;
    }
    if (input.rawPressed('Enter') && this.entryText.length === 4) {
      const ps = this.pstate[this.entryQueue.shift()];
      const rank = Storage.addScore({ name: this.entryText, score: ps.score.value, wave: ps.maxWave });
      if (rank === 0) this.newRecord = true;
      this.entryText = ''; this.entryT = 0;
      if (!this.entryQueue.length) { input.textMode = false; this.state = 'gameover'; this.gameOverT = 0; }
    }
  }

  stats() {
    const ps = this.pstate, acc = (p) => (p.shots ? Math.min(100, Math.round(p.landed / p.shots * 100)) : 0);
    const fmt = (n) => n.toLocaleString('pt-BR');
    const wave = Math.max(...ps.map((p) => p.maxWave));
    const high = Math.max(Storage.getHighScore(), ...ps.map((p) => p.score.value));
    if (this.numPlayers === 1) {
      const p = ps[0];
      return { newRecord: this.newRecord, rows: [['PONTOS', fmt(p.score.value)], ['RECORDE', fmt(high)],
        ['ONDA ALCANÇADA', String(wave)], ['INIMIGOS ABATIDOS', String(p.kills)], ['PRECISÃO', `${acc(p)}%`]] };
    }
    const [a, b] = [ps[0].score.value, ps[1].score.value];
    return { newRecord: this.newRecord, rows: [['JOGADOR 1', fmt(a)], ['JOGADOR 2', fmt(b)],
      ['VENCEDOR', a === b ? 'EMPATE' : `JOGADOR ${a > b ? 1 : 2}`], ['ONDA ALCANÇADA', String(wave)], ['RECORDE', fmt(high)]] };
  }

  // ---------- Captura (raio trator) ----------

  canPlayerBeCaptured(ps) {
    const p = ps.player;
    return p.vulnerable && !p.dual && !p.dock && ps.lives >= 2 && !ps.captive;
  }

  canAnyCapture() {
    return this.waves.wave >= Config.capture.minWave
      && !this.enemies.some((e) => e.state === 'capturing' || e.state === 'beaming')
      && this.activeStates().some((s) => this.canPlayerBeCaptured(s));
  }

  updateCapture(dt) {
    const active = this.activeStates();
    const players = active.map((s) => s.player);
    for (const e of this.enemies) {
      if (!(e.beamAmount > 0.05)) continue;
      this.beamParticles(e);
      if (e.captive) continue;
      for (const s of active) {
        if (!this.canPlayerBeCaptured(s)) continue;
        if (s.player.hitCircles.some((c) => TractorBeam.contains(e, c.x, c.y))) {
          this.startCapture(e, s); break;
        }
      }
    }
    for (const s of active) {
      const cap = s.captive;
      if (!cap) continue;
      cap.update(dt, { player: s.player, players, world: this.world, ev: this.ev });
      if (cap.state === 'pulled' && Math.random() < 0.3) {
        this.particles.spawn({ type: 'glow', x: cap.x + rand(-10, 10), y: cap.y + rand(-10, 10), vx: rand(-20, 20), vy: rand(-60, 20),
          life: rand(0.3, 0.5), size: rand(10, 16), color: '#ff3d6e', alpha: 0.6 });
      }
      if (cap.dead && cap.state !== 'held') s.captive = null;
    }
  }

  beamParticles(e) {
    if (Math.random() > 0.35) return;
    const s = Math.random() * e.beamLen * e.beamAmount, w = TractorBeam.halfWidth(s);
    this.particles.spawn({ type: 'glow', x: e.x + rand(-w, w) * 0.9, y: e.y + 26 + s, vx: 0, vy: -rand(120, 260),
      life: rand(0.3, 0.6), size: rand(6, 11), color: Math.random() < 0.5 ? '#8ff3ff' : '#c49bff', alpha: 0.7 });
  }

  startCapture(cmd, ps) {
    const p = ps.player;
    this.stopLaser(p);
    const cap = new CapturedShip(p.x, p.y, cmd, p.style, ps.id);
    cmd.captive = cap; ps.captive = cap;
    p.destroy();
    ps.lives--;
    ps.respawnT = Config.player.respawn + 1.8;
    this.particles.shockwave(p.x, p.y, 130, '#ff3d6e');
    this.r.addShake(0.25);
    ps.ctrl.rumble(0.5, 0.5, 300);
    this.ev.emit('captured');
  }

  onDocked(p) {
    p.justDocked = false;
    this.particles.shockwave(p.x, p.y, 240, p.style === 1 ? '#ff334b' : '#33e6ff');
    this.particles.shockwave(p.x, p.y, 150, '#ffffff');
    for (const o of p.ships) this.particles.hit(p.x + o, p.y - 20, '#9ff6ff', 1);
    this.r.addShake(0.2);
    this.banner = { text: 'NAVE DUPLA!', t: 1.8 };
  }

  addText(x, y, text, color) { this.texts.push({ x, y, life: 1.1, max: 1.1, text, color }); }

  emitThrusters(dt, ps) {
    ps.trailT -= dt;
    if (ps.trailT > 0) return;
    ps.trailT = 0.014;
    const p = ps.player;
    const tCol = p.style === 1 ? '#ffd34d' : '#4dd2ff';
    for (const o of p.offsets) for (const sx of [-11, 11]) {
      const life = rand(0.25, 0.42);
      this.particles.spawn({ type: 'glow', x: p.x + o + sx + rand(-2, 2), y: p.y + 30, vx: rand(-14, 14) - p.vx * 0.08,
        vy: rand(140, 260), life, size: rand(7, 12), color: tCol, alpha: 0.55 });
    }
  }

  // ---------- Desenho ----------

  render(ctx, alpha) {
    const r = this.r;
    r.clear();
    this.bg.render(ctx);
    for (const e of this.enemies) if (e.beamAmount > 0.01) TractorBeam.render(ctx, e, this.time);
    for (const e of this.enemies) e.render(ctx, alpha);
    for (const s of this.activeStates()) s.captive?.render(ctx);
    for (const b of this.bullets) b.render(ctx, alpha);
    for (const m of this.missiles) m.render(ctx, alpha);
    for (const bm of this.bombs) bm.render(ctx, alpha);
    for (const s of this.activeStates()) {
      for (const bm of s.player.laser.beams) LaserBeam.render(ctx, bm.x, bm.y0, bm.endY, bm.hit, this.time);
    }
    for (const s of this.activeStates()) s.player.render(ctx, alpha);
    this.particles.render(ctx);
    r.bloom();
    if (this.screenFlash > 0.01) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.88, this.screenFlash * 0.85);
      ctx.fillStyle = '#fff3d1';
      ctx.fillRect(0, 0, r.canvas.width, r.canvas.height);
      ctx.restore();
      r.begin();
    }
    this.renderUi(ctx);
  }

  renderUi(ctx) {
    const r = this.r, input = this.game.input;
    const mouse = r.toWorld(input.mouse.x, input.mouse.y);
    const two = this.numPlayers === 2;
    const boss = this.waves.boss;

    if (this.coop) {
      this.hud.update(1 / 60, [this.pstate[0].score.value, this.pstate[1].score.value]);
      const coopBars = this.pstate.map((s) => ({
        id: s.id,
        style: s.player.style,
        lives: s.lives,
        alive: s.player.alive,
        dual: s.player.dual,
        deviceShort: DEVICE_SHORT[s.ctrl.device] || 'KB+M',
        missiles: { pairs: s.pairs, progress: s.cmdKills % Config.missile.killsPerPair, t: this.time },
        bombs: s.bombs,
        laser: boss ? { ammo: s.player.laser.ammo, active: s.player.laser.active } : null,
      }));
      this.hud.render(ctx, {
        W: r.width, H: r.height, coop: true, coopBars,
        texts: this.texts, banner: this.banner, danger: this.danger,
        high: this.high, wave: this.waves.wave, stage: this.waves.stage, boss,
        fps: this.game.fps, muted: !!this.game.audio?.muted, mouse,
      });
    } else {
      const ps = this.ps;
      this.hud.update(1 / 60, ps.score.value);
      this.hud.render(ctx, {
        W: r.width, H: r.height, coop: false,
        texts: this.texts, banner: this.banner,
        scoreLabel: two ? `JOGADOR ${this.cur + 1}` : 'PONTOS',
        other: two ? { label: `J${2 - this.cur}`, value: this.pstate[1 - this.cur].score.value } : null,
        high: this.high, wave: this.waves.wave, stage: this.waves.stage, boss,
        danger: this.danger,
        laser: boss ? { ammo: ps.player.laser.ammo, active: ps.player.laser.active } : null,
        dual: ps.player.dual, lives: ps.lives, playerAlive: ps.player.alive, playerStyle: ps.player.style,
        deviceShort: DEVICE_SHORT[ps.ctrl.device] || 'KB+M',
        missiles: { pairs: ps.pairs, progress: ps.cmdKills % Config.missile.killsPerPair, t: this.time },
        bombs: ps.bombs,
        autoFire: ps.ctrl.autoFire, fps: this.game.fps, muted: !!this.game.audio?.muted, mouse,
      });
    }

    if (this.paused) drawPause(ctx, r, this.pauseButtons, mouse);
    else if (this.state === 'entry') {
      const id = this.entryQueue[0];
      drawNameEntry(ctx, r, { label: two ? `JOGADOR ${id + 1}` : '', score: this.pstate[id].score.value, text: this.entryText, t: this.entryT });
    } else if (this.state === 'gameover') {
      if (this.retroEnding) drawRetroGameOver(ctx, r, this.stats(), this.overButtons, mouse, this.gameOverT);
      else drawGameOver(ctx, r, this.stats(), this.overButtons, mouse, this.gameOverT);
    }
  }
}
