// High-Craft 16-bit/32-bit Pixel-Art Bicycle & Seated Pedaling Hero Renderer (2x scale).
// Uses exact hero palette from assets/sprites/hd/side.json and 2-bone leg/arm IK poses from
// src/sim/bike_kinematics.js, separating independently spinning spoked wheels from the
// depth-layered rider + vintage Thai coastal city bicycle (far leg -> frame -> near leg -> torso/head/arm).

import { BIKE_GEOM, computeBikePose } from '../sim/bike_kinematics.js';
import { WIDE_HAT_ANCHOR } from './pixel_sprites.js';

const INK = [12, 14, 30];

// Hero palette extracted directly from assets/sprites/hd/side.json
const SKIN = [240, 183, 155];
const SKIN_SH = [212, 134, 99];
const SKIN_HI = [247, 234, 227];
const HAIR = [29, 12, 7];
const HAIR_HI = [74, 36, 22];
const TEE_CREAM = [230, 229, 222];
const TEE_SH = [184, 178, 168];
const TEE_STRIPE = [102, 59, 45];
const TEE_STRIPE_SH = [74, 36, 22];
const TOTE = [230, 229, 222];
const TOTE_SH = [178, 173, 165];
const TOTE_HI = [247, 234, 227];
const PANTS = [50, 63, 67];
const PANTS_SH = [31, 41, 47];
const PANTS_HI = [82, 97, 90];
const SHOE = [31, 41, 47];
const SHOE_SH = [20, 26, 33];
const SOLE = [230, 229, 222];

// Vintage coastal city bicycle palette harmonized with hero
const FRAME = [119, 177, 165]; // Hero seafoam #77b1a5
const FRAME_HI = [166, 214, 204];
const FRAME_SH = [72, 122, 114];
const FENDER = [230, 229, 222];
const FENDER_SH = [174, 170, 162];
const TIRE = [34, 38, 48];
const TIRE_HI = [68, 76, 88];
const RIM = [216, 224, 230];
const SPOKE = [166, 178, 190];
const LEATHER = [126, 76, 48];
const LEATHER_SH = [78, 44, 28];
const LEATHER_HI = [168, 112, 74];
const BASKET = [216, 168, 102];
const BASKET_SH = [162, 114, 62];
const BASKET_HI = [240, 202, 138];
const METAL = [194, 202, 210];
const METAL_SH = [114, 126, 138];
const CRIMSON = [192, 65, 62];
const LAMP_BODY = [214, 178, 96];
const LAMP_LIT = [255, 242, 186];

function createBuf(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  const set = (x, y, rgb, a = 255) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
    const idx = (iy * w + ix) * 4;
    data[idx] = rgb[0];
    data[idx + 1] = rgb[1];
    data[idx + 2] = rgb[2];
    data[idx + 3] = a;
  };
  const rect = (x, y, rw, rh, rgb, a = 255) => {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = x0 + Math.round(rw);
    const y1 = y0 + Math.round(rh);
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) set(px, py, rgb, a);
    }
  };
  const disc = (cx, cy, r, rgb) => {
    const ir = Math.ceil(r);
    const r2 = r * r;
    for (let dy = -ir; dy <= ir; dy++) {
      for (let dx = -ir; dx <= ir; dx++) {
        if (dx * dx + dy * dy <= r2) set(cx + dx, cy + dy, rgb);
      }
    }
  };
  const capsule = (x0, y0, x1, y1, radius, rgb) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.6));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      if (radius <= 0.6) set(px, py, rgb);
      else disc(px, py, radius, rgb);
    }
  };
  const line = (x0, y0, x1, y1, rgb) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.4));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      set(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, rgb);
    }
  };
  const outline = (inkRgb = INK) => {
    const copy = new Uint8ClampedArray(data);
    const isSolid = (x, y) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return false;
      return copy[(y * w + x) * 4 + 3] > 200;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (isSolid(x, y)) continue;
        if (isSolid(x - 1, y) || isSolid(x + 1, y) || isSolid(x, y - 1) || isSolid(x, y + 1)) {
          set(x, y, inkRgb, 255);
        }
      }
    }
  };
  const toCanvas = () => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    const img = g.createImageData(w, h);
    img.data.set(data);
    g.putImageData(img, 0, 0);
    return c;
  };
  return { set, rect, disc, capsule, line, outline, toCanvas };
}

