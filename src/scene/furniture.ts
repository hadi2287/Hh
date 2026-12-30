import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import {
  PLAN,
  toWorldX,
  toWorldZ,
  type FaucetFinishId,
  type FaucetStyleId,
  type SofaColorId,
  type SofaStyleId,
} from '../types/design';
import { buildFaucet } from './faucets';
import { addContactShadow, type TextureLibrary } from './textures';

export interface EditableItemEntry {
  id: string;
  label: string;
  object: THREE.Object3D;
  removable: boolean;
}

export type AddableItemKind =
  | 'armchair'
  | 'pouf'
  | 'plant'
  | 'side-table'
  | 'floor-lamp'
  | 'vase-cluster';

export interface FurnitureRefs {
  staticGroup: THREE.Group;
  sofaContainer: THREE.Group;
  bathFaucetMount: THREE.Group;
  lampBulbs: THREE.MeshStandardMaterial[];
  editableItems: EditableItemEntry[];
  modelMounts: {
    coffeeTable?: THREE.Group;
    loungeChair?: THREE.Group;
    armchairLeather?: THREE.Group;
    pouf1?: THREE.Group;
    pouf2?: THREE.Group;
    tvConsole?: THREE.Group;
    sideTable?: THREE.Group;
    plantLiving?: THREE.Group;
    plantHall?: THREE.Group;
    nightstand?: THREE.Group;
    bedroomChair?: THREE.Group;
    pictureFrame?: THREE.Group;
    coffeeBooks?: THREE.Group;
    consoleCandles?: THREE.Group;
  };
}

function getSofaFabricSpec(id: SofaColorId): {
  kind: 'boucle' | 'linen' | 'velvet' | 'leather';
  color: string;
  roughness: number;
  sheen: number;
  clearcoat?: number;
} {
  switch (id) {
    case 'boucle-cream':
      return { kind: 'boucle', color: '#dad2c4', roughness: 0.96, sheen: 0.55 };
    case 'stone-gray':
      return { kind: 'linen', color: '#7e8185', roughness: 0.92, sheen: 0.35 };
    case 'emerald-velvet':
      return { kind: 'velvet', color: '#275141', roughness: 0.85, sheen: 0.95 };
    case 'navy-velvet':
      return { kind: 'velvet', color: '#22344c', roughness: 0.84, sheen: 0.92 };
    case 'cognac-leather':
      return { kind: 'leather', color: '#7c4524', roughness: 0.55, sheen: 0.08, clearcoat: 0.28 };
    case 'warm-linen':
    default:
      return { kind: 'linen', color: '#b9a78f', roughness: 0.94, sheen: 0.35 };
  }
}

/** Custom organic sculpted throw/bed pillow geometry with pinched seams and soft plump center. */
function createPlumpPillowGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const geom = new THREE.BoxGeometry(w, h, d, 12, 12, 6);
  const pos = geom.attributes.position;
  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = x / hw;
    const ny = y / hh;
    const nz = z / hd;
    // Soft puffy dome envelope tapering gently to pinched fabric seams at perimeter
    const edgeProfile = Math.cos(nx * Math.PI * 0.48) * Math.cos(ny * Math.PI * 0.48);
    const puff = Math.max(0.18, edgeProfile);
    // Subtle organic waist pinch along top/bottom/sides
    const waistX = 1 - 0.08 * (1 - ny * ny);
    const waistY = 1 - 0.06 * (1 - nx * nx);
    // Gentle center karate-chop crease for natural editorial cushion look
    const chop = Math.exp(-nx * nx * 12) * Math.max(0, ny) * 0.14;
    pos.setXYZ(i, x * waistX, y * waistY - chop * hh * 0.38, z * (0.25 + puff * 0.92));
    // Soft slight curve inward on seam corners
    if (Math.abs(nz) < 0.2 && Math.abs(nx) > 0.85 && Math.abs(ny) > 0.85) {
      pos.setZ(i, pos.getZ(i) * 0.6);
    }
  }
  geom.computeVertexNormals();
  return geom;
}

/** Sculpted broad organic indoor leaf blade (gentle arch + center fold). */
function createLeafBladeGeometry(length: number, width: number): THREE.BufferGeometry {
  const geom = new THREE.PlaneGeometry(width, length, 4, 8);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + length / 2; // pivot at base stem
    const t = Math.max(0, Math.min(1, y / length));
    const taper = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const nx = x * taper;
    const droop = -Math.pow(t, 1.85) * length * 0.38;
    const vFold = Math.abs(nx) * 0.28;
    pos.setXYZ(i, nx, y * 0.92, droop + vFold);
  }
  geom.computeVertexNormals();
  return geom;
}

/** Builds a rich sculptural olive-moss lounge chair (inspired by the reference photo). */
export function buildAccentArmchair(textures: TextureLibrary, colorHex = '#4f5732'): THREE.Group {
  const g = new THREE.Group();
  const fab = textures.createFabricSet('boucle', colorHex, 3, 3);
  const fabricMat = new THREE.MeshPhysicalMaterial({
    map: fab.map,
    normalMap: fab.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: fab.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    sheen: 0.65,
    sheenColor: new THREE.Color(colorHex).lerp(new THREE.Color('#fff5dc'), 0.22),
  });

  // Origami folded continuous lounge silhouette using ExtrudeGeometry with soft bevel
  const shape = new THREE.Shape();
  shape.moveTo(-0.34, 0.02);
  shape.lineTo(-0.26, 0.02);
  shape.quadraticCurveTo(-0.18, 0.24, -0.02, 0.31);
  shape.quadraticCurveTo(0.24, 0.34, 0.34, 0.24);
  shape.lineTo(0.36, 0.02);
  shape.lineTo(0.44, 0.02);
  shape.quadraticCurveTo(0.44, 0.38, 0.26, 0.43);
  shape.lineTo(-0.08, 0.42);
  shape.lineTo(-0.24, 0.66);
  shape.quadraticCurveTo(-0.30, 0.76, -0.40, 0.70);
  shape.quadraticCurveTo(-0.47, 0.64, -0.40, 0.54);
  shape.lineTo(-0.26, 0.34);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 0.72,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.038,
    bevelSegments: 5,
    curveSegments: 16,
  });
  extrude.center();
  const body = new THREE.Mesh(extrude, fabricMat);
  body.position.y = 0.38;
  body.rotation.y = Math.PI / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Subtle center channel stitch seam down seat & back
  const seamMat = new THREE.MeshStandardMaterial({ color: '#2b3119', roughness: 0.95 });
  const seatSeam = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.02, 0.72), seamMat);
  seatSeam.position.set(0, 0.42, 0.02);
  g.add(seatSeam);

  // Accent monochrome woven lumbar pillow resting softly against folded back
  const pilTex = textures.createFabricSet('linen', '#2f2f30', 6, 6);
  const pilMat = new THREE.MeshPhysicalMaterial({
    map: pilTex.map,
    normalMap: pilTex.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.92,
    sheen: 0.35,
  });
  const pil = new THREE.Mesh(createPlumpPillowGeometry(0.38, 0.28, 0.12), pilMat);
  pil.position.set(0.02, 0.54, -0.18);
  pil.rotation.set(-0.56, 0.08, -0.06);
  pil.castShadow = true;
  g.add(pil);

  addContactShadow(g, textures.createRectContactShadow(), 1.12, 1.08, 0, 0, 0.008, 0.72);
  return g;
}

/** Builds a stitched dark espresso leather cube pouf ottoman with cognac suede inset panels. */
export function buildLeatherPouf(textures: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const leather = textures.createFabricSet('leather', '#2b2724', 2, 2);
  const suede = textures.createFabricSet('velvet', '#7c4c27', 2, 2);

  const leatherMat = new THREE.MeshPhysicalMaterial({
    map: leather.map,
    normalMap: leather.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: leather.roughnessMap,
    roughness: 1.0,
    clearcoat: 0.18,
    clearcoatRoughness: 0.48,
  });
  const suedeMat = new THREE.MeshPhysicalMaterial({
    map: suede.map,
    normalMap: suede.normalMap,
    roughness: 0.86,
    sheen: 0.55,
  });
  const stitchMat = new THREE.MeshStandardMaterial({ color: '#c8bfb0', roughness: 0.8 });

  const body = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.40, 0.46, 5, 0.065), leatherMat);
  body.position.y = 0.20;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Subtle recessed cognac leather side panels
  for (const s of [-1, 1]) {
    const inset = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.20, 0.022, 3, 0.025), suedeMat);
    inset.position.set(0, 0.13, s * 0.228);
    g.add(inset);
  }
  // Fine contrast center topstitch line
  const stitch = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.004, 0.005), stitchMat);
  stitch.position.set(0, 0.401, 0);
  g.add(stitch);

  addContactShadow(g, textures.createRectContactShadow(), 0.72, 0.72, 0, 0, 0.008, 0.72);
  return g;
}

