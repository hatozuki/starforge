/**
 * Phaser の軽量版（このゲームで使う機能だけ）。物理エンジン・タイルマップ・動画・3D などは入れない
 * vite.config.ts で `import Phaser from 'phaser'` をここに向けている（型は通常の phaser のものを使う）
 */
import Phaser from 'phaser/src/phaser-core.js';
import Particles from 'phaser/src/gameobjects/particles/index.js';
import 'phaser/src/gameobjects/particles/ParticleEmitterFactory.js';
import TileSprite from 'phaser/src/gameobjects/tilesprite/TileSprite.js';
import 'phaser/src/gameobjects/tilesprite/TileSpriteFactory.js';
import Arc from 'phaser/src/gameobjects/shape/arc/Arc.js';
import 'phaser/src/gameobjects/shape/arc/ArcFactory.js';
import MathAll from 'phaser/src/math/index.js';
import Display from 'phaser/src/display/index.js';

Phaser.GameObjects.Particles = Particles;
Phaser.GameObjects.TileSprite = TileSprite;
Phaser.GameObjects.Arc = Arc;
Phaser.Math = MathAll;          // 本体の軽量版は Math と Display が一部だけなので、全部入れる
Phaser.Display = Display;
export default Phaser;