// Bake a single spinning bicycle wheel (6 angular steps across 90 deg -> seamless 360 deg spin)
function bakeWheelSprite(stepIdx, totalSteps = 6) {
  const r = BIKE_GEOM.wheelRadius; // 8 logical px
  const size = r * 2 + 5; // 21x21 logical px
  const cx = Math.floor(size / 2);
  const cy = Math.floor(size / 2);
  const b = createBuf(size, size);
  const baseAngle = (stepIdx / totalSteps) * (Math.PI * 0.5);

  // 8 rotating spokes
  for (let s = 0; s < 8; s++) {
    const a = baseAngle + s * (Math.PI * 0.25);
    const sx = cx + Math.cos(a) * (r - 2.1);
    const sy = cy + Math.sin(a) * (r - 2.1);
    b.line(cx, cy, sx, sy, s % 2 === 0 ? RIM : SPOKE);
  }

  // Rim & dark rubber tire with subtle rotating tread highlight so speed reads instantly
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const dist = Math.hypot(dx, dy);
      if (dist >= r - 1.35 && dist <= r + 0.35) {
        const ang = Math.atan2(dy, dx) - baseAngle;
        const tread = Math.cos(ang * 4) > 0.72;
        b.set(cx + dx, cy + dy, tread ? TIRE_HI : TIRE);
      } else if (dist >= r - 2.45 && dist < r - 1.35) {
        b.set(cx + dx, cy + dy, RIM);
      }
    }
  }

  // Center hub
  b.disc(cx, cy, 1.3, METAL);
  b.set(cx, cy, METAL_SH);
  b.outline(INK);
  return { canvas: b.toCanvas(), cx, cy };
}

// Draw a curved fender arc over a wheel
function drawFenderArc(b, hx, hy, radius, startAng, endAng) {
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = startAng + (endAng - startAng) * t;
    const ox = hx + Math.cos(a) * radius;
    const oy = hy + Math.sin(a) * radius;
    b.set(ox, oy, FENDER);
    b.set(ox, oy + 1, FENDER_SH);
  }
}

// Draw a realistic seated leg with bent knee, trousers, and sneaker
function drawLeg(b, leg, isNear, footFlatOnGround) {
  const pantsMain = isNear ? PANTS : PANTS_SH;
  const pantsEdge = isNear ? PANTS_HI : PANTS;
  const shoeMain = isNear ? SHOE : SHOE_SH;

  // Thigh (hip -> knee)
  b.capsule(leg.hipX, leg.hipY, leg.kneeX, leg.kneeY, 1.45, pantsMain);
  if (isNear) {
    // Lit upper-front thigh crease
    b.line(leg.hipX + 1, leg.hipY - 0.8, leg.kneeX + 0.6, leg.kneeY - 0.7, pantsEdge);
  }

  // Shin (knee -> ankle)
  b.capsule(leg.kneeX, leg.kneeY, leg.footX, leg.footY - 1.1, 1.15, pantsMain);
  if (isNear) {
    b.line(leg.kneeX + 0.8, leg.kneeY, leg.footX + 0.7, leg.footY - 1.3, pantsEdge);
  }

  // Sneaker resting flat on pedal (or flat on sidewalk when stopped!)
  const fx = Math.round(leg.footX);
  const fy = Math.round(leg.footY);
  if (footFlatOnGround) {
    b.rect(fx - 2, fy - 1, 6, 2, shoeMain);
    b.rect(fx - 2, fy + 1, 6, 1, SOLE);
  } else {
    b.rect(fx - 2, fy - 2, 5, 2, shoeMain);
    b.set(fx + 3, fy - 1, shoeMain);
    b.rect(fx - 2, fy, 6, 1, SOLE);
  }
}

