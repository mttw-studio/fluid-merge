import Phaser from 'phaser';
import { GAME } from './config.js';
import { GameScene } from './scenes/GameScene.js';

const config = {
  type: Phaser.AUTO,
  width: GAME.width,
  height: GAME.height,
  backgroundColor: '#0e1621',
  parent: document.body,
  physics: {
    default: 'matter',
    matter: {
      gravity: { x: 0, y: 0 },   // no gravity
      debug: false,
    },
  },
  scene: [GameScene],
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: {
    activePointers: 3,            // support multi-touch
  },
};

new Phaser.Game(config);