/** Builds a sculpted multi-stem indoor tropical/ficus plant in a ribbed ceramic pot. */
export function buildIndoorPlant(textures: TextureLibrary, scale = 1): THREE.Group {
  const pg = new THREE.Group();
  const potMat = new THREE.MeshPhysicalMaterial({
    color: '#3e443d',
    roughness: 0.32,
    clearcoat: 0.45,
    clearcoatRoughness: 0.25,
  });
  const pot = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0.18),
        new THREE.Vector2(0.14, 0.18),
        new THREE.Vector2(0.19, 0.26),
        new THREE.Vector2(0.20, 0.42),
        new THREE.Vector2(0.175, 0.48),
        new THREE.Vector2(0.16, 0.48),
        new THREE.Vector2(0.155, 0.42),
      ],
      28,
    ),
    potMat,
  );
  pot.castShadow = true;
  pot.receiveShadow = true;
  pg.add(pot);

  // Matte black iron planter stand legs
  const metalMat = new THREE.MeshStandardMaterial({ color: '#1b1d20', metalness: 0.75, roughness: 0.32 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.28, 8), metalMat);
    leg.position.set(Math.cos(a) * 0.15, 0.14, Math.sin(a) * 0.15);
    leg.castShadow = true;
    pg.add(leg);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.008, 8, 24), metalMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.22;
  pg.add(ring);

  const soil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.152, 0.152, 0.02, 16),
    new THREE.MeshStandardMaterial({ color: '#2b221a', roughness: 0.96 }),
  );
  soil.position.y = 0.43;
  pg.add(soil);

  const leafMats = [
    new THREE.MeshPhysicalMaterial({ color: '#39522e', roughness: 0.46, clearcoat: 0.18, side: THREE.DoubleSide }),
    new THREE.MeshPhysicalMaterial({ color: '#4d683b', roughness: 0.50, clearcoat: 0.14, side: THREE.DoubleSide }),
    new THREE.MeshPhysicalMaterial({ color: '#2f4526', roughness: 0.44, clearcoat: 0.20, side: THREE.DoubleSide }),
  ];
  const stemMat = new THREE.MeshStandardMaterial({ color: '#3f5032', roughness: 0.72 });

  // Lush radiating curved stems with sculpted broad botanical leaves
  const stemCount = 11;
  for (let i = 0; i < stemCount; i++) {
    const a = (i / stemCount) * Math.PI * 2 + (i % 3) * 0.24;
    const height = 0.72 + (i % 4) * 0.20;
    const spread = 0.16 + (i % 3) * 0.11;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.03, 0.42, Math.sin(a) * 0.03),
      new THREE.Vector3(Math.cos(a) * spread * 0.55, 0.42 + height * 0.55, Math.sin(a) * spread * 0.55),
      new THREE.Vector3(Math.cos(a) * spread, 0.42 + height, Math.sin(a) * spread),
    ]);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.009, 6, false), stemMat);
    stem.castShadow = true;
    pg.add(stem);

    const tip = curve.getPoint(1);
    const blade = new THREE.Mesh(
      createLeafBladeGeometry(0.32 + (i % 3) * 0.06, 0.19 + (i % 2) * 0.04),
      leafMats[i % leafMats.length],
    );
    blade.position.copy(tip);
    blade.rotation.set(0.45 + (i % 3) * 0.18, a + Math.PI / 2, 0);
    blade.castShadow = true;
    pg.add(blade);
  }

  pg.scale.setScalar(scale);
  addContactShadow(pg, textures.createContactShadow(), 0.62, 0.62, 0, 0, 0.008, 0.62);
  return pg;
}

/** Builds a sleek minimalist matte-black standing lamp with warm directional brass shade. */
export function buildFloorLamp(warmGlow: THREE.MeshStandardMaterial, textures: TextureLibrary): THREE.Group {
  const fl = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#1e2022', metalness: 0.82, roughness: 0.28 });
  const brassMat = new THREE.MeshPhysicalMaterial({ color: '#c7a158', metalness: 0.92, roughness: 0.22 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.15, 0.018, 28), darkMetal);
  base.position.y = 0.009;
  base.castShadow = true;
  base.receiveShadow = true;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 1.56, 12), darkMetal);
  stem.position.y = 0.78;
  stem.castShadow = true;

  // Sleek horizontal cantilever arm + puck directional diffuser head
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 10), darkMetal);
  arm.rotation.z = Math.PI / 2;
  arm.position.set(0.11, 1.54, 0);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.024, 24), darkMetal);
  head.position.set(0.22, 1.54, 0);
  head.castShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.006, 8, 24), brassMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0.22, 1.528, 0);
  const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.068, 20), warmGlow);
  bulb.rotation.x = Math.PI / 2;
  bulb.position.set(0.22, 1.526, 0);

  fl.add(base, stem, arm, head, rim, bulb);
  addContactShadow(fl, textures.createContactShadow(), 0.42, 0.42, 0, 0, 0.008, 0.55);
  return fl;
}

/** Builds a sculpted travertine/marble pedestal side table. */
export function buildSideTable(textures: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const stone = textures.createEmperadorMarbleSet();
  const stoneMat = new THREE.MeshPhysicalMaterial({
    map: stone.map,
    normalMap: stone.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: stone.roughnessMap,
    roughness: 0.9,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.46, 24), stoneMat);
  base.position.y = 0.23;
  base.castShadow = true;
  base.receiveShadow = true;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.24, 0.04, 28), stoneMat);
  top.position.y = 0.48;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(base, top);
  addContactShadow(g, textures.createContactShadow(), 0.58, 0.58, 0, 0, 0.008, 0.62);
  return g;
}

/** Builds a pair of sculpted ribbed bronze/ceramic decorative vases. */
export function buildVaseCluster(textures: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const bronzeMat = new THREE.MeshPhysicalMaterial({
    color: '#785630',
    metalness: 0.78,
    roughness: 0.28,
    clearcoat: 0.25,
  });
  const tall = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(0.042, 0.004),
        new THREE.Vector2(0.068, 0.12),
        new THREE.Vector2(0.064, 0.24),
        new THREE.Vector2(0.045, 0.31),
        new THREE.Vector2(0.036, 0.32),
      ],
      20,
    ),
    bronzeMat,
  );
  tall.position.set(-0.04, 0, -0.02);
  tall.castShadow = true;

  const round = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(0.045, 0.004),
        new THREE.Vector2(0.072, 0.065),
        new THREE.Vector2(0.062, 0.13),
        new THREE.Vector2(0.034, 0.15),
      ],
      20,
    ),
    bronzeMat,
  );
  round.position.set(0.07, 0, 0.06);
  round.castShadow = true;
  g.add(tall, round);
  addContactShadow(g, textures.createContactShadow(), 0.28, 0.28, 0.01, 0.02, 0.003, 0.45);
  return g;
}

/** Public factory so users can add new realistic furniture/decor items at runtime. */
export function createAddableItem(
  textures: TextureLibrary,
  warmGlow: THREE.MeshStandardMaterial,
  kind: AddableItemKind,
): { object: THREE.Group; label: string } {
  switch (kind) {
    case 'armchair':
      return { object: buildAccentArmchair(textures), label: 'صندلی تک‌نفره' };
    case 'pouf':
      return { object: buildLeatherPouf(textures), label: 'پوف چرمی' };
    case 'plant':
      return { object: buildIndoorPlant(textures, 0.96), label: 'گلدان طبیعی' };
    case 'side-table':
      return { object: buildSideTable(textures), label: 'میز کنارمبلی' };
    case 'floor-lamp':
      return { object: buildFloorLamp(warmGlow, textures), label: 'آباژور ایستاده' };
    case 'vase-cluster':
      return { object: buildVaseCluster(textures), label: 'گلدان دکوراتیو' };
  }
}