// Draw leaning striped-shirt torso + hero's iconic cream canvas tote bag
function drawRiderTorsoAndTote(b, pose) {
  const hx = pose.hip.x;
  const hy = pose.hip.y;
  const sx = pose.shoulder.x;
  const sy = pose.shoulder.y;

  // Seated hip/trouser base connecting torso cleanly to legs
  b.capsule(hx - 1.5, hy, hx + 1.5, hy, 2.0, PANTS);
  b.rect(hx - 2, hy - 1, 2, 3, PANTS_SH);

  // Cream & brown/crimson striped t-shirt torso interpolated along spine (hip -> shoulder)
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = hx + (sx - hx) * t;
    const cy = hy - 1 + (sy - (hy - 1)) * t;
    const isStripe = i % 3 === 1;
    const halfW = t < 0.25 ? 2.6 : t > 0.85 ? 2.4 : 2.9;
    const x0 = Math.round(cx - halfW);
    const x1 = Math.round(cx + halfW);
    const py = Math.round(cy);
    for (let x = x0; x <= x1; x++) {
      const isBack = x <= x0 + 1;
      const isFront = x >= x1 - 1;
      let col = isStripe ? TEE_STRIPE : TEE_CREAM;
      if (isBack) col = isStripe ? TEE_STRIPE_SH : TEE_SH;
      else if (isFront && !isStripe) col = TOTE_HI;
      b.set(x, py, col);
    }
  }

  // Hero's iconic cream canvas tote bag slung neatly behind hip with dark strap crossing chest
  const strapBackX = hx - 3.2;
  const strapBackY = hy - 2.4;
  b.line(sx - 0.6, sy + 0.8, strapBackX + 0.8, strapBackY, INK);

  const bx = Math.round(hx - 6.0);
  const by = Math.round(hy - 5.2 + (pose.mode === 'pedal' ? Math.sin(pose.crankAngle * 2) * 0.4 : 0));
  b.rect(bx, by, 5, 5, TOTE);
  b.rect(bx, by, 2, 5, TOTE_SH);
  b.rect(bx + 3, by + 1, 2, 3, TOTE_HI);
  b.rect(bx + 1, by + 4, 4, 1, TOTE_SH);
}

// Draw hero head matching assets/sprites/hd/side.png (clean profile, thin-rimmed glasses, dark hair)
function drawRiderHead(b, pose, windFlutter = 0) {
  const cx = Math.round(pose.head.x);
  const cy = Math.round(pose.head.y);

  // Neck
  b.rect(cx - 2, cy + 7, 3, 3, SKIN_SH);
  b.rect(cx - 1, cy + 7, 2, 2, SKIN);

  // Face silhouette (8x8 rounded profile with warm cheek & clear chin)
  b.rect(cx - 3, cy + 1, 7, 7, SKIN);
  b.rect(cx + 4, cy + 2, 1, 5, SKIN); // brow/nose/cheek profile
  b.rect(cx - 3, cy + 1, 2, 7, SKIN_SH); // jaw/ear shade
  b.rect(cx + 1, cy + 5, 3, 2, SKIN_HI); // sunlit lower cheek
  b.set(cx - 2, cy + 4, SKIN); // ear
  b.set(cx + 3, cy + 7, SKIN_SH); // chin shadow

  // Crisp thin-rimmed rectangular glasses with bright lens glint (matches side.png!)
  b.rect(cx + 1, cy + 3, 4, 1, INK); // top brow bar
  b.set(cx + 1, cy + 4, INK); // left rim
  b.set(cx + 4, cy + 4, INK); // front rim
  b.set(cx + 2, cy + 4, TOTE_HI); // bright lens glint
  b.set(cx + 3, cy + 4, INK); // dark eye pupil behind lens
  b.rect(cx + 1, cy + 5, 3, 1, SKIN_SH); // subtle lower rim shadow
  b.set(cx, cy + 4, INK); // temple arm
  b.set(cx + 4, cy + 6, SKIN_SH); // subtle mouth shadow

  // Dark short hair with neat side-swept top & subtle speed breeze tuft
  b.rect(cx - 4, cy, 8, 3, HAIR);
  b.rect(cx - 4, cy + 2, 3, 4, HAIR);
  b.set(cx - 2, cy + 4, HAIR); // sideburn
  b.rect(cx - 2, cy, 4, 1, HAIR_HI);
  b.set(cx + 3, cy + 1, HAIR);
  if (windFlutter) {
    b.rect(cx - 5, cy + 1, 1, 2, HAIR);
    b.set(cx - 6, cy + (windFlutter > 0 ? 1 : 2), HAIR);
  }
}

