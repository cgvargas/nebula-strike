import { Game } from './core/Game.js';
import { Input } from './core/Input.js';
import { GamepadInput } from './core/GamepadInput.js';
import { Settings } from './core/Settings.js';
import { Renderer } from './render/Renderer.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { Music } from './audio/Music.js';
import { Sfx } from './audio/Sfx.js';
import { IntroScene } from './scenes/IntroScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { SettingsScene } from './scenes/SettingsScene.js';
import { ScoresScene } from './scenes/ScoresScene.js';
import { PlayScene } from './scenes/PlayScene.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const input = new Input();
const game = new Game({ renderer, input });

game.audio = new AudioEngine();
game.pads = new GamepadInput();
game.music = new Music(game.audio);
game.sfx = new Sfx(game.audio, game.events);
Settings.onApply = () => { game.audio.refresh(); game.music.refresh(); };

// Registre novas cenas aqui.
game.register('intro', new IntroScene());
game.register('menu', new MenuScene());
game.register('settings', new SettingsScene());
game.register('scores', new ScoresScene());
game.register('play', new PlayScene());

game.start('intro');
window.game = game; // útil para depurar no console
