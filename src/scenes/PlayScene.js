import { Config } from '../core/Config.js';
import { rand } from '../core/Math.js';
import { Settings } from '../core/Settings.js';
import { Storage } from '../core/Storage.js';
import { Background } from '../render/Background.js';
import { Player } from '../entities/Player.js';
import { CapturedShip } from '../entities/CapturedShip.js';
import { Missile } from '../entities/Missile.js';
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

// Cena de jogo: ondas, formação, ataques, captura/resgate, nave dupla, mísseis teleguiados,
// 1 ou 2 jogadores (alternando a cada vida perdida) e registro de nome (4 caracteres) no placar.
export class PlayScene {
  // ---- estado do jogador ativo (cada jogador tem pontos, vidas, onda e mísseis próprios) ----
  get ps() { return this.pstate[this.cur]; }
  get score() { return this.ps.score; }
  get lives() { return this.ps.lives; }
  set lives(v) { this.ps.lives = v; }
  get kills() { return this.ps.kills; }
  set kills(v) { this.ps.kills = v; }
  get shots() { return this.ps.shots; }
  set shots(v) { this.ps.shots = v; }
  get landed() { return this.ps.landed; }
  set landed(v) { this.ps.landed = v; }
  get high() { return Math.max(this.hs, ...this.pstate.map((p) => p.score.value)); }

  makePlayerState(id) {
    return { id, score: new Score(), lives: Settings.get('lives'), wave: 1, maxWave: 0,
      kills: 0, shots: 0, landed: 0, pairs: 0, cmdKills: 0, earned: 0 };
  }