// Draw arm reaching forward to grip the vintage handlebar
function drawArm(b, arm, isNear) {
  const sleeveCream = isNear ? TEE_CREAM : TEE_SH;
  const sleeveStripe = isNear ? TEE_STRIPE : TEE_STRIPE_SH;
  const armSkin = isNear ? SKIN : SKIN_SH;

  // Upper arm (short striped sleeve)
  const midX = arm.shX + (arm.elX - arm.shX) * 0.65;
  const midY = arm.shY + (arm.elY - arm.shY) * 0.65;
  b.capsule(arm.shX, arm.shY, midX, midY, isNear ? 1.25 : 1.05, sleeveCream);
  b.set(Math.round((arm.shX + midX) * 0.5), Math.round((arm.shY + midY) * 0.5), sleeveStripe);
  b.set(Math.round((arm.shX + midX) * 0.5), Math.round((arm.shY + midY) * 0.5) + 1, sleeveStripe);

  // Forearm (warm skin reaching from elbow to handlebar grip)
  b.capsule(midX, midY, arm.elX, arm.elY, 0.9, armSkin);
  b.capsule(arm.elX, arm.elY, arm.handX, arm.handY, 0.85, armSkin);

  // Hand wrapped over handlebar grip
  b.rect(Math.round(arm.handX) - 1, Math.round(arm.handY) - 1, 3, 2, armSkin);
  if (isNear) {
    b.set(Math.round(arm.handX) + 1, Math.round(arm.handY) - 1, SKIN_HI);
  }
}

