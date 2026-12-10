// Hybrid Hero Renderer: preserves the original pixel-art character across all 3 sprite sheets:
// - chibi.png (4-directional full-color sprite) for Overworld exploration
// - top_down.png (4-directional retro monochrome sprite) when Echo Lens [L] is active
// - side.png (side-scroller run/jump/fall/land sprite) inside 2.5D Side-View Passages
// Includes a composite 3D City Commuter Bike prop, soft contact shadow, and warm lantern light.
import * as THREE from 'three';

async function loadSheet(name) {
  const [meta, tex] = await Promise.all([
    fetch(`assets/sprites/hd/${name}.json`).then((r) => r.json()),
    new THREE.TextureLoader().loadAsync(`assets/sprites/hd/${name}.png`),
  ]);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.W = tex.image.width;
  tex.H = tex.image.height;
  return { name, meta, tex };
}

function makeShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(10,14,22,0.52)');
  g.addColorStop(0.6, 'rgba(10,14,22,0.24)');
  g.addColorStop(1, 'rgba(10,14,22,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Composite 9-part 3D City Commuter Bicycle underneath the character when riding
function buildCityBike() {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xc84b3c, roughness: 0.32, metalness: 0.45 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.85, metalness: 0.05 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce4ea, roughness: 0.22, metalness: 0.72 });
  const wickerMat = new THREE.MeshStandardMaterial({ color: 0xc99c62, roughness: 0.88, metalness: 0.02 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x4a2f1d, roughness: 0.72, metalness: 0.05 });

  const wheelGeo = new THREE.TorusGeometry(0.32, 0.055, 8, 18);
  const hubGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.14, 10).rotateX(Math.PI / 2);

  const rearWheel = new THREE.Mesh(wheelGeo, tireMat);
  rearWheel.position.set(-0.56, 0.34, 0);
  const rearHub = new THREE.Mesh(hubGeo, chromeMat);
  rearHub.position.copy(rearWheel.position);

  const frontWheel = new THREE.Mesh(wheelGeo, tireMat);
  frontWheel.position.set(0.56, 0.34, 0);
  const frontHub = new THREE.Mesh(hubGeo, chromeMat);
  frontHub.position.copy(frontWheel.position);

  const topTube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.92, 8).rotateZ(Math.PI / 2), frameMat);
  topTube.position.set(0, 0.68, 0);

  const seatPost = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.56, 8), frameMat);
  seatPost.position.set(-0.22, 0.62, 0);
  seatPost.rotation.z = 0.22;

  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.76, 8), chromeMat);
  fork.position.set(0.46, 0.68, 0);
  fork.rotation.z = 0.24;

  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.54, 8).rotateX(Math.PI / 2), chromeMat);
  handleBar.position.set(0.38, 1.02, 0);

  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.16), seatMat);
  saddle.position.set(-0.28, 0.92, 0);

  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.34), wickerMat);
  basket.position.set(0.64, 0.86, 0);

  g.add(rearWheel, rearHub, frontWheel, frontHub, topTube, seatPost, fork, handleBar, saddle, basket);
  return { group: g, rearWheel, frontWheel };
}