export function buildSofa(
  textures: TextureLibrary,
  style: SofaStyleId,
  colorId: SofaColorId,
): THREE.Group {
  const g = new THREE.Group();
  const fabSpec = getSofaFabricSpec(colorId);
  const fabTex = textures.createFabricSet(fabSpec.kind, fabSpec.color, 4, 4);

  const fabricMat = new THREE.MeshPhysicalMaterial({
    map: fabTex.map,
    normalMap: fabTex.normalMap,
    normalScale: new THREE.Vector2(fabSpec.kind === 'boucle' ? 0.9 : 0.6, fabSpec.kind === 'boucle' ? 0.9 : 0.6),
    roughnessMap: fabTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    sheen: fabSpec.sheen,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(fabSpec.color).lerp(new THREE.Color('#ffffff'), 0.25),
    clearcoat: fabSpec.clearcoat ?? 0,
    clearcoatRoughness: 0.38,
  });

  // Contrasting dark charcoal base shell (echoes the architectural dual-material sofa in reference!)
  const plinthTex = textures.createFabricSet('linen', '#2f2d2c', 4, 2);
  const plinthMat = new THREE.MeshPhysicalMaterial({
    map: plinthTex.map,
    normalMap: plinthTex.normalMap,
    roughness: 0.9,
    sheen: 0.22,
  });

  const pilTex1 = textures.createFabricSet('linen', colorId === 'boucle-cream' ? '#b89f83' : '#dad2c4', 4, 4);
  const pillowMat1 = new THREE.MeshPhysicalMaterial({
    map: pilTex1.map,
    normalMap: pilTex1.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.94,
    sheen: 0.45,
  });

  const pilTex2 = textures.createFabricSet(
    'velvet',
    colorId === 'emerald-velvet' || colorId === 'navy-velvet' ? '#bfa072' : '#403d3a',
    4,
    4,
  );
  const pillowMat2 = new THREE.MeshPhysicalMaterial({
    map: pilTex2.map,
    normalMap: pilTex2.normalMap,
    roughness: 0.88,
    sheen: 0.85,
  });

  const oakPair = textures.createWoodPair('#a88054', '#6d4d2c');
  const oakMat = new THREE.MeshStandardMaterial({
    map: oakPair.map,
    normalMap: oakPair.normalMap,
    roughnessMap: oakPair.roughnessMap,
    roughness: 0.9,
  });
  const walnutPair = textures.createWoodPair('#563a26', '#2e1d12');
  const walnutMat = new THREE.MeshStandardMaterial({
    map: walnutPair.map,
    normalMap: walnutPair.normalMap,
    roughnessMap: walnutPair.roughnessMap,
    roughness: 0.85,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: '#c9a359',
    metalness: 0.92,
    roughness: 0.22,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#1e2022',
    metalness: 0.78,
    roughness: 0.30,
  });

  const addPillow = (x: number, y: number, z: number, rz: number, ry: number, mat: THREE.Material, scale = 1) => {
    const p = new THREE.Mesh(createPlumpPillowGeometry(0.42 * scale, 0.40 * scale, 0.16 * scale), mat);
    p.position.set(x, y, z);
    p.rotation.set(-0.34, ry, rz);
    p.castShadow = true;
    p.receiveShadow = true;
    g.add(p);
  };

  const shadowTex = textures.createRectContactShadow();

  // Sofa local space: faces +Z, width along X (~2.45m), pivot y=0 flush on rug/floor
  if (style === 'modern-l') {
    const len = 2.48;
    // Recessed dark shadow feet
    for (const lx of [-1.08, -0.22, 0.56, 1.12]) {
      for (const lz of [-0.36, 0.36]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.075, 10), darkMetalMat);
        leg.position.set(lx, 0.0375, lz);
        g.add(leg);
      }
    }

    // Dual-tone architectural upholstered plinth shell (dark espresso outer base)
    const deck = new THREE.Mesh(new RoundedBoxGeometry(len, 0.16, 0.94, 4, 0.03), plinthMat);
    deck.position.set(0, 0.15, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);

    // Channeled vertical-ribbed deep modular seat cushions (4 plush rounded segments!)
    const segW = 0.52;
    for (let i = 0; i < 3; i++) {
      const cx = -0.82 + i * (segW + 0.02);
      // Primary seat block
      const baseSeat = new THREE.Mesh(new RoundedBoxGeometry(segW, 0.17, 0.80, 5, 0.045), fabricMat);
      baseSeat.position.set(cx, 0.30, 0.06);
      baseSeat.castShadow = true;
      baseSeat.receiveShadow = true;
      g.add(baseSeat);
      // 3 subtle stitched channel ribs across cushion top
      for (let r = -1; r <= 1; r++) {
        const rib = new THREE.Mesh(
          new RoundedBoxGeometry(segW / 3 - 0.01, 0.055, 0.78, 4, 0.022),
          fabricMat,
        );
        rib.position.set(cx + r * (segW / 3), 0.375, 0.06);
        rib.castShadow = true;
        rib.receiveShadow = true;
        g.add(rib);
      }
    }

    // Integrated open walnut tray side-table between main section and chaise (matches reference!)
    const trayBox = new THREE.Group();
    trayBox.position.set(0.62, 0.22, 0.02);
    const tTop = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.03, 0.86, 3, 0.008), walnutMat);
    tTop.position.y = 0.12;
    const tBot = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.03, 0.86, 3, 0.008), walnutMat);
    tBot.position.y = -0.06;
    const tBack = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.18, 0.03), walnutMat);
    tBack.position.set(0, 0.03, -0.40);
    trayBox.add(tTop, tBot, tBack);
    g.add(trayBox);

    // Right chaise lounge module with rounded channel tufting
    const chaiseDeck = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.16, 1.56, 4, 0.03), plinthMat);
    chaiseDeck.position.set(0.96, 0.15, 0.34);
    chaiseDeck.castShadow = true;
    chaiseDeck.receiveShadow = true;
    g.add(chaiseDeck);
    for (let j = 0; j < 2; j++) {
      const cSeg = new THREE.Mesh(new RoundedBoxGeometry(0.39, 0.19, 1.48, 5, 0.05), fabricMat);
      cSeg.position.set(0.76 + j * 0.40, 0.30, 0.36);
      cSeg.castShadow = true;
      cSeg.receiveShadow = true;
      g.add(cSeg);
    }

    // Low architectural rounded backrest shell + channeled upright cushions
    const backShell = new THREE.Mesh(new RoundedBoxGeometry(len + 0.14, 0.56, 0.20, 4, 0.035), plinthMat);
    backShell.position.set(0.08, 0.45, -0.39);
    backShell.castShadow = true;
    backShell.receiveShadow = true;
    g.add(backShell);

    for (let i = 0; i < 4; i++) {
      const bc = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.42, 0.20, 5, 0.05), fabricMat);
      bc.position.set(-0.82 + i * 0.58, 0.56, -0.26);
      bc.rotation.x = -0.14;
      bc.castShadow = true;
      bc.receiveShadow = true;
      g.add(bc);
    }

    // Wide beveled architectural arms
    const armL = new THREE.Mesh(new RoundedBoxGeometry(0.20, 0.44, 0.94, 5, 0.045), fabricMat);
    armL.position.set(-len / 2 + 0.06, 0.39, 0.0);
    armL.castShadow = true;
    armL.receiveShadow = true;
    g.add(armL);

    const armR = new THREE.Mesh(new RoundedBoxGeometry(0.20, 0.44, 0.94, 5, 0.045), fabricMat);
    armR.position.set(1.30, 0.39, -0.02);
    armR.castShadow = true;
    armR.receiveShadow = true;
    g.add(armR);

    // Sculpted plump editorial throw pillows
    addPillow(-0.88, 0.57, -0.07, 0.22, 0.36, pillowMat1, 1.05);
    addPillow(-0.56, 0.55, -0.02, -0.12, 0.14, pillowMat2, 0.92);
    addPillow(0.18, 0.56, -0.06, 0.15, -0.22, pillowMat1, 0.98);
    addPillow(0.98, 0.57, -0.05, -0.22, -0.34, pillowMat2, 1.0);
    addPillow(1.12, 0.54, 0.05, 0.14, -0.45, pillowMat1, 0.85);

    addContactShadow(g, shadowTex, 3.25, 2.15, 0.08, 0.26, 0.008, 0.72);
  } else if (style === 'chesterfield') {
    const len = 2.38;
    for (const lx of [-1.04, 1.04]) {
      for (const lz of [-0.36, 0.36]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.02, 0.13, 12), walnutMat);
        leg.position.set(lx, 0.065, lz);
        g.add(leg);
      }
    }
    const base = new THREE.Mesh(new RoundedBoxGeometry(len, 0.24, 0.9, 4, 0.035), fabricMat);
    base.position.set(0, 0.24, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    for (const s of [-1, 1]) {
      const armBody = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.42, 0.9, 4, 0.04), fabricMat);
      armBody.position.set(s * (len / 2 - 0.1), 0.48, 0);
      armBody.castShadow = true;
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.9, 20), fabricMat);
      roll.rotation.x = Math.PI / 2;
      roll.position.set(s * (len / 2 - 0.04), 0.69, 0);
      roll.castShadow = true;
      g.add(armBody, roll);
    }

    const back = new THREE.Mesh(new RoundedBoxGeometry(len - 0.16, 0.56, 0.22, 4, 0.04), fabricMat);
    back.position.set(0, 0.56, -0.34);
    back.castShadow = true;
    const backRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, len - 0.14, 20), fabricMat);
    backRoll.rotation.z = Math.PI / 2;
    backRoll.position.set(0, 0.80, -0.34);
    backRoll.castShadow = true;
    g.add(back, backRoll);

    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 7; col++) {
        const bx = -0.86 + col * 0.285 + (row % 2) * 0.12;
        if (Math.abs(bx) > 0.95) continue;
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), darkMetalMat);
        btn.position.set(bx, 0.53 + row * 0.17, -0.225);
        g.add(btn);
      }
    }

    for (let i = 0; i < 3; i++) {
      const seat = new THREE.Mesh(new RoundedBoxGeometry(0.65, 0.15, 0.72, 5, 0.045), fabricMat);
      seat.position.set(-0.66 + i * 0.66, 0.42, 0.06);
      seat.castShadow = true;
      seat.receiveShadow = true;
      g.add(seat);
    }
    addPillow(-0.82, 0.60, -0.05, 0.15, 0.25, pillowMat2);
    addPillow(0.82, 0.60, -0.05, -0.15, -0.25, pillowMat2);
    addContactShadow(g, shadowTex, 2.95, 1.38, 0, 0, 0.008, 0.68);
  } else if (style === 'boucle-curved') {
    const segCount = 5;
    for (let i = 0; i < segCount; i++) {
      const t = i / (segCount - 1) - 0.5;
      const x = t * 2.02;
      const zCurve = Math.abs(t) * Math.abs(t) * 0.75;
      const rot = -t * 0.42;
      const seg = new THREE.Group();
      seg.position.set(x, 0, zCurve - 0.1);
      seg.rotation.y = rot;

      const basePuff = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.34, 24), fabricMat);
      basePuff.scale.set(1.0, 1.0, 1.38);
      basePuff.position.y = 0.20;
      basePuff.castShadow = true;
      const seatTop = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), fabricMat);
      seatTop.scale.set(1.02, 0.32, 1.36);
      seatTop.position.y = 0.37;
      seatTop.castShadow = true;
      const backPuff = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.28, 10, 18), fabricMat);
      backPuff.position.set(0, 0.58, -0.32);
      backPuff.rotation.x = -0.18;
      backPuff.castShadow = true;
      seg.add(basePuff, seatTop, backPuff);
      g.add(seg);
    }
    addPillow(-0.72, 0.58, 0.04, 0.14, 0.28, pillowMat1);
    addPillow(0.72, 0.58, 0.04, -0.14, -0.28, pillowMat1);
    addContactShadow(g, shadowTex, 3.05, 1.48, 0, 0.08, 0.008, 0.65);
  } else if (style === 'neoclassical') {
    const len = 2.34;
    const apron = new THREE.Mesh(new RoundedBoxGeometry(len, 0.085, 0.86, 3, 0.015), walnutMat);
    apron.position.y = 0.20;
    apron.castShadow = true;
    g.add(apron);

    for (const lx of [-1.06, 1.06]) {
      for (const lz of [-0.36, 0.36]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.017, 0.18, 12), walnutMat);
        leg.position.set(lx, 0.09, lz);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.016, 0.05, 12), brassMat);
        cap.position.set(lx, 0.025, lz);
        g.add(leg, cap);
      }
    }

    const seatDeck = new THREE.Mesh(new RoundedBoxGeometry(len - 0.08, 0.14, 0.80, 4, 0.03), fabricMat);
    seatDeck.position.set(0, 0.31, 0.01);
    g.add(seatDeck);

    const woodBackTop = new THREE.Mesh(new RoundedBoxGeometry(len - 0.04, 0.055, 0.075, 3, 0.012), walnutMat);
    woodBackTop.position.set(0, 0.87, -0.37);
    g.add(woodBackTop);
    const back = new THREE.Mesh(new RoundedBoxGeometry(len - 0.12, 0.56, 0.16, 4, 0.04), fabricMat);
    back.position.set(0, 0.59, -0.33);
    back.castShadow = true;
    g.add(back);

    for (const s of [-1, 1]) {
      const armRail = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.055, 0.82, 3, 0.012), walnutMat);
      armRail.position.set(s * (len / 2 - 0.06), 0.62, 0);
      const armPost = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.42, 10), walnutMat);
      armPost.position.set(s * (len / 2 - 0.06), 0.42, 0.36);
      const sidePad = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.34, 0.72, 4, 0.03), fabricMat);
      sidePad.position.set(s * (len / 2 - 0.09), 0.44, -0.02);
      g.add(armRail, armPost, sidePad);
    }

    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.13, 0.70, 5, 0.04), fabricMat);
      c.position.set(-0.69 + i * 0.69, 0.42, 0.05);
      c.castShadow = true;
      g.add(c);
    }
    addPillow(-0.84, 0.60, -0.06, 0.14, 0.25, pillowMat2);
    addPillow(0.84, 0.60, -0.06, -0.14, -0.25, pillowMat2);
    addContactShadow(g, shadowTex, 2.85, 1.35, 0, 0, 0.008, 0.64);
  } else {
    const len = 2.28;
    const oakRail = new THREE.Mesh(new RoundedBoxGeometry(len, 0.075, 0.82, 3, 0.014), oakMat);
    oakRail.position.y = 0.21;
    oakRail.castShadow = true;
    g.add(oakRail);

    for (const lx of [-1.02, 1.02]) {
      for (const lz of [-0.32, 0.32]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.014, 0.22, 10), oakMat);
        leg.position.set(lx, 0.105, lz);
        leg.rotation.z = lx > 0 ? -0.16 : 0.16;
        leg.rotation.x = lz > 0 ? 0.14 : -0.14;
        g.add(leg);
      }
    }

    const base = new THREE.Mesh(new RoundedBoxGeometry(len - 0.1, 0.12, 0.78, 4, 0.03), fabricMat);
    base.position.set(0, 0.30, 0);
    g.add(base);

    for (let i = 0; i < 3; i++) {
      const seat = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.14, 0.72, 5, 0.042), fabricMat);
      seat.position.set(-0.69 + i * 0.69, 0.41, 0.03);
      seat.castShadow = true;
      g.add(seat);
      const back = new THREE.Mesh(new RoundedBoxGeometry(0.67, 0.42, 0.17, 5, 0.042), fabricMat);
      back.position.set(-0.69 + i * 0.69, 0.64, -0.25);
      back.rotation.x = -0.18;
      back.castShadow = true;
      g.add(back);
    }

    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.36, 0.78, 4, 0.03), fabricMat);
      arm.position.set(s * (len / 2 - 0.05), 0.44, 0);
      arm.castShadow = true;
      const woodCap = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.028, 0.8, 3, 0.008), oakMat);
      woodCap.position.set(s * (len / 2 - 0.05), 0.63, 0);
      g.add(arm, woodCap);
    }

    addPillow(-0.84, 0.60, -0.04, 0.14, 0.25, pillowMat1);
    addPillow(0.84, 0.60, -0.04, -0.14, -0.25, pillowMat2);
    addContactShadow(g, shadowTex, 2.8, 1.28, 0, 0, 0.008, 0.62);
  }

  return g;
}