// Draw the vintage Thai coastal city bicycle frame, fenders, rack, saddle, basket, headlamp, and chainring
function drawBikeFrame(b, lampLit) {
  const G = BIKE_GEOM;
  const rx = G.rearHubX;
  const fx = G.frontHubX;
  const hy = G.hubY;
  const bx = G.bbX;
  const by = G.bbY;

  // Curved cream mudguards (fenders) hugging top of both wheels
  drawFenderArc(b, rx, hy, G.wheelRadius + 1.2, -Math.PI * 0.95, -Math.PI * 0.16);
  drawFenderArc(b, fx, hy, G.wheelRadius + 1.2, -Math.PI * 0.84, -Math.PI * 0.14);

  // Rear reflector jewel on back fender
  b.rect(rx - 9, hy - 3, 2, 2, CRIMSON);

  // Rear metal rack over back wheel
  b.line(rx - 8, hy - 10, rx + 4, hy - 10, METAL);
  b.line(rx - 6, hy - 10, rx, hy, METAL_SH);
  b.line(rx + 2, hy - 10, rx + 5, hy - 10, METAL_SH);

  // Chain & chain guard
  b.line(rx, hy + 1, bx, by + 1, METAL_SH);
  b.line(rx, hy - 1, bx, by - 2, METAL_SH);
  b.capsule(rx + 2, hy, bx, by, 0.8, FRAME_SH);

  // Rear stays
  b.line(rx, hy, G.saddleX + 1, G.saddleY + 4, FRAME_SH);
  b.line(rx, hy - 1, G.saddleX + 1, G.saddleY + 3, FRAME);

  // Seat tube (BB -> saddle post)
  b.capsule(bx, by, G.saddleX + 1, G.saddleY + 2, 0.8, FRAME);
  b.line(G.saddleX + 1, G.saddleY + 2, G.saddleX, G.saddleY, METAL); // seat post

  // Classic step-through / twin city top tube & down tube
  b.capsule(G.saddleX + 1, G.saddleY + 5, G.headTopX + 1, G.headTopY + 3, 0.8, FRAME);
  b.line(G.saddleX + 1, G.saddleY + 4, G.headTopX + 1, G.headTopY + 2, FRAME_HI);
  b.capsule(bx, by, G.headTopX + 2, G.headTopY + 6, 0.9, FRAME_SH);
  b.line(bx, by - 1, G.headTopX + 2, G.headTopY + 5, FRAME);

  // Head tube & front fork
  b.capsule(G.headTopX, G.headTopY, G.headTopX + 2, G.headTopY + 8, 0.9, FRAME);
  b.capsule(G.headTopX + 2, G.headTopY + 8, fx, hy, 0.75, FRAME_SH);
  b.line(G.headTopX + 2, G.headTopY + 8, fx - 0.5, hy, FRAME);

  // Vintage leather saddle
  b.rect(G.saddleX - 3, G.saddleY - 1, 7, 2, LEATHER);
  b.rect(G.saddleX - 2, G.saddleY - 1, 4, 1, LEATHER_HI);
  b.rect(G.saddleX - 3, G.saddleY + 1, 6, 1, LEATHER_SH);

  // Chrome handlebar stem & swept-back vintage city handlebars
  b.line(G.headTopX, G.headTopY, G.headTopX - 1, G.gripY - 1, METAL);
  b.line(G.headTopX - 1, G.gripY - 1, G.gripX, G.gripY, METAL);
  b.rect(G.gripX - 2, G.gripY - 1, 3, 2, LEATHER_SH); // rubber grip

  // Woven front wicker basket
  b.rect(G.headTopX + 3, G.headTopY, 8, 6, BASKET);
  b.rect(G.headTopX + 3, G.headTopY, 8, 1, BASKET_HI);
  b.rect(G.headTopX + 3, G.headTopY + 4, 8, 2, BASKET_SH);
  b.set(G.headTopX + 5, G.headTopY + 2, BASKET_SH);
  b.set(G.headTopX + 8, G.headTopY + 2, BASKET_SH);
  b.line(G.headTopX + 2, G.headTopY + 6, G.headTopX + 7, G.headTopY + 6, METAL_SH);

  // Brass vintage dynamo headlamp mounted cleanly below the front basket
  b.rect(G.headTopX + 4, G.headTopY + 7, 3, 2, LAMP_BODY);
  b.set(G.headTopX + 7, G.headTopY + 7, lampLit ? LAMP_LIT : METAL);
  b.set(G.headTopX + 7, G.headTopY + 8, lampLit ? LAMP_LIT : METAL_SH);

  // Chainring & wheel axle nuts
  b.disc(bx, by, 2.2, METAL_SH);
  b.disc(bx, by, 1.3, METAL);
  b.disc(rx, hy, 1.1, METAL);
  b.disc(fx, hy, 1.1, METAL);
}

