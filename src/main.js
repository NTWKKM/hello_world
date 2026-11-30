import * as Phaser from 'phaser';
import { Boot } from './scenes/Boot.js';
import { Realm } from './scenes/Realm.js';
import { World } from './scenes/World.js';
import { HD2D } from './fx/HD2D.js';
import { view, pickView } from './view.js';
import { Online } from './online/online.js';

pickView();
const game = new Phaser.Game({
  type: Phaser.WEBGL,
  parent: 'game',
  backgroundColor: '#07080f',
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: view.w * view.zoom, height: view.h * view.zoom },
  physics: { default: 'arcade', arcade: { gravity: { y: 0 } } },
  render: { maxLights: 14, powerPreference: 'high-performance' },
  pipeline: { HD2D },
  scene: [Boot, Realm, World],
});

// Portrait and landscape get different canvases, so the world fills the screen either way.
window.addEventListener('resize', () => {
  if (pickView()) game.scale.setGameSize(view.w * view.zoom, view.h * view.zoom);
});

const online = new Online(game);

// Debug handle for the console and automated checks.
window.__game = game;
window.__online = online;