export function buildStaticFurniture(
  textures: TextureLibrary,
  faucetStyle: FaucetStyleId,
  faucetFinish: FaucetFinishId,
): FurnitureRefs {
  const staticGroup = new THREE.Group();
  const sofaContainer = new THREE.Group();
  const bathFaucetMount = new THREE.Group();
  const lampBulbs: THREE.MeshStandardMaterial[] = [];
  const editableItems: EditableItemEntry[] = [];

  const registerEditable = (id: string, label: string, object: THREE.Object3D, removable = false) => {
    object.userData.editableId = id;
    object.userData.editableLabel = label;
    object.userData.editableBaseY = object.position.y;
    editableItems.push({ id, label, object, removable });
  };

  const shadowTex = textures.createContactShadow();
  const rectShadowTex = textures.createRectContactShadow();

  const walnutPhoto = textures.createWalnutPhotoSet(1.5, 1.5);
  const walnutMat = new THREE.MeshStandardMaterial({
    map: walnutPhoto.map,
    color: '#9e7c5d',
    normalMap: walnutPhoto.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: walnutPhoto.roughnessMap,
    roughness: 0.72,
  });
  const oakPair = textures.createWoodPair('#b48a5b', '#7a5832');
  const oakMat = new THREE.MeshStandardMaterial({
    map: oakPair.map,
    normalMap: oakPair.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: oakPair.roughnessMap,
    roughness: 0.88,
  });
  const emperador = textures.createEmperadorMarbleSet();
  const emperadorMat = new THREE.MeshPhysicalMaterial({
    map: emperador.map,
    normalMap: emperador.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: emperador.roughnessMap,
    roughness: 0.88,
    clearcoat: 0.42,
    clearcoatRoughness: 0.24,
  });
  const calacatta = textures.createCountertop('calacatta');
  const marbleMat = new THREE.MeshPhysicalMaterial({
    map: calacatta.map,
    normalMap: calacatta.normalMap,
    roughnessMap: calacatta.roughnessMap,
    roughness: 0.85,
    clearcoat: 0.5,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: '#c9a359',
    metalness: 0.92,
    roughness: 0.22,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: '#1e2022',
    metalness: 0.78,
    roughness: 0.30,
  });
  const warmGlow = new THREE.MeshStandardMaterial({
    color: '#fff1d1',
    emissive: '#ffcf80',
    emissiveIntensity: 1.5,
    roughness: 0.35,
  });
  lampBulbs.push(warmGlow);

  // ==================== LIVING ROOM (پذیرایی: x=0..3.4, y=0..6.06) ====================
  const modelMounts: FurnitureRefs['modelMounts'] = {};

  // 1) Woven warm oatmeal wool area rug using real CC0 Poly Haven fabric_pattern_07 PBR maps + stitched binding border
  const rugWeave = textures.createFabricWeavePhotoMaps(10, 15);
  const rug = new THREE.Mesh(
    new RoundedBoxGeometry(2.65, 0.016, 4.05, 2, 0.005),
    new THREE.MeshPhysicalMaterial({
      color: '#a89f92',
      normalMap: rugWeave.normalMap,
      normalScale: new THREE.Vector2(1.55, 1.55),
      roughnessMap: rugWeave.roughnessMap,
      aoMap: rugWeave.aoMap,
      aoMapIntensity: 0.55,
      roughness: 0.96,
      metalness: 0.0,
      sheen: 0.52,
      sheenRoughness: 0.88,
      sheenColor: new THREE.Color('#dbd1c2'),
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  rug.name = 'LivingRoom_Rug';
  rug.userData.exportRole = 'LivingRoom_Rug';
  rug.position.set(toWorldX(1.78), 0.008, toWorldZ(3.25));
  rug.receiveShadow = true;
  staticGroup.add(rug);

  const rugBindMat = new THREE.MeshStandardMaterial({ color: '#7d7468', roughness: 0.95, metalness: 0.0 });
  const rugGroupBorder = new THREE.Group();
  rugGroupBorder.position.copy(rug.position);
  for (const sx of [-1.305, 1.305]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.017, 4.04), rugBindMat);
    b.position.set(sx, 0, 0);
    b.receiveShadow = true;
    rugGroupBorder.add(b);
  }
  for (const sz of [-2.005, 2.005]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.017, 0.036), rugBindMat);
    b.position.set(0, 0, sz);
    b.receiveShadow = true;
    rugGroupBorder.add(b);
  }
  staticGroup.add(rugGroupBorder);
  registerEditable('rug', 'فرش پذیرایی', rug, false);

  // 2) Hero real GLB sofa anchor positioned along West window wall facing East TV wall
  sofaContainer.name = 'LivingRoom_Sofa';
  sofaContainer.userData.exportRole = 'LivingRoom_Sofa';
  sofaContainer.position.set(toWorldX(0.92), 0.014, toWorldZ(3.72));
  sofaContainer.rotation.y = Math.PI / 2;
  staticGroup.add(sofaContainer);
  registerEditable('sofa', 'مبل پذیرایی', sofaContainer, false);

  // 3) Real GLTF stone & oak modern coffee table container (modern_coffee_table_01)
  const ct = new THREE.Group();
  ct.name = 'LivingRoom_Table';
  ct.userData.exportRole = 'LivingRoom_Table';
  ct.position.set(toWorldX(2.04), 0.014, toWorldZ(3.40));
  ct.rotation.y = Math.PI / 2;
  staticGroup.add(ct);
  registerEditable('coffee-table', 'میز جلو مبلی', ct, false);
  modelMounts.coffeeTable = ct;

  // 4) Real GLTF mid-century bent-walnut & tufted-leather swivel lounge chair (mid_century_lounge_chair)
  const loungeChair = new THREE.Group();
  loungeChair.name = 'LivingRoom_LoungeChair';
  loungeChair.userData.exportRole = 'LivingRoom_LoungeChair';
  loungeChair.position.set(toWorldX(1.48), 0.014, toWorldZ(1.64));
  loungeChair.rotation.y = 1.68;
  staticGroup.add(loungeChair);
  registerEditable('lounge-chair', 'صندلی گردان چرمی', loungeChair, true);
  modelMounts.loungeChair = loungeChair;

  // 5) Real GLTF stitched dark espresso leather ottoman poufs (Ottoman_01)
  const pouf1 = new THREE.Group();
  pouf1.name = 'LivingRoom_Ottoman_1';
  pouf1.userData.exportRole = 'LivingRoom_Ottoman_1';
  pouf1.position.set(toWorldX(2.58), 0.014, toWorldZ(2.28));
  pouf1.rotation.y = -0.35;
  staticGroup.add(pouf1);
  registerEditable('pouf-1', 'پوف چرمی ۱', pouf1, true);
  modelMounts.pouf1 = pouf1;

  const pouf2 = new THREE.Group();
  pouf2.name = 'LivingRoom_Ottoman_2';
  pouf2.userData.exportRole = 'LivingRoom_Ottoman_2';
  pouf2.position.set(toWorldX(2.58), 0.014, toWorldZ(1.56));
  pouf2.rotation.y = -0.18;
  staticGroup.add(pouf2);
  registerEditable('pouf-2', 'پوف چرمی ۲', pouf2, true);
  modelMounts.pouf2 = pouf2;

  // 6) Architectural TV slat wall + REAL GLTF fluted tambour walnut TV console (modern_wooden_cabinet)
  const tvGroup = new THREE.Group();
  tvGroup.position.set(toWorldX(3.31), 0, toWorldZ(4.15));
  tvGroup.rotation.y = -Math.PI / 2;

  for (let i = 0; i < 24; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.044, 2.80, 0.032), walnutMat);
    slat.position.set(-1.02 + i * 0.089, 1.44, 0);
    slat.receiveShadow = true;
    slat.castShadow = true;
    tvGroup.add(slat);
  }
  // Subtle warm LED wall-wash cove bar behind TV plate
  const tvPlate = new THREE.Mesh(new THREE.BoxGeometry(1.82, 1.38, 0.045), emperadorMat);
  tvPlate.position.set(0, 1.56, 0.025);
  tvPlate.receiveShadow = true;
  tvGroup.add(tvPlate);

  const tvFrame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.85, 0.032), darkMetal);
  tvFrame.position.set(0, 1.54, 0.075);
  tvFrame.castShadow = true;
  const tvScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.43, 0.80),
    new THREE.MeshBasicMaterial({ map: textures.createArtCanvas('tv-scene') }),
  );
  tvScreen.position.set(0, 1.54, 0.093);
  tvGroup.add(tvFrame, tvScreen);
  tvGroup.name = 'LivingRoom_TV_Wall';
  tvGroup.userData.exportRole = 'LivingRoom_TV_Wall';
  staticGroup.add(tvGroup);

  const tvConsole = new THREE.Group();
  tvConsole.name = 'LivingRoom_TV_Console';
  tvConsole.userData.exportRole = 'LivingRoom_TV_Console';
  tvConsole.position.set(toWorldX(3.04), 0, toWorldZ(4.15));
  tvConsole.rotation.y = -Math.PI / 2;
  staticGroup.add(tvConsole);
  registerEditable('tv-console', 'کنسول تلویزیون گردویی', tvConsole, false);
  modelMounts.tvConsole = tvConsole;

  // 7) Real GLTF solid oak side table next to sofa (side_table_01)
  const sofaSideTable = new THREE.Group();
  sofaSideTable.name = 'LivingRoom_SideTable';
  sofaSideTable.userData.exportRole = 'LivingRoom_SideTable';
  sofaSideTable.position.set(toWorldX(0.68), 0.014, toWorldZ(1.94));
  staticGroup.add(sofaSideTable);
  registerEditable('side-table-living', 'میز کنارمبلی', sofaSideTable, true);
  modelMounts.sideTable = sofaSideTable;

  // 8) Real GLTF leather & oak accent armchair (modern_arm_chair_01) angled toward coffee table & sofa
  const accentLeatherChair = new THREE.Group();
  accentLeatherChair.name = 'LivingRoom_Armchair';
  accentLeatherChair.userData.exportRole = 'LivingRoom_Armchair';
  accentLeatherChair.position.set(toWorldX(2.04), 0.014, toWorldZ(4.78));
  accentLeatherChair.rotation.y = 1.22;
  staticGroup.add(accentLeatherChair);
  registerEditable('armchair-leather', 'صندلی چرمی بلوطی', accentLeatherChair, true);
  modelMounts.armchairLeather = accentLeatherChair;

  // 9) Framed monochrome architectural gallery art on living room North wall
  const addArt = (
    wx: number,
    wy: number,
    wz: number,
    rotY: number,
    w: number,
    h: number,
    variant: 'abstract-warm' | 'botanical' | 'mono-arch',
  ) => {
    const ag = new THREE.Group();
    ag.position.set(wx, wy, wz);
    ag.rotation.y = rotY;
    const frame = new THREE.Mesh(new RoundedBoxGeometry(w + 0.05, h + 0.05, 0.036, 2, 0.006), darkMetal);
    frame.castShadow = true;
    const canvas = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: textures.createArtCanvas(variant), roughness: 0.72 }),
    );
    canvas.position.z = 0.02;
    ag.add(frame, canvas);
    ag.name = `Art_${variant}`;
    ag.userData.exportRole = variant === 'botanical' ? (wx < -2 ? 'Bedroom_Art' : 'Hallway_Furniture') : variant === 'mono-arch' ? 'LivingRoom_Art' : 'Hallway_Furniture';
    staticGroup.add(ag);
  };

  // Living room real CC0 framed oil painting (hanging_picture_frame_02)
  const pictureMount = new THREE.Group();
  pictureMount.name = 'LivingRoom_FramedArt';
  pictureMount.userData.exportRole = 'LivingRoom_Art';
  pictureMount.position.set(toWorldX(1.36), 1.32, toWorldZ(5.96));
  staticGroup.add(pictureMount);
  modelMounts.pictureFrame = pictureMount;

  // Placeholder mount hooks populated from coffee table & TV console bounds inside InteriorEngine
  const booksAnchor = new THREE.Group();
  booksAnchor.name = 'LivingRoom_CoffeeBooks';
  modelMounts.coffeeBooks = booksAnchor;
  ct.add(booksAnchor);

  const candlesAnchor = new THREE.Group();
  candlesAnchor.name = 'LivingRoom_ConsoleCandles';
  modelMounts.consoleCandles = candlesAnchor;
  tvConsole.add(candlesAnchor);

  // 10) Real photogrammetry indoor plants (potted_plant_01 & potted_plant_02)
  const plantLiving = new THREE.Group();
  plantLiving.name = 'LivingRoom_Plant';
  plantLiving.userData.exportRole = 'LivingRoom_Plant';
  plantLiving.position.set(toWorldX(0.56), 0, toWorldZ(5.42));
  staticGroup.add(plantLiving);
  registerEditable('plant-living', 'گلدان پذیرایی', plantLiving, true);
  modelMounts.plantLiving = plantLiving;

  const plantCorner = new THREE.Group();
  plantCorner.name = 'Hallway_Plant';
  plantCorner.userData.exportRole = 'Hallway_Furniture';
  plantCorner.position.set(toWorldX(4.22), 0, toWorldZ(0.62));
  staticGroup.add(plantCorner);
  registerEditable('plant-hall', 'گلدان راهرو', plantCorner, true);
  modelMounts.plantHall = plantCorner;

  // 11) Minimalist matte-black architectural standing floor lamp beside sofa
  const floorLamp = buildFloorLamp(warmGlow, textures);
  floorLamp.name = 'LivingRoom_FloorLamp';
  floorLamp.userData.exportRole = 'Lighting_Objects';
  floorLamp.position.set(toWorldX(0.54), 0, toWorldZ(1.48));
  floorLamp.rotation.y = -0.35;
  staticGroup.add(floorLamp);
  registerEditable('floor-lamp', 'آباژور ایستاده', floorLamp, true);

  // ==================== BEDROOM (اتاق: x=0..3.4, y=6.06..8.50) ====================
  const bed = new THREE.Group();
  bed.position.set(toWorldX(1.06), 0, toWorldZ(7.28));
  bed.rotation.y = Math.PI / 2;

  const bedFab = textures.createFabricSet('linen', '#cdc4b6', 2, 2);
  const bedFrame = new THREE.Mesh(
    new RoundedBoxGeometry(1.62, 0.24, 2.02, 4, 0.03),
    new THREE.MeshPhysicalMaterial({
      map: bedFab.map,
      normalMap: bedFab.normalMap,
      normalScale: new THREE.Vector2(0.14, 0.14),
      roughness: 0.94,
      sheen: 0.28,
    }),
  );
  bedFrame.position.y = 0.16;
  bedFrame.castShadow = true;
  bedFrame.receiveShadow = true;

  const hbFab = textures.createFabricSet('boucle', '#a89a87', 3, 2);
  const headboard = new THREE.Mesh(
    new RoundedBoxGeometry(1.78, 1.12, 0.14, 4, 0.035),
    new THREE.MeshPhysicalMaterial({
      map: hbFab.map,
      normalMap: hbFab.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughness: 0.96,
      sheen: 0.42,
    }),
  );
  headboard.position.set(0, 0.62, -0.96);
  headboard.castShadow = true;
  headboard.receiveShadow = true;

  const mattress = new THREE.Mesh(
    new RoundedBoxGeometry(1.52, 0.24, 1.92, 4, 0.04),
    new THREE.MeshStandardMaterial({ color: '#ece9e2', roughness: 0.94 }),
  );
  mattress.position.y = 0.40;
  mattress.castShadow = true;

  const duvetFab = textures.createFabricSet('linen', '#d8d0c4', 2, 2);
  const duvet = new THREE.Mesh(
    new RoundedBoxGeometry(1.58, 0.18, 1.38, 5, 0.055),
    new THREE.MeshPhysicalMaterial({
      map: duvetFab.map,
      normalMap: duvetFab.normalMap,
      normalScale: new THREE.Vector2(0.12, 0.12),
      roughness: 0.95,
      sheen: 0.28,
    }),
  );
  duvet.position.set(0, 0.47, 0.28);
  duvet.castShadow = true;
  duvet.receiveShadow = true;

  const throwFab = textures.createFabricSet('velvet', '#586657', 2, 1);
  const throwBlanket = new THREE.Mesh(
    new RoundedBoxGeometry(1.62, 0.08, 0.46, 4, 0.03),
    new THREE.MeshPhysicalMaterial({
      map: throwFab.map,
      normalMap: throwFab.normalMap,
      normalScale: new THREE.Vector2(0.14, 0.14),
      roughness: 0.90,
      sheen: 0.72,
    }),
  );
  throwBlanket.position.set(0, 0.55, 0.68);
  throwBlanket.castShadow = true;

  const bedPilMat = new THREE.MeshPhysicalMaterial({
    color: '#ebe7e0',
    normalMap: bedFab.normalMap,
    normalScale: new THREE.Vector2(0.10, 0.10),
    roughness: 0.94,
    sheen: 0.32,
  });
  for (const sx of [-0.38, 0.38]) {
    const pil = new THREE.Mesh(createPlumpPillowGeometry(0.64, 0.44, 0.18), bedPilMat);
    pil.position.set(sx, 0.60, -0.68);
    pil.rotation.x = -0.35;
    pil.castShadow = true;
    bed.add(pil);
  }
  bed.add(bedFrame, headboard, mattress, duvet, throwBlanket);
  addContactShadow(bed, rectShadowTex, 2.08, 2.42, 0, 0, 0.008, 0.68);
  bed.name = 'Bedroom_Bed';
  bed.userData.exportRole = 'Bedroom_Bed';
  staticGroup.add(bed);
  registerEditable('bed', 'تخت خواب', bed, false);

  // Real GLTF oak nightstand (side_table_01) + bedside lamp
  const nsGroup = new THREE.Group();
  nsGroup.name = 'Bedroom_Nightstand';
  nsGroup.userData.exportRole = 'Bedroom_Nightstand';
  nsGroup.position.set(toWorldX(0.32), 0, toWorldZ(6.34));
  staticGroup.add(nsGroup);
  modelMounts.nightstand = nsGroup;
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.16, 16), brassMat);
  lampBase.name = 'Bedroom_LampBase';
  lampBase.userData.exportRole = 'Lighting_Objects';
  lampBase.position.set(toWorldX(0.32), 0.60, toWorldZ(6.34));
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.135, 0.17, 18), warmGlow);
  lampShade.name = 'Bedroom_LampShade';
  lampShade.userData.exportRole = 'Lighting_Objects';
  lampShade.position.set(toWorldX(0.32), 0.76, toWorldZ(6.34));
  staticGroup.add(lampBase, lampShade);

  // Real GLB luxury velvet accent chair in bedroom corner (SheenChair)
  const bedChair = new THREE.Group();
  bedChair.name = 'Bedroom_Chair';
  bedChair.userData.exportRole = 'Bedroom_Chair';
  bedChair.position.set(toWorldX(2.42), 0, toWorldZ(7.85));
  bedChair.rotation.y = Math.PI * 0.75;
  staticGroup.add(bedChair);
  registerEditable('bedroom-chair', 'صندلی اتاق خواب', bedChair, true);
  modelMounts.bedroomChair = bedChair;

  // Sliding-door wardrobe on Bedroom East wall
  const ward = new THREE.Group();
  ward.name = 'Bedroom_Wardrobe';
  ward.userData.exportRole = 'Bedroom_Wardrobe';
  ward.position.set(toWorldX(3.04), 0, toWorldZ(7.72));
  const wBody = new THREE.Mesh(
    new RoundedBoxGeometry(0.48, 2.48, 1.32, 2, 0.008),
    new THREE.MeshStandardMaterial({ color: '#ddd6ca', roughness: 0.48 }),
  );
  wBody.position.y = 1.24;
  wBody.castShadow = true;
  wBody.receiveShadow = true;
  ward.add(wBody);
  const wSplit = new THREE.Mesh(new THREE.BoxGeometry(0.02, 2.44, 0.018), darkMetal);
  wSplit.position.set(-0.245, 1.24, 0);
  ward.add(wSplit);
  for (const sz of [-0.08, 0.08]) {
    const wh = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.42, 0.016), brassMat);
    wh.position.set(-0.255, 1.18, sz);
    ward.add(wh);
  }
  staticGroup.add(ward);

  addArt(toWorldX(0.10), 1.66, toWorldZ(7.28), Math.PI / 2, 0.96, 0.62, 'botanical');

  // ==================== BATHROOM (سرویس بهداشتی: x=3.4..5.0, y=2.82..6.06) ====================
  // 1) Original shower enclosure GLB (/models/shower-enclosure.glb) is loaded untouched in InteriorEngine.ts.
  // 2) Refined architectural wall-hung porcelain toilet, beveled dual-flush plate, smooth vessel basin & real Reflector mirror.
  const porcelainMat = new THREE.MeshPhysicalMaterial({
    color: '#f5f3ee',
    roughness: 0.08,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const wc = new THREE.Group();
  wc.name = 'Bathroom_Toilet';
  wc.userData.exportRole = 'Bathroom_Toilet';
  wc.position.set(toWorldX(3.75), 0, toWorldZ(4.42));
  wc.rotation.y = Math.PI / 2;

  // Sculpted D-shaped wall-hung ceramic toilet bowl (smooth tapered underside + rounded lip)
  const bowlProfile = [
    new THREE.Vector2(0.001, 0.14),
    new THREE.Vector2(0.11, 0.15),
    new THREE.Vector2(0.155, 0.24),
    new THREE.Vector2(0.18, 0.36),
    new THREE.Vector2(0.186, 0.42),
    new THREE.Vector2(0.165, 0.43),
    new THREE.Vector2(0.001, 0.43),
  ];
  const wcBowl = new THREE.Mesh(new THREE.LatheGeometry(bowlProfile, 48), porcelainMat);
  wcBowl.scale.set(0.96, 1.0, 1.38);
  wcBowl.position.set(0, 0, 0.06);
  wcBowl.castShadow = true;
  wcBowl.receiveShadow = true;

  // Rear concealed cistern wall shroud connecting bowl cleanly into stone wall
  const wcShroud = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.28, 0.26, 4, 0.045), porcelainMat);
  wcShroud.position.set(0, 0.28, -0.14);
  wcShroud.castShadow = true;

  // Smooth sculpted oval soft-close seat & beveled ceramic lid matching bowl contour
  const seatGeo = new THREE.CylinderGeometry(0.184, 0.186, 0.016, 48);
  const wcSeat = new THREE.Mesh(seatGeo, porcelainMat);
  wcSeat.scale.set(0.96, 1.0, 1.38);
  wcSeat.position.set(0, 0.438, 0.06);

  const lidGeo = new THREE.CylinderGeometry(0.182, 0.186, 0.022, 48);
  const wcLid = new THREE.Mesh(lidGeo, porcelainMat);
  wcLid.scale.set(0.97, 1.0, 1.39);
  wcLid.position.set(0, 0.458, 0.06);
  wcLid.castShadow = true;
  wcLid.receiveShadow = true;

  // Sleek beveled dual-flush architectural wall plate (recessed shadow border + two brushed-brass buttons!)
  const plateOuter = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.16, 0.012, 3, 0.004), darkMetal);
  plateOuter.position.set(0, 0.96, -0.245);
  const plateInner = new THREE.Mesh(new RoundedBoxGeometry(0.228, 0.148, 0.012, 3, 0.003), brassMat);
  plateInner.position.set(0, 0.96, -0.24);
  const btnLarge = new THREE.Mesh(new RoundedBoxGeometry(0.088, 0.095, 0.008, 3, 0.003), darkMetal);
  btnLarge.position.set(-0.042, 0.96, -0.233);
  const btnLargeFace = new THREE.Mesh(new RoundedBoxGeometry(0.082, 0.089, 0.008, 3, 0.003), brassMat);
  btnLargeFace.position.set(-0.042, 0.96, -0.230);
  const btnSmall = new THREE.Mesh(new RoundedBoxGeometry(0.052, 0.095, 0.008, 3, 0.003), darkMetal);
  btnSmall.position.set(0.052, 0.96, -0.233);
  const btnSmallFace = new THREE.Mesh(new RoundedBoxGeometry(0.046, 0.089, 0.008, 3, 0.003), brassMat);
  btnSmallFace.position.set(0.052, 0.96, -0.230);

  wc.add(wcBowl, wcShroud, wcSeat, wcLid, plateOuter, plateInner, btnLarge, btnLargeFace, btnSmall, btnSmallFace);
  staticGroup.add(wc);

  const van = new THREE.Group();
  van.name = 'Bathroom_Vanity';
  van.userData.exportRole = 'Bathroom_Vanity';
  van.position.set(toWorldX(4.68), 0, toWorldZ(3.92));
  van.rotation.y = -Math.PI / 2;
  const vanCab = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.46, 0.46, 3, 0.008), walnutMat);
  vanCab.position.y = 0.62;
  vanCab.castShadow = true;
  vanCab.receiveShadow = true;
  const vanTop = new THREE.Mesh(new RoundedBoxGeometry(0.90, 0.04, 0.49, 3, 0.005), marbleMat);
  vanTop.position.y = 0.86;
  vanTop.receiveShadow = true;

  // High-segment (72) smooth ceramic vessel sink with continuous rounded porcelain rim arc & brass pop-up drain
  const rimPts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.112, 0.0),
    new THREE.Vector2(0.145, 0.016),
    new THREE.Vector2(0.172, 0.048),
    new THREE.Vector2(0.190, 0.090),
    new THREE.Vector2(0.195, 0.118),
  ];
  const rimCx = 0.184;
  const rimCy = 0.118;
  const rimR = 0.011;
  for (let i = 1; i <= 10; i++) {
    const a = (i / 10) * Math.PI;
    rimPts.push(new THREE.Vector2(rimCx + Math.cos(a) * rimR, rimCy + Math.sin(a) * rimR));
  }
  rimPts.push(
    new THREE.Vector2(0.168, 0.084),
    new THREE.Vector2(0.140, 0.042),
    new THREE.Vector2(0.098, 0.020),
    new THREE.Vector2(0.001, 0.016),
  );
  const basinGeo = new THREE.LatheGeometry(rimPts, 72);
  basinGeo.computeVertexNormals();
  const vessel = new THREE.Mesh(basinGeo, porcelainMat);
  vessel.position.set(0, 0.88, 0.04);
  vessel.castShadow = true;
  vessel.receiveShadow = true;

  const sinkDrain = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.006, 24), brassMat);
  sinkDrain.position.set(0, 0.896, 0.04);

  // Drawer reveal gap seam, brushed-brass bar pull & warm under-vanity LED wash strip
  const vanReveal = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.010, 0.014),
    new THREE.MeshStandardMaterial({ color: '#1b1815', roughness: 0.85 }),
  );
  vanReveal.position.set(0, 0.62, 0.228);
  const vanPull = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.012, 0.022), brassMat);
  vanPull.position.set(0, 0.72, 0.244);
  const vanLed = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.008, 0.024), warmGlow);
  vanLed.position.set(0, 0.388, 0.08);

  // Folded two-layer warm-linen hand towel & amber glass pump soap dispenser beside vessel sink
  const towelMat = new THREE.MeshPhysicalMaterial({
    color: '#e6dfd3',
    normalMap: rugWeave.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: rugWeave.roughnessMap,
    roughness: 0.95,
    sheen: 0.45,
    sheenColor: new THREE.Color('#f5f0e7'),
  });
  const towelBottom = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.024, 0.24, 3, 0.008), towelMat);
  towelBottom.position.set(-0.30, 0.892, 0.06);
  towelBottom.rotation.y = 0.08;
  towelBottom.castShadow = true;
  towelBottom.receiveShadow = true;
  const towelTop = new THREE.Mesh(new RoundedBoxGeometry(0.145, 0.022, 0.21, 3, 0.007), towelMat);
  towelTop.position.set(-0.30, 0.914, 0.055);
  towelTop.rotation.y = 0.14;
  towelTop.castShadow = true;

  const soapBottle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.030, 0.032, 0.122, 24),
    new THREE.MeshPhysicalMaterial({
      color: '#9c4b0e',
      roughness: 0.06,
      metalness: 0.0,
      ior: 1.52,
      reflectivity: 1.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      specularIntensity: 1.0,
      specularColor: new THREE.Color('#ffd9a8'),
      envMapIntensity: 2.2,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    }),
  );
  soapBottle.position.set(0.285, 0.941, -0.075);
  soapBottle.renderOrder = 2;
  soapBottle.castShadow = true;

  // Inner dark-honey liquid fill for realistic thick glass wall/base & amber depth without transmission pass
  const soapLiquid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0255, 0.027, 0.090, 24),
    new THREE.MeshPhysicalMaterial({
      color: '#4e2105',
      roughness: 0.22,
      metalness: 0.0,
      clearcoat: 0.5,
      clearcoatRoughness: 0.15,
      transparent: true,
      opacity: 0.78,
    }),
  );
  soapLiquid.position.set(0.285, 0.931, -0.075);
  soapLiquid.renderOrder = 1;

  const soapCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.018, 16), brassMat);
  soapCollar.position.set(0.285, 1.010, -0.075);
  const soapStem = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.028, 12), brassMat);
  soapStem.position.set(0.285, 1.030, -0.075);
  const soapSpout = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.007, 0.038), brassMat);
  soapSpout.position.set(0.285, 1.042, -0.057);

  // Real backlit bathroom mirror with brushed brass bevel frame + sharp 1024x1024 live Three.js Reflector!
  const mirrorHalo = new THREE.Mesh(new THREE.CircleGeometry(0.36, 64), warmGlow);
  mirrorHalo.position.set(0, 1.48, -0.212);
  const mirrorRim = new THREE.Mesh(new THREE.TorusGeometry(0.328, 0.012, 18, 72), brassMat);
  mirrorRim.position.set(0, 1.48, -0.195);
  const mirrorReflector = new Reflector(new THREE.CircleGeometry(0.322, 64), {
    clipBias: 0.003,
    textureWidth: 1024,
    textureHeight: 1024,
    color: 0xd0d6db,
  });
  mirrorReflector.position.set(0, 1.48, -0.196);
  mirrorReflector.userData.exportSkip = true;

  bathFaucetMount.position.set(0, 0.88, -0.16);
  bathFaucetMount.add(buildFaucet(faucetStyle, faucetFinish, 0.78));
  van.add(
    vanCab,
    vanTop,
    vanReveal,
    vanPull,
    vanLed,
    towelBottom,
    towelTop,
    soapLiquid,
    soapBottle,
    soapCollar,
    soapStem,
    soapSpout,
    vessel,
    sinkDrain,
    mirrorHalo,
    mirrorRim,
    mirrorReflector,
    bathFaucetMount,
  );
  staticGroup.add(van);

  // ==================== FIRST HALLWAY (راه رو اول: x=8.2..13.0, y=0..1.16) ====================
  const entryConsole = new THREE.Group();
  entryConsole.name = 'Hallway_EntryConsole';
  entryConsole.userData.exportRole = 'Hallway_Furniture';
  entryConsole.position.set(toWorldX(9.75), 0, toWorldZ(0.95));
  const ecTop = new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.04, 0.28, 3, 0.008), walnutMat);
  ecTop.position.y = 0.82;
  ecTop.castShadow = true;
  for (const sx of [-0.52, 0.52]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.82, 0.24), darkMetal);
    leg.position.set(sx, 0.41, 0);
    entryConsole.add(leg);
  }
  const eMirror = new THREE.Mesh(
    new THREE.CircleGeometry(0.28, 28),
    new THREE.MeshPhysicalMaterial({ color: '#dfe5ea', metalness: 0.95, roughness: 0.05 }),
  );
  eMirror.position.set(0, 1.38, -0.12);
  const eMirrorRim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.012, 8, 32), brassMat);
  eMirrorRim.position.set(0, 1.38, -0.12);
  entryConsole.add(ecTop, eMirror, eMirrorRim);
  staticGroup.add(entryConsole);

  const matMesh = new THREE.Mesh(
    new RoundedBoxGeometry(0.68, 0.014, 0.86, 2, 0.004),
    new THREE.MeshStandardMaterial({ color: '#5c554c', roughness: 0.96 }),
  );
  matMesh.name = 'Hallway_EntryMat';
  matMesh.userData.exportRole = 'House_Floor';
  matMesh.position.set(toWorldX(12.35), 0.008, toWorldZ(0.58));
  staticGroup.add(matMesh);

  const bench = new THREE.Group();
  bench.name = 'Hallway_EntryBench';
  bench.userData.exportRole = 'Hallway_Furniture';
  bench.position.set(toWorldX(11.3), 0, toWorldZ(0.88));
  const bPad = new THREE.Mesh(
    new RoundedBoxGeometry(0.82, 0.085, 0.30, 4, 0.025),
    new THREE.MeshPhysicalMaterial({ map: bedFab.map, normalMap: bedFab.normalMap, roughness: 0.92, sheen: 0.3 }),
  );
  bPad.position.y = 0.42;
  const bFrame = new THREE.Mesh(new RoundedBoxGeometry(0.82, 0.04, 0.28, 2, 0.006), walnutMat);
  bFrame.position.y = 0.36;
  for (const sx of [-0.36, 0.36]) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.36, 0.26), darkMetal);
    bl.position.set(sx, 0.18, 0);
    bench.add(bl);
  }
  bench.add(bPad, bFrame);
  staticGroup.add(bench);
  registerEditable('entry-bench', 'نیمکت ورودی', bench, true);

  addArt(toWorldX(10.6), 1.58, toWorldZ(0.11), Math.PI, 0.82, 0.56, 'abstract-warm');
  addArt(toWorldX(5.9), 1.60, toWorldZ(0.11), Math.PI, 0.92, 0.62, 'botanical');

  void PLAN.totalW;

  void shadowTex;
  return {
    staticGroup,
    sofaContainer,
    bathFaucetMount,
    lampBulbs,
    editableItems,
    modelMounts,
  };
}