  enter(game) {
    this.game = game;
    this.r = game.renderer;
    this.ev = game.events;
    this.world = { width: this.r.width, height: this.r.height };
    this.bg = new Background(this.r.width, this.r.height);
    this.player = new Player(this.world);
    this.player.style = 0;
    this.particles = new Particles();
    this.formation = new Formation(this.world);
    this.waves = new WaveManager(this.world, this.formation, this.ev);
    this.attackAI = new AttackAI();
    this.numPlayers = Settings.get('players');
    this.pstate = Array.from({ length: this.numPlayers }, (_, i) => this.makePlayerState(i));
    this.cur = 0;
    this.hs = Storage.getHighScore();
    this.enemies = [];
    this.bullets = [];
    this.missiles = [];
    this.texts = [];
    this.bossFx = [];
    this.captive = null;
    this.danger = null; this.dangerStage = 0; this.retroEnding = false;
    this.laser = { ammo: 1, active: false, cd: 0, wait: 0, locked: false, beams: [] };
    this.time = 0;
    this.trailT = 0;
    this.respawnT = 0;
    this.swapT = -1; this.swapTo = 0;
    this.overT = -1;          // >=0: contagem para encerrar a partida
    this.state = 'playing';   // playing | entry | gameover
    this.gameOverT = 0;
    this.entryQueue = []; this.entryText = ''; this.entryT = 0; this.newRecord = false;
    this.banner = this.numPlayers === 2 ? { text: 'JOGADOR 1', sub: 'PREPARE-SE', t: 2 } : null;
    this.paused = false;
    this.hud = this.hud || new Hud();
    this.hud.reset(0);
    this.pauseButtons = makePauseButtons();
    this.overButtons = makeGameOverButtons();
    game.input.autoFire = Settings.get('autoFire');
    game.input.textMode = false;
    game.music?.setPaused(false);
    game.music?.play('normal');

    if (!this._bound) { // eventos registrados uma única vez
      this._bound = true;
      window.addEventListener('blur', () => { // pausa automática ao perder o foco
        if (this.game.scene === this && this.state === 'playing') {
          this.paused = true; this.stopLaser(); this.game.music?.setPaused(true);
        }
      });
      this.ev.on('waveStart', ({ wave, challenge, boss, guard }) => {
        this.ps.cmdKills = 0; this.ps.earned = 0;   // mísseis: progresso é por onda
        if (boss) {
          this.banner = guard
            ? { text: 'REFORÇO INIMIGO!', sub: `${boss.name} entrou em combate`, t: 2.6 }
            : { text: boss.name, sub: boss.sub, t: 3.0 };
          this.bg.speedMul = 2.1;
          this.game.music?.play('boss', boss.id);
          this.ev.emit('bossAlert');
          this.laser.ammo = 1; this.laser.wait = 0; this.laser.locked = false; this.stopLaser();
          if (this.ps.pairs < Config.missile.maxPairs) {
            this.ps.pairs++;
            this.addText(this.player.x, this.player.y - 64, 'MÍSSEIS +1 PAR', '#ffb347');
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
        this.stopLaser();
        this.game.music?.stop();
        this.bg.speedMul = 2.6;
        this.r.addShake(0.6);
        this.ev.emit('ultimateAlert');
      });
      this.ev.on('ultimateSpawn', ({ boss, stage }) => {
        const st = Config.ultimate.stages[stage], tot = Config.ultimate.stages.length;
        this.banner = { text: boss.name, sub: stage === tot - 1 ? 'BATALHA FINAL!' : `NÍVEL ${stage + 1}/${tot} · ${st.label}`, t: 2.4 };
        this.bg.speedMul = 2.2 + stage * 0.22;
        this.game.music?.play('boss', 3);
        this.game.music?.setIntensity(stage >= 1 ? 2 : 1);
        this.laser.ammo = 1; this.laser.wait = 0; this.laser.locked = false; this.stopLaser();
        if (this.ps.pairs < Config.missile.maxPairs) {
          this.ps.pairs++;
          this.addText(this.player.x, this.player.y - 64, 'MÍSSEIS +1 PAR', '#ffb34d');
        }
      });
      this.ev.on('bossEnd', ({ boss }) => {
        this.stopLaser();
        this.banner = { text: 'BOSS DERROTADO!', sub: `${boss.name} destruído  +${boss.pointsVal.toLocaleString('pt-BR')}`, t: 3.2 };
        this.bg.speedMul = 1;
        this.game.music?.play('normal');
      });
      this.ev.on('challengeEnd', (res) => {
        this.score.add(res.bonus);
        this.banner = {
          text: res.perfect ? 'PERFEITO!' : 'FIM DA FASE DE BÔNUS',
          sub: `Acertos ${res.hits}/${res.total}   Melhor combo ${res.best}   Bônus +${res.bonus}`, t: 3.4,
        };
        if (res.perfect) this.ev.emit('perfect');
        this.bg.speedMul = 1;
      });
      this.ev.on('waveCleared', () => { this.banner = { text: 'ONDA COMPLETA', t: 1.8 }; });
    }

    this.r.onResize = (w, h) => {
      this.world.width = w; this.world.height = h;
      this.bg.resize(w, h);
      this.player.y = h - 130;
      this.player.x = Math.min(this.player.x, w - this.player.halfWidth);
    };
  }

  exit() {
    this.r.onResize = null;
    this.game.input.textMode = false;
    this.game.music?.setPaused(false);
    this.game.music?.stop();
    this.stopLaser();
    this.ev.emit('beamOff');
  }

  update(dt) {
    const { input, audio } = this.game;
    const click = input.wasPressed('fire');
    const m = this.r.toWorld(input.mouse.x, input.mouse.y);
    const typing = this.state === 'entry';

    if (!typing) {
      if (input.wasPressed('pause') && this.state === 'playing') {
        this.paused = !this.paused;
        if (this.paused) this.stopLaser();
        this.game.music?.setPaused(this.paused);
      }
      if (input.wasPressed('mute')) audio?.toggleMute();
    }
    if (click && this.hud.hitMute(m)) audio?.toggleMute();
    if (this.paused) {
      if (click && this.pauseButtons[0].contains(m)) { this.paused = false; this.game.music?.setPaused(false); }
      else if (click && this.pauseButtons[1].contains(m)) this.game.change('menu');
      return;
    }

    this.time += dt;
    this.bg.update(dt);
    this.particles.update(dt);
    this.r.updateShake(dt);
    this.texts = this.texts.filter((t) => (t.life -= dt) > 0);
    // explosões secundárias cinematográficas da morte do boss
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
        if (input.wasPressed('restart') || (click && this.overButtons[0].contains(m))) this.enter(this.game);
        else if (click && this.overButtons[1].contains(m)) this.game.change('menu');
      }
      return;
    }

    const p = this.player;
    this.ps.maxWave = Math.max(this.ps.maxWave, this.waves.wave);
    this.formation.update(dt);
    const fired = p.update(dt, input, this.bullets);
    if (fired) { this.ev.emit('playerFire'); this.shots += fired; }
    if (p.alive) {
      this.emitThrusters(dt);
      if (input.wasPressed('missile')) this.launchMissiles();
    } else if (this.swapT >= 0) {
      if ((this.swapT -= dt) < 0) { this.swapT = -1; this.switchPlayer(); }
    } else if (this.lives > 0 && (this.respawnT -= dt) <= 0) p.respawn();
    if (p.justDocked) this.onDocked();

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
    const ctx = { world: this.world, player: p, bullets: this.bullets, ev: this.ev };
    for (const e of this.enemies) {
      e.update(dt, ctx);
      if (e.isUltimate && e.retreatDone) e.dead = true;
    }
    const rules = { canCapture: this.canCapture() };
    this.attackAI.update(dt, this.enemies, p, this.world, this.waves.params, rules);
    this.updateCapture(dt);
    this.updateLaser(dt, input);
    for (const b of this.bullets) b.update(dt, this.world);
    this.updateMissiles(dt);

    Collision.bulletsVsEnemies(this.bullets, this.enemies, (b, e, segIdx) => this.onEnemyHit(b, e, segIdx));
    this.bulletsVsCaptive();
    Collision.bulletsVsPlayer(this.bullets, p, (b, c) => { b.dead = true; this.hitPlayer(c); });
    Collision.enemiesVsPlayer(this.enemies, p, (e, c) => { this.killEnemy(e, false); this.hitPlayer(c); });

    this.bullets = this.bullets.filter((b) => !b.dead);
    this.missiles = this.missiles.filter((mi) => !mi.dead);
    for (const e of this.enemies) if (e.dead && e.escaped) this.waves.stage?.onEscape();
    this.enemies = this.enemies.filter((e) => !e.dead);

    if (this.overT >= 0 && (this.overT -= dt) < 0) this.beginEntries();
  }

