# Nebula Strike

Shoot 'em up espacial vertical (estilo Galaga), Canvas 2D + ES Modules, sem dependências.

## Rodar (PowerShell)
```powershell
cd C:\ProjectDjango\game_v1
python -m http.server 8000   # ou: npx serve
```
Abra http://localhost:8000

## Controles (editáveis em `src/core/Config.js` e Configurações)
- **Teclado + Mouse:** **A / D** (ou setas) mover · **Botão esquerdo** atirar · **Botão direito (ou E)** mísseis · **Q** fogos estelares (prêmio >79% na Bônus) · **Espaço** laser contínuo (em Bosses) · **F** auto-fire · **P / Esc** pausar · **M** mudo
- **Controle Xbox / XInput:** **Analógico esquerdo / D-Pad** mover · **A / RT** atirar · **B / RB** mísseis · **LB** fogos estelares · **X / LT** laser contínuo (em Bosses) · **Y** auto-fire · **Start** pausar · **View** mudo
- **Modos:** **1 Jogador**, **2J Alternados** (um por vez) e **2J Co-op** (simultâneo: Teclado+Mouse + Controle Xbox, ou 2 controles!)
- **Menu**: W/S ou setas navegam, Enter/Espaço confirmam. Configurações (jogadores 1/2, dificuldade, vidas, volume, bloom, tremor) ficam salvas.
- **Sequência de ondas**: 3 ondas normais → Fase de Bônus (4) → **Boss 1** (5) → 3 normais → Bônus (9) → **Boss 2** (10) → 3 normais → Bônus (14) → **Boss 3** (15) → **Boss Ultimate** (16).
- **Bosses (ondas 5, 10, 15)**: 3 naves gigantes diferentes (*TITAN MK-IV*, *VALKYRIE PRISM* e *ECLIPSE OVERLORD*) com barra de vida, ataques contínuos, fase 2 de sobrecarga (<50% HP) e música épica procedural de fundo.
- **Boss Ultimate (onda 16)**: *SHENLONG OMEGA*, dragão chinês/serpente cósmica com alerta **PERIGO** piscante + som de terror, **4 barras de vida coloridas** (*Esmeralda* → Boss 1 → *Solar* → Boss 2 → *Carmesim* → Boss 3 → *Cósmica · Batalha Final*) e **Game Over estilo anos 80** ao final!
- **Laser contínuo (ESPAÇO)**: exclusivo nas lutas de boss, com barra de munição e efeito de impacto contínuo.
- **Placar**: ao entrar no top 10, digite 4 caracteres (A-Z, 0-9) e Enter.

## Extensibilidade
- `Config.js`: balanceamento e teclas.
- `Game.register(nome, cena)`: nova cena = objeto com `enter/exit/update/render`.
- `Events`: barramento (`game.events.emit/on`) para desacoplar áudio, HUD e partículas.
- `ShipArt`: novos modelos de nave entram como novas funções `draw*`.

## Progresso
- [x] Etapa 1: esqueleto (loop, canvas, input, storage)
- [x] Etapa 2: visual base (fundo parallax, naves, glow)
- [x] Etapa 3: juice (partículas, shake, bloom, áudio procedural; alvos de teste temporários)
- [x] Etapa 4: inimigos (Drone, Interceptor, Commander), formação, Bézier, ataques, vidas, ondas
- [x] Etapa 5: raio trator, captura, resgate e nave dupla
- [x] Etapa 6: fases de bônus (Challenging Stage) a cada 3 ondas
- [x] Etapa 7: HUD glassmorphism, menu com nave em órbita, pausa e game over finais, botão de mudo