export async function buildHybridHero(scene) {
  const [chibi, topDown, side] = await Promise.all([
    loadSheet('chibi'),
    loadSheet('top_down'),
    loadSheet('side'),
  ]);
  const sheets = { chibi, top_down: topDown, side };

  const root = new THREE.Group();
  scene.add(root);

  // Soft contact shadow grounded right above surface to prevent floating look
  const shadowMat = new THREE.MeshBasicMaterial({
    map: makeShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), shadowMat);
  shadow.position.y = 0.03;
  root.add(shadow);

  // Composite 3D bicycle rig (visible only in overworld when riding)
  const bike = buildCityBike();
  bike.group.visible = false;
  root.add(bike.group);

  // Pixel-art sprite plane anchored at bottom-center (0, 0, 0)
  const spriteGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const spriteMat = new THREE.MeshBasicMaterial({
    map: chibi.tex,
    transparent: true,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
  });
  const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
  spriteMesh.castShadow = false;
  root.add(spriteMesh);

  // Subtle glowing Echo Ring around feet when Echo Lens [L] is active
  const echoRingMat = new THREE.MeshBasicMaterial({
    color: 0x72f0e8,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const echoRing = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.92, 28).rotateX(-Math.PI / 2), echoRingMat);
  echoRing.position.y = 0.05;
  echoRing.visible = false;
  root.add(echoRing);

  // Hero warm flashlight / Echo glow (single dynamic light attached to character)
  const lantern = new THREE.PointLight(0xffe0a6, 0, 18, 1.6);
  lantern.position.set(0, 1.6, 0.6);
  root.add(lantern);

  let activeSheet = chibi;
  let clipName = '';
  let clipStart = 0;
  let squashX = 1;
  let squashY = 1;
  let bikeYaw = 0;

  function applySheet(name, scaleW, scaleH) {
    const sh = sheets[name];
    if (activeSheet !== sh) {
      activeSheet = sh;
      spriteMat.map = sh.tex;
      spriteMat.needsUpdate = true;
      clipName = '';
    }
    const [cw, ch] = sh.meta.cell;
    sh.tex.repeat.set(cw / sh.tex.W, ch / sh.tex.H);
    spriteMesh.scale.set(scaleW, scaleH, 1);
  }

  function setFrame(clip, t, speedMul = 1) {
    if (clip !== clipName) {
      clipName = clip;
      clipStart = t;
    }
    const c = activeSheet.meta.clips[clip] || activeSheet.meta.clips.idle_front || activeSheet.meta.clips.idle_side;
    const raw = Math.floor((t - clipStart) * c.fps * speedMul);
    const idx = c.loop ? ((raw % c.frames.length) + c.frames.length) % c.frames.length : Math.min(raw, c.frames.length - 1);
    const fr = activeSheet.meta.frames[c.frames[idx]];
    activeSheet.tex.offset.set(fr.x / activeSheet.tex.W, 1 - (fr.y + fr.h) / activeSheet.tex.H);
  }

  return {
    root,
    triggerSquash(sx, sy) {
      squashX = sx;
      squashY = sy;
    },
    updateOverworld(player, t, dt, save, clock) {
      root.position.set(player.x, player.y, player.z);
      const useEcho = Boolean(save.lensActive && save.tools.includes('lens'));
      const onBike = Boolean(save.bikeActive && save.tools.includes('bike'));

      // Use chibi.png normally; swap to top_down.png retro monochrome sheet in Echo Lens mode!
      const sheetKey = useEcho ? 'top_down' : 'chibi';
      applySheet(sheetKey, 1.9, 2.48);

      const moving = player.speed > 0.35;
      const prefix = moving ? 'walk' : 'idle';
      let dirSuffix = 'front';
      let flipX = 1;
      if (player.facing === 'back') dirSuffix = 'back';
      else if (player.facing === 'left') { dirSuffix = 'side'; flipX = -1; }
      else if (player.facing === 'right') { dirSuffix = 'side'; flipX = 1; }

      setFrame(`${prefix}_${dirSuffix}`, t, onBike ? 0.55 : (player.dashing ? 1.45 : 1.0));

      // Gentle squash recovery + bicycle seat elevation
      squashX += (1 - squashX) * Math.min(1, dt * 12);
      squashY += (1 - squashY) * Math.min(1, dt * 12);

      spriteMesh.position.set(0, onBike ? 0.44 : 0.0, 0);
      spriteMesh.rotation.set(-0.14, 0, 0); // subtle tilt toward scenic 3/4 camera
      spriteMesh.scale.x = Math.abs(spriteMesh.scale.x) * flipX * squashX;
      spriteMesh.scale.y = Math.abs(spriteMesh.scale.y) * squashY;

      spriteMat.color.setHex(useEcho ? 0xb8fff6 : 0xffffff);

      // Bicycle visual update
      bike.group.visible = onBike;
      if (onBike) {
        let targetYaw = 0;
        if (player.facing === 'left') targetYaw = Math.PI;
        else if (player.facing === 'back') targetYaw = Math.PI / 2;
        else if (player.facing === 'front') targetYaw = -Math.PI / 2;
        const diff = ((targetYaw - bikeYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        bikeYaw += diff * Math.min(1, dt * 12);
        bike.group.rotation.y = bikeYaw;
        bike.rearWheel.rotation.z -= player.speed * dt * 2.5;
        bike.frontWheel.rotation.z -= player.speed * dt * 2.5;
      }

      // Echo ring & night flashlight
      echoRing.visible = useEcho;
      if (useEcho) {
        const s = 1 + Math.sin(t * 4) * 0.08;
        echoRing.scale.set(s, s, 1);
      }
      lantern.color.setHex(useEcho ? 0x7ef7eb : 0xffdf9e);
      lantern.intensity = useEcho ? 2.6 : clock.lampStrength * 2.0;
      shadow.visible = true;
      shadow.scale.setScalar(onBike ? 1.3 : 1.0);
    },

    updatePassage(body, t, dt, theme) {
      root.position.set(body.x, body.y, 0.35);
      bike.group.visible = false;
      echoRing.visible = false;

      // Full crisp side.png animation rig!
      applySheet('side', 2.15, 2.15);

      const speed = Math.abs(body.vx);
      const moving = speed > 0.35;
      let clip = 'idle_side';
      if (!body.ground) {
        clip = body.vy > 0.5 ? 'jump_side' : 'fall_side';
      } else if (moving) {
        clip = speed > 8.2 ? 'run_reach_side' : 'run_side';
      }
      setFrame(clip, t, 1.0);

      squashX += (1 - squashX) * Math.min(1, dt * 14);
      squashY += (1 - squashY) * Math.min(1, dt * 14);

      const flipX = body.facing < 0 ? -1 : 1;
      spriteMesh.position.set(0, -0.04, 0);
      spriteMesh.rotation.set(0, 0, 0);
      spriteMesh.scale.x = Math.abs(spriteMesh.scale.x) * flipX * squashX;
      spriteMesh.scale.y = Math.abs(spriteMesh.scale.y) * squashY;
      spriteMat.color.setHex(theme === 'astral' ? 0xdcf4ff : 0xffffff);

      lantern.color.setHex(theme === 'astral' ? 0x92f0ff : 0xffdca0);
      lantern.intensity = (theme === 'subway' || theme === 'sea_cave' || theme === 'astral') ? 2.8 : 0.6;
      shadow.visible = Boolean(body.ground);
      shadow.scale.setScalar(0.85);
    },
  };
}