// Bake full depth-layered bike-frame + seated pedaling hero sprite for a quantized pose
function bakeRiderOnBike(pose, lampLit, windFlutter) {
  const G = BIKE_GEOM;
  const b = createBuf(G.width, G.height);

  // 1. Far crank arm & pedal (behind frame)
  b.line(G.bbX, G.bbY, pose.farPedal.x, pose.farPedal.y, METAL_SH);
  b.rect(Math.round(pose.farPedal.x) - 1, Math.round(pose.farPedal.y), 3, 1, INK);

  // 2. Far leg (behind bicycle frame!)
  drawLeg(b, pose.farLeg, false, false);

  // 3. Far arm reaching to far side of handlebar
  drawArm(b, pose.farArm, false);

  // 4. Vintage city bicycle frame, fenders, saddle, handlebars, basket & headlamp
  drawBikeFrame(b, lampLit);

  // 5. Seated leaning hero torso + iconic canvas tote bag
  drawRiderTorsoAndTote(b, pose);

  // 6. Near crank arm & pedal (in front of chainring & frame!)
  b.line(G.bbX, G.bbY, pose.nearPedal.x, pose.nearPedal.y, METAL);
  b.rect(Math.round(pose.nearPedal.x) - 1, Math.round(pose.nearPedal.y), 3, 1, LEATHER_SH);

  // 7. Near leg & sneaker (in front of bike frame; flat on ground when stopped!)
  drawLeg(b, pose.nearLeg, true, pose.footDown > 0.55);

  // 8. Hero head (exact pixel profile, glasses & dark hair)
  drawRiderHead(b, pose, windFlutter);

  // 9. Near arm & hand gripping the handlebar in front of torso
  drawArm(b, pose.nearArm, true);

  // Unified crisp midnight-navy 1px outline pass
  b.outline(INK);
  return b.toCanvas();
}