  // ---------- Combate ----------

  onEnemyHit(b, e, segIdx = 0) {
    b.dead = true;
    this.landed++;
    this.damageEnemy(e, b.damage, b.x, b.y, segIdx);
  }

  damageEnemy(e, dmg, x, y, segIdx = 0) {
    const res = e.hit(dmg, segIdx);
    this.particles.hit(x, y, e.color);
    if (res === 'dead') this.killEnemy(e);
    else if (res === 'retreat') this.onUltimateRetreat(e);
    else if (res === 'phase') {
      this.particles.explosion(e.x, e.y, 1.9, e.color2);
      this.particles.shockwave(e.x, e.y, 260, e.color2);
      this.particles.shockwave(e.x, e.y, 160, '#ffffff');
      this.r.addShake(0.65);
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

  // Barra 1, 2 ou 3 da serpente zerou: explosões pelo corpo, ela recua e entra o Boss 1, 2 ou 3!
  onUltimateRetreat(e) {
    this.stopLaser();
    for (const b of this.bullets) if (b.owner === 'enemy') b.dead = true;
    const nextDef = Config.boss.defs[e.stage % Config.boss.defs.length];
    this.score.add(Config.ultimate.pointsPerStage);
    this.addText(e.x, e.y - 40, `+${Config.ultimate.pointsPerStage.toLocaleString('pt-BR')}`, e.color);
    this.banner = { text: 'SERPENTE RECUANDO!', sub: `${nextDef.name} SE APROXIMA!`, t: 2.3 };
    this.particles.shockwave(e.x, e.y, 260, e.color);
    this.particles.shockwave(e.x, e.y, 160, '#ffffff');
    for (let i = 0; i < e.segments.length; i += 2) {
      const s = e.segments[i];
      this.bossFx.push({ t: 0.06 * i, x: s.x, y: s.y, size: 1.1, color: i % 4 ? e.color : e.color2 });
    }
    this.r.addShake(0.8);
    this.ev.emit('ultimateRetreat');
  }

  killEnemy(e, award = true) {
    e.dead = true;
    if (award) {
      const pts = e.runner ? this.waves.stage?.onKill() ?? 0 : e.points();
      this.score.add(pts);
      this.addText(e.x, e.y - 20, String(pts), e.color);
      if (e.kind === 'commander' && !e.runner) this.onCommanderKill(e);
    }
    this.kills++;
    this.particles.explosion(e.x, e.y, e.explosionSize, e.color);
    this.r.addShake(e.shake);
    if (e.isUltimate) {
      // Última barra derrotada! Super cascata de explosões da cabeça até a cauda -> Game Over anos 80!
      this.stopLaser();
      for (const b of this.bullets) if (b.owner === 'enemy') b.dead = true;
      this.particles.shockwave(e.x, e.y, 440, '#ffffff');
      this.particles.shockwave(e.x, e.y, 320, e.color);
      e.segments.forEach((s, i) => {
        this.bossFx.push({
          t: 0.1 * (i + 1),
          x: s.x,
          y: s.y,
          size: i === 0 ? 2.4 : 1.35,
          color: i % 2 ? e.color2 : e.color,
        });
      });
      this.waves.state = 'ultimate_finale';
      this.waves.boss = null;
      this.waves.ultActive = false;
      this.banner = { text: 'SHENLONG OMEGA DESTRUÍDO!', sub: `BÔNUS FINAL +${Config.ultimate.finalBonus.toLocaleString('pt-BR')}`, t: 3.0 };
      this.retroEnding = true;
      this.overT = 3.2;
      this.ev.emit('bossDefeated');
    } else if (e.isBoss) {
      this.stopLaser();
      for (const b of this.bullets) if (b.owner === 'enemy') b.dead = true; // limpa os tiros do boss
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
      this.ev.emit('bossDefeated');
    } else {
      this.ev.emit('enemyKilled', { size: e.explosionSize });
    }

    if (e.beamOn) { e.beamOn = false; this.ev.emit('beamOff'); }
    if (e.captive) this.resolveCaptive(e);
  }

  // ---------- Laser contínuo (somente em Boss, ESPAÇO) ----------

  stopLaser() {
    if (this.laser.active) { this.laser.active = false; this.ev.emit('laserOff'); }
    this.laser.beams = [];
  }

  updateLaser(dt, input) {
    const L = Config.laser, ls = this.laser, p = this.player, boss = this.waves.boss;
    const canUse = boss && !boss.dead && p.alive && this.state === 'playing';
    const want = input.isDown('laser');
    if (!want) ls.locked = false; // só volta a disparar após soltar e pressionar de novo ao zerar

    if (!canUse) { this.stopLaser(); return; }

    if (want && ls.ammo > 0 && !ls.locked) {
      if (!ls.active) { ls.active = true; this.ev.emit('laserOn'); }
      ls.ammo = Math.max(0, ls.ammo - L.drain * dt);
      ls.wait = L.rechargeDelay;

      ls.beams = [];
      const y0 = p.y - 42;
      let hitCount = 0;
      ls.cd -= dt;
      const tick = ls.cd <= 0;
      if (tick) ls.cd = L.tickRate;

      let hitSeg = 0;
      for (const o of p.offsets) {
        const bx = p.x + o;
        const h = LaserBeam.hitY(bx, y0, boss);
        ls.beams.push({ x: bx, y0, endY: h.hit ? h.y : 0, hit: h.hit });
        if (h.hit) {
          hitCount++;
          hitSeg = h.segIdx ?? 0;
          // faíscas contínuas saindo do ponto de impacto no casco do boss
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
        this.damageEnemySilent(boss, L.dps * L.tickRate * hitCount, hitSeg);
        this.r.addShake(0.035);
      }
      if (ls.ammo <= 0) { ls.locked = true; this.stopLaser(); }
    } else {
      this.stopLaser();
      if (ls.wait > 0) ls.wait -= dt;
      else ls.ammo = Math.min(1, ls.ammo + L.recharge * dt);
    }
  }

  // Dano contínuo do laser sem poluir a tela com centenas de sons de hit por segundo.
  damageEnemySilent(e, dmg, segIdx = 0) {
    if (e.dead) return;
    const res = e.hit(dmg, segIdx);
    if (res === 'dead') this.killEnemy(e);
    else if (res === 'retreat') this.onUltimateRetreat(e);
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

  // ---------- Mísseis teleguiados ----------

  // A cada `killsPerPair` Commanders (naves do topo) abatidos na onda: +1 par (máx. `pairsPerWave` por onda).
  onCommanderKill(e) {
    const M = Config.missile, ps = this.ps;
    ps.cmdKills++;
    if (ps.cmdKills % M.killsPerPair === 0 && ps.earned < M.pairsPerWave) {
      ps.earned++;
      ps.pairs = Math.min(M.maxPairs, ps.pairs + 1);
      this.addText(e.x, e.y - 52, 'MÍSSEIS +1 PAR', '#ffb347');
      this.ev.emit('missileReady');
    }
  }

  launchMissiles() {
    const p = this.player, ps = this.ps;
    if (!p.alive || ps.pairs <= 0) return;
    ps.pairs--;
    const taken = new Set(), reach = 14 + (p.dual ? Config.capture.dualOffset : 0);
    for (const side of [-1, 1]) {
      const m = new Missile(p.x + side * reach, p.y - 24, side);
      m.pickTarget(this.enemies, taken);
      this.missiles.push(m);
      this.particles.spawn({ type: 'glow', x: m.x, y: m.y, size: 34, life: 0.18, color: '#ffb347', alpha: 0.9 });
    }
    this.r.addShake(0.08);
    this.ev.emit('missileLaunch');
  }

  updateMissiles(dt) {
    for (const m of this.missiles) {
      m.update(dt, this.enemies, this.world);
      if (m.dead) continue;
      // rastro de fogo e fumaça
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
    const M = Config.missile;
    m.dead = true;
    this.particles.explosion(m.x, m.y, 0.8, '#ffb347');
    this.particles.shockwave(m.x, m.y, M.splashRadius * 1.3, '#ffb347');
    this.r.addShake(0.15);
    this.ev.emit('missileHit');
    // Míssil teleguiado destrói Commanders (naves do topo) na hora, atravessando o escudo!
    const dmg = target.kind === 'commander' && !target.runner ? target.hp + 1 : M.damage;
    this.damageEnemy(target, dmg, m.x, m.y, segIdx);
    for (const o of this.enemies) { // dano em área nos vizinhos
      if (o === target || o.dead || !o.alive) continue;
      if (overlap(m.x, m.y, M.splashRadius, o.x, o.y, o.radius)) this.damageEnemy(o, M.splash, o.x, o.y);
    }
  }

  // ---------- Captura / resgate ----------

  // Commander destruído carregando a nave capturada:
  // em ataque (mergulhando / capturando) -> libertada; caso contrário (em formação / voltando) -> perdida.
  resolveCaptive(cmd) {
    const cap = cmd.captive;
    if (['attacking', 'capturing', 'beaming'].includes(cmd.state)) {
      cap.release();
      this.score.add(Config.capture.rescueScore);
      this.addText(cap.x, cap.y - 30, `RESGATE +${Config.capture.rescueScore}`, '#ffd34d');
      this.particles.shockwave(cap.x, cap.y, 120, '#33e6ff');
      this.particles.hit(cap.x, cap.y, '#33e6ff');
      this.ev.emit('rescued');
    } else {
      this.loseCaptive();
    }
  }

  loseCaptive() {
    const cap = this.captive;
    if (!cap) return;
    cap.lose();
    this.captive = null;
    this.particles.explosion(cap.x, cap.y, 1.2, '#ff3d6e');
    this.r.addShake(0.25);
    this.ev.emit('enemyKilled', { size: 1 });
  }

  // Tiros do jogador acertando a nave prisioneira a destroem.
  bulletsVsCaptive() {
    const cap = this.captive;
    if (!cap || cap.state !== 'held') return;
    for (const b of this.bullets) {
      if (b.dead || b.owner !== 'player') continue;
      if (overlap(b.x, b.y, b.radius, cap.x, cap.y, cap.radius)) { b.dead = true; this.loseCaptive(); return; }
    }
  }

  // Nave dupla perde só o casco atingido; nave simples perde uma vida.
  hitPlayer(c) {
    const p = this.player;
    if (p.dual) {
      const lost = p.loseShip(c.idx);
      this.particles.explosion(lost.x, lost.y, 1.4, '#33e6ff');
      this.particles.shockwave(lost.x, lost.y, 160, '#ffffff');
      this.r.addShake(0.6);
      this.ev.emit('playerHit');
      return;
    }
    this.destroyPlayer();
  }

  destroyPlayer() {
    const p = this.player;
    p.destroy();
    this.particles.explosion(p.x, p.y, 2, '#33e6ff');
    this.particles.shockwave(p.x, p.y, 260, '#ffffff');
    this.r.addShake(1);
    this.ev.emit('playerHit');
    this.lives--;
    this.afterDeath();
  }

  // ---------- 2 jogadores (um por vez) ----------

  otherAlive() {
    if (this.numPlayers < 2) return -1;
    const o = 1 - this.cur;
    return this.pstate[o].lives > 0 ? o : -1;
  }

  // Depois de perder uma vida: passa a vez ao outro jogador (se ele ainda tem vidas), continua ou encerra.
  afterDeath() {
    const other = this.otherAlive();
    if (other >= 0) { this.swapT = Config.player.respawn + 0.8; this.swapTo = other; }
    else if (this.lives > 0) this.respawnT = Config.player.respawn;
    else this.overT = 1.6;
  }

  switchPlayer() {
    for (const e of this.enemies) if (e.beamOn) { e.beamOn = false; this.ev.emit('beamOff'); }
    this.ps.wave = Math.max(1, this.waves.state === 'active' ? this.waves.wave : this.waves.wave + 1);
    this.enemies = []; this.bullets = []; this.missiles = []; this.captive = null;
    this.cur = this.swapTo;
    this.danger = null;
    this.waves.wave = this.ps.wave - 1;      // o jogador retoma (recomeça) a onda em que estava
    this.waves.state = 'intermission'; this.waves.timer = 2.6; this.waves.stage = null; this.waves.boss = null;
    this.waves.ultActive = false; this.waves.ultStage = 0;
    this.attackAI.reset();
    this.player.style = this.cur;
    this.player.respawn();
    this.hud.reset(this.score.value);
    this.bg.speedMul = 1;
    this.game.music?.play('normal');
    this.banner = { text: `JOGADOR ${this.cur + 1}`, sub: 'PREPARE-SE', t: 2.4 };
  }

  // ---------- Fim de jogo e nomes ----------

  beginEntries() {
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

  canBeCaptured() {
    const p = this.player;
    return p.vulnerable && !p.dual && !p.dock && this.lives >= 2;
  }

  canCapture() {
    return this.canBeCaptured() && !this.captive && this.waves.wave >= Config.capture.minWave
      && !this.enemies.some((e) => e.state === 'capturing' || e.state === 'beaming');
  }

  updateCapture(dt) {
    const p = this.player;
    for (const e of this.enemies) {
      if (!(e.beamAmount > 0.05)) continue;
      this.beamParticles(e);
      if (this.captive || !this.canBeCaptured()) continue;
      for (const c of p.hitCircles) {
        if (TractorBeam.contains(e, c.x, c.y)) { this.startCapture(e); break; }
      }
    }
    const cap = this.captive;
    if (cap) {
      cap.update(dt, { player: p, world: this.world, ev: this.ev });
      if (cap.state === 'pulled' && Math.random() < 0.3) {
        this.particles.spawn({ type: 'glow', x: cap.x + rand(-10, 10), y: cap.y + rand(-10, 10), vx: rand(-20, 20), vy: rand(-60, 20),
          life: rand(0.3, 0.5), size: rand(10, 16), color: '#ff3d6e', alpha: 0.6 });
      }
      if (cap.dead && cap.state !== 'held') this.captive = null;
    }
  }

  beamParticles(e) {
    if (Math.random() > 0.35) return;
    const s = Math.random() * e.beamLen * e.beamAmount, w = TractorBeam.halfWidth(s);
    this.particles.spawn({ type: 'glow', x: e.x + rand(-w, w) * 0.9, y: e.y + 26 + s, vx: 0, vy: -rand(120, 260),
      life: rand(0.3, 0.6), size: rand(6, 11), color: Math.random() < 0.5 ? '#8ff3ff' : '#c49bff', alpha: 0.7 });
  }

  startCapture(cmd) {
    const p = this.player;
    const cap = new CapturedShip(p.x, p.y, cmd, p.style);
    cmd.captive = cap; this.captive = cap;
    p.destroy();
    this.lives--;                                   // a nave capturada conta como vida perdida
    this.respawnT = Config.player.respawn + 1.8;
    this.particles.shockwave(p.x, p.y, 130, '#ff3d6e');
    this.r.addShake(0.25);
    this.ev.emit('captured');
  }

  onDocked() {
    const p = this.player;
    p.justDocked = false;
    this.particles.shockwave(p.x, p.y, 240, '#33e6ff');
    this.particles.shockwave(p.x, p.y, 150, '#ffffff');
    for (const o of p.ships) this.particles.hit(p.x + o, p.y - 20, '#9ff6ff', 1);
    this.r.addShake(0.2);
    this.banner = { text: 'NAVE DUPLA!', t: 1.8 };
  }

  addText(x, y, text, color) { this.texts.push({ x, y, life: 1.1, max: 1.1, text, color }); }

  emitThrusters(dt) {
    this.trailT -= dt;
    if (this.trailT > 0) return;
    this.trailT = 0.014;
    const p = this.player;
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
    this.captive?.render(ctx);
    for (const b of this.bullets) b.render(ctx, alpha);
    for (const m of this.missiles) m.render(ctx, alpha);
    for (const bm of this.laser.beams) LaserBeam.render(ctx, bm.x, bm.y0, bm.endY, bm.hit, this.time);
    this.player.render(ctx, alpha);
    this.particles.render(ctx);
    r.bloom();
    this.renderUi(ctx);
  }

  renderUi(ctx) {
    const r = this.r, input = this.game.input;
    const mouse = r.toWorld(input.mouse.x, input.mouse.y);
    const two = this.numPlayers === 2;
    this.hud.update(1 / 60, this.score.value);
    this.hud.render(ctx, {
      W: r.width, H: r.height, texts: this.texts, banner: this.banner,
      scoreLabel: two ? `JOGADOR ${this.cur + 1}` : 'PONTOS',
      other: two ? { label: `J${2 - this.cur}`, value: this.pstate[1 - this.cur].score.value } : null,
      high: this.high, wave: this.waves.wave, stage: this.waves.stage, boss: this.waves.boss,
      danger: this.danger,
      laser: this.waves.boss ? { ammo: this.laser.ammo, active: this.laser.active } : null,
      dual: this.player.dual, lives: this.lives, playerAlive: this.player.alive, playerStyle: this.player.style,
      missiles: { pairs: this.ps.pairs, progress: this.ps.cmdKills % Config.missile.killsPerPair, t: this.time },
      autoFire: input.autoFire, fps: this.game.fps, muted: !!this.game.audio?.muted, mouse,
    });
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
