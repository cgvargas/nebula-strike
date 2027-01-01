// Todas as constantes de balanceamento e controles ficam aqui.
// Para ajustar o jogo ou remapear teclas, edite apenas este arquivo.
export const Config = {
  title: 'NEBULA STRIKE',

  loop: {
    step: 1 / 120,        // passo fixo da simulação (s)
    maxFrame: 0.25,       // limite de dt por frame (evita "espiral da morte")
  },

  // Mundo lógico: altura fixa, largura segue a proporção da janela (preenche a tela).
  world: {
    height: 1200,
    minAspect: 0.6,       // limites de largura para não deformar o gameplay
    maxAspect: 2.2,
  },

  // Ações -> lista de entradas. Teclas usam event.code; mouse usa "Mouse0/1/2".
  controls: {
    left:  ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
    up:    ['KeyW', 'ArrowUp'],      // navegação em menus
    down:  ['KeyS', 'ArrowDown'],
    fire:  ['Mouse0'],
    missile: ['Mouse2', 'KeyE'],    // botão direito (ou E): lança um par de mísseis
    bomb: ['KeyQ'],                 // Q (ou LB no Xbox): lança o explosivo de fogos (prêmio >79% na Bônus)
    laser: ['Space'],               // barra de espaço (somente em Boss): feixe contínuo
    autoFire: ['KeyF'],   // alterna tiro automático
    pause: ['KeyP', 'Escape'],
    mute:  ['KeyM'],
    restart: ['KeyR', 'Enter'],
    start: ['Space', 'Enter'],
  },

  player: {
    maxSpeed: 700,
    accel: 3200,
    friction: 2600,
    fireRate: 0.16,
    bulletSpeed: 1050,    // velocidade do tiro do jogador (unidades/s)
    lives: 3,
    respawn: 1.6,         // atraso para reaparecer (s)
    invuln: 2.2,          // invulnerabilidade após reaparecer (s)
  },

  enemy: {
    bulletSpeed: 380,
    bulletMax: 640,
    entryDur: 2.6,
    groupGap: 2.4,        // intervalo entre esquadrões na entrada
    stagger: 0.13,        // intervalo entre naves do mesmo esquadrão
    commanderShieldHp: 8, // tiros normais para quebrar o escudo das 4 naves do topo
    commanderHullHp: 2,   // tiros normais após quebrar o escudo
  },

  // Dificuldade por onda (ajuste aqui para balancear)
  waves: {
    attackInterval: [1.4, 2.6],
    intervalScale: 0.93,      // multiplicador por onda
    minIntervalScale: 0.35,
    baseAttackers: 2,
    maxAttackers: 7,
    clearDelay: 2.2,
  },

  // pontos [em formação, mergulhando]
  points: { drone: [50, 100], interceptor: [80, 160], commander: [150, 400] },

  // Fase de bônus: ondas 4, 9, 14 (logo após cada bloco de 3 ondas normais, antes do Boss)
  challenge: { firstWave: 4, interval: 5, points: 100, perfectBonus: 10000, clearDelay: 3.8 },

  // Prêmio da Fase de Bônus (>79% de destruição): explosivo que sobe como fogos ao centro da tela e tira 50% do Boss.
  bomb: { minAccuracy: 0.79, max: 3, bossHpPct: 0.5, riseSpeed: 310 },

  // Bosses: ondas 5 (Boss 1), 10 (Boss 2), 15 (Boss 3).
  boss: {
    firstWave: 5,
    interval: 5,
    clearDelay: 3.6,
    hpScalePerCycle: 0.35,   // +35% de HP a cada ciclo completo dos 3 bosses
    defs: [
      { id: 0, name: 'TITAN MK-IV',      sub: 'ENCOURAÇADO DE ASSALTO',  hp: 85,  points: 5000,  radius: 76, color: '#33e6ff', color2: '#ff5a2a' },
      { id: 1, name: 'VALKYRIE PRISM',   sub: 'NAVE-MÃE ORBITAL',        hp: 115, points: 7500,  radius: 80, color: '#c45aff', color2: '#ffd34d' },
      { id: 2, name: 'ECLIPSE OVERLORD', sub: 'FORTALEZA ESTELAR',       hp: 150, points: 10000, radius: 92, color: '#ff3d6e', color2: '#8ff3ff' },
    ],
  },

  // Boss Ultimate (Serpente / Dragão Chinês): surge logo após o Boss 3 (onda 16).
  // 4 barras de vida com cores diferentes:
  //   Barra 1 (Esmeralda) -> Boss 1 -> Barra 2 (Solar) -> Boss 2 -> Barra 3 (Carmesim) -> Boss 3 -> Barra 4 (Cósmica · Batalha Final) -> Game Over anos 80.
  ultimate: {
    wave: 16,
    name: 'SHENLONG OMEGA',
    sub: 'SERPENTE CÓSMICA SUPREMA',
    segments: 18,
    segDist: 34,
    alertDur: 3.1,          // duração do pisca-pisca "PERIGO" + alarme de terror (s)
    pointsPerStage: 12000,
    finalBonus: 40000,
    bodyDamageMul: 0.55,    // acertar o corpo dá menos dano que a cabeça
    stages: [
      { hp: 90,  color: '#2dff9a', accent: '#ffd34d', belly: '#b8ffd6', scale: ['#d9ffec', '#198754', '#082919'], speed: 1.0,  label: 'ESMERALDA' },
      { hp: 115, color: '#ffb32a', accent: '#ff4d1a', belly: '#fff0b3', scale: ['#fff3cf', '#c96f12', '#3d1c05'], speed: 1.15, label: 'SOLAR' },
      { hp: 140, color: '#ff2455', accent: '#c44dff', belly: '#ffd1dc', scale: ['#ffe0e8', '#9c1438', '#290512'], speed: 1.3,  label: 'CARMESIM' },
      { hp: 170, color: '#8ff3ff', accent: '#ff2bd6', belly: '#ffffff', scale: ['#f2fdff', '#3a6eb8', '#140c33'], speed: 1.48, label: 'CÓSMICA · FINAL' },
    ],
  },

  // Laser contínuo (ESPAÇO): disponível apenas durante lutas de Boss.
  laser: {
    duration: 2.8,        // tempo máximo de feixe contínuo com carga cheia (s)
    drain: 1 / 2.8,       // consumo por segundo (1.0 = carga cheia)
    recharge: 0.24,       // recarga por segundo após parar de usar
    rechargeDelay: 0.9,   // espera antes de começar a recarregar (s)
    dps: 5.5,             // dano contínuo baixo por feixe (HP/s)
    tickRate: 0.14,       // intervalo de ticks de dano/faíscas (s)
    width: 14,            // largura base do feixe
  },

  // Mísseis teleguiados: cada 'killsPerPair' Commanders (naves do topo) abatidos na onda dão 1 par (2 mísseis).
  missile: {
    killsPerPair: 2, pairsPerWave: 2, maxPairs: 2,
    speed0: 450, speedMax: 1250, accel: 1700,
    turn: 7.5,            // taxa de giro (rad/s)
    damage: 2, splash: 1, splashRadius: 85,
  },

  // Captura (raio trator) e nave dupla
  capture: {
    minWave: 1,
    chance: 0.5,          // chance de um Commander tentar capturar ao atacar
    stopY: 0.44,          // altura (fração do mundo) onde o Commander para para ligar o raio
    beamSpread: 0.19,     // abertura do cone (meia-largura por unidade de comprimento)
    beamTime: 4.2,        // duração do raio se ninguém for capturado (s)
    pullTime: 2.0,        // tempo da nave capturada subindo em órbita (s)
    dockDur: 1.1,         // duração da coreografia de acoplagem (s)
    dualOffset: 32,       // distância lateral de cada casco da nave dupla
    rescueScore: 1000,
  },

  // Balanceamento do modo 2 Jogadores Simultâneos (Co-op)
  coop: {
    bossHpMul: 1.5,       // +50% HP nos Bosses e Ultimate com 2 naves atirando juntas
  },

  fx: {
    bloom: true,
    bloomStrength: 0.6,
    bloomScale: 4,        // bloom em 1/4 da resolução (barato)
    shakeMax: 22,         // deslocamento máximo da câmera (unidades do mundo)
    particlesMax: 2500,
  },

  audio: { master: 0.5 },

  storage: { prefix: 'nebulastrike.' },
};