export function createBikeRiderRenderer() {
  const wheelFrames = [];
  for (let i = 0; i < 6; i++) {
    wheelFrames.push(bakeWheelSprite(i, 6));
  }
  const poseCache = new Map();

  function getRiderFrame(pose, lampLit, windFlutter, hasUmbrella) {
    const crankSteps = 12;
    const crankIdx = pose.mode === 'pedal'
      ? (Math.round((pose.crankAngle / (Math.PI * 2)) * crankSteps) % crankSteps + crankSteps) % crankSteps
      : pose.mode === 'foot_down'
        ? 2
        : 0;
    const leanBucket = pose.mode === 'pedal'
      ? (pose.lean > 0.42 ? 2 : 1)
      : pose.mode === 'brake'
        ? 0
        : 1;
    const key = `${pose.mode}_${crankIdx}_${leanBucket}_${lampLit ? 1 : 0}_${windFlutter}_${hasUmbrella ? 1 : 0}`;

    let sprite = poseCache.get(key);
    if (!sprite) {
      // Quantize pose inputs to the bucket so cached sprite aligns tightly with kinematics
      const qAngle = pose.mode === 'pedal'
        ? (crankIdx / crankSteps) * Math.PI * 2
        : pose.mode === 'foot_down'
          ? 0.65
          : pose.mode === 'air'
            ? 0.25
            : 0.18;
      const qLean = pose.mode === 'foot_down'
        ? 0.14
        : pose.mode === 'brake'
          ? 0.06
          : pose.mode === 'air'
            ? 0.42
            : leanBucket === 2
              ? 0.54
              : 0.32;
      const qPose = computeBikePose({
        crankAngle: qAngle,
        lean: qLean,
        footDown: pose.mode === 'foot_down' ? 1 : 0,
        cadenceBob: pose.mode === 'pedal' ? Math.sin(qAngle * 2) * 0.75 : 0,
        braking: pose.mode === 'brake',
        coasting: pose.mode === 'coast',
        pitch: 0,
        wheelAngle: 0,
      }, pose.mode !== 'air', hasUmbrella);
      sprite = bakeRiderOnBike(qPose, lampLit, windFlutter);
      poseCache.set(key, sprite);
    }
    return sprite;
  }

  // Draw complete realistic bicycle + seated pedaling protagonist at origin (0, 0 = ground center)
  // Assumes caller already translated to (sx, sy) and scaled by (facing * squashX, squashY).
  function draw(ctx, player, pal, time, isReflection = false, hatOpt = null) {
    const G = BIKE_GEOM;
    const pose = computeBikePose(player.bike, player.grounded, false);
    const lampLit = (pal?.lampGlow ?? 0) > 0.36;
    const fastRide = Math.abs(player.vx || 0) > 170;
    const windFlutter = fastRide ? (Math.sin((time || 0) * 14) > 0 ? 1 : -1) : 0;

    // Select spinning wheel frame independently of pedal crank (enables authentic coasting!)
    const rawWheel = ((pose.wheelAngle / (Math.PI * 0.5)) % 1 + 1) % 1;
    const wheelIdx = Math.floor(rawWheel * wheelFrames.length) % wheelFrames.length;
    const wheel = wheelFrames[wheelIdx];
    const riderSprite = getRiderFrame(pose, lampLit, windFlutter, false);

    ctx.save();
    // Apply smooth slope / bunny-hop / braking pitch around ground contact point
    if (Math.abs(pose.pitch) > 0.004) {
      ctx.rotate(pose.pitch);
    }

    ctx.imageSmoothingEnabled = false;

    // 1. Subtle warm dynamo headlight cone ahead of the bicycle at dusk/night/monsoon
    if (!isReflection && lampLit) {
      const lampX = (G.headTopX + 7 - G.anchorX) * 2;
      const lampY = (G.headTopY + 7 - G.anchorY) * 2;
      ctx.save();
      const grad = ctx.createLinearGradient(lampX, lampY, lampX + 115, lampY + 26);
      grad.addColorStop(0, `rgba(255, 236, 174, ${(Math.min(0.42, pal.lampGlow * 0.44)).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 224, 146, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(lampX, lampY - 3);
      ctx.lineTo(lampX + 118, lampY - 12);
      ctx.lineTo(lampX + 118, lampY + 34);
      ctx.lineTo(lampX, lampY + 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2. Independently spinning rear & front spoked wheels
    const drawWheelAt = (hubX, hubY) => {
      const dx = Math.round((hubX - G.anchorX - wheel.cx) * 2);
      const dy = Math.round((hubY - G.anchorY - wheel.cy) * 2);
      ctx.drawImage(wheel.canvas, dx, dy, wheel.canvas.width * 2, wheel.canvas.height * 2);
    };
    drawWheelAt(G.rearHubX, G.hubY);
    drawWheelAt(G.frontHubX, G.hubY);

    // 3. Depth-layered bike frame + seated pedaling hero (both hands firmly on handlebars!)
    ctx.drawImage(
      riderSprite,
      -Math.round(G.anchorX * 2),
      -Math.round(G.anchorY * 2),
      riderSprite.width * 2,
      riderSprite.height * 2,
    );

    // 4. Wide-brimmed coastal rain hat perched snugly above the cyclist's glasses
    if (hatOpt?.active && hatOpt.sprite) {
      const hx = Math.round((pose.head.x - G.anchorX) * 2);
      const hy = Math.round((pose.head.y - G.anchorY) * 2) + 4;
      ctx.save();
      ctx.translate(hx, hy);
      if (hatOpt.tilt) ctx.rotate(hatOpt.tilt);
      ctx.drawImage(
        hatOpt.sprite,
        -Math.round(WIDE_HAT_ANCHOR.x * 2),
        -Math.round(WIDE_HAT_ANCHOR.y * 2),
        hatOpt.sprite.width * 2,
        hatOpt.sprite.height * 2,
      );
      ctx.restore();
    }

    ctx.restore();

    return {
      headOffsetX: Math.round((pose.head.x - G.anchorX) * 2),
      headOffsetY: Math.round((pose.head.y - G.anchorY) * 2),
    };
  }

  return { draw };
}
