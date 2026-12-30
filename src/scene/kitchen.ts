import * as THREE from 'three';
import {
  PLAN,
  toWorldX,
  toWorldZ,
  type CabinetColorId,
  type CabinetStyleId,
  type CountertopId,
  type FaucetFinishId,
  type FaucetStyleId,
  type KitchenLayoutId,
} from '../types/design';
import { buildFaucet } from './faucets';
import { addContactShadow, type TextureLibrary } from './textures';

export interface KitchenBuildResult {
  group: THREE.Group;
  sinkWorldPos: THREE.Vector3;
  sinkCamPos: THREE.Vector3;
  underCabLights: THREE.MeshStandardMaterial[];
  barStoolMounts: THREE.Group[];
  pendantMounts: THREE.Group[];
  teaSetMounts: THREE.Group[];
  woodenBowlMounts: THREE.Group[];
  appleMounts: THREE.Group[];
  pearMounts: THREE.Group[];
  cuttingBoardMounts: THREE.Group[];
  wineBottleMounts: THREE.Group[];
  brassPotMounts: THREE.Group[];
  ceramicVaseMounts: THREE.Group[];
  wallClockMounts: THREE.Group[];
}

function getCabinetColors(id: CabinetColorId): { main: string; trim: string; wood: boolean; dark?: string } {
  switch (id) {
    case 'matte-white':
      return { main: '#eeece6', trim: '#d8d4cb', wood: false };
    case 'warm-greige':
      return { main: '#b9b0a1', trim: '#988e7e', wood: false };
    case 'sage-green':
      return { main: '#7a8c78', trim: '#5e6f5c', wood: false };
    case 'natural-oak':
      return { main: '#b98f60', trim: '#8d683f', wood: true, dark: '#7b5936' };
    case 'dark-walnut':
      return { main: '#5e4230', trim: '#3e291c', wood: true, dark: '#2d1c12' };
    case 'charcoal':
      return { main: '#3c4047', trim: '#292c31', wood: false };
    case 'classic-navy':
      return { main: '#2d4158', trim: '#1d2b3c', wood: false };
  }
}

function buildCabinetDoor(
  parent: THREE.Object3D,
  w: number,
  h: number,
  style: CabinetStyleId,
  doorMat: THREE.MeshPhysicalMaterial,
  upperContrastMat: THREE.MeshPhysicalMaterial,
  handleMat: THREE.MeshStandardMaterial,
  darkGrooveMat: THREE.MeshStandardMaterial,
  isUpper: boolean,
): void {
  const mat = style === 'two-tone-gloss' && isUpper ? upperContrastMat : doorMat;
  const dw = w - 0.008;
  const dh = h - 0.008;
  const baseThick = 0.02;

  const door = new THREE.Mesh(new THREE.BoxGeometry(dw, dh, baseThick), mat);
  door.castShadow = true;
  door.receiveShadow = true;
  parent.add(door);

  if (style === 'modern-flat') {
    // Minimal recessed aluminum Gola shadow line along top (or bottom for uppers)
    const gapY = isUpper ? -dh / 2 + 0.014 : dh / 2 - 0.014;
    const channel = new THREE.Mesh(new THREE.BoxGeometry(dw, 0.018, 0.024), darkGrooveMat);
    channel.position.set(0, gapY, -0.002);
    parent.add(channel);
  } else if (style === 'neoclassical') {
    // Crisp CNC shaker recessed frame border + dark perimeter reveal + brushed brass bar pull with mounting standoffs
    const st = 0.056;
    const raised = 0.012;
    const reveal = new THREE.Mesh(new THREE.BoxGeometry(dw + 0.005, dh + 0.005, 0.008), darkGrooveMat);
    reveal.position.set(0, 0, -baseThick / 2 + 0.002);
    parent.add(reveal);

    const top = new THREE.Mesh(new THREE.BoxGeometry(dw, st, raised), mat);
    top.position.set(0, dh / 2 - st / 2, baseThick / 2 + raised / 2);
    const bot = new THREE.Mesh(new THREE.BoxGeometry(dw, st, raised), mat);
    bot.position.set(0, -dh / 2 + st / 2, baseThick / 2 + raised / 2);
    const left = new THREE.Mesh(new THREE.BoxGeometry(st, dh - st * 2, raised), mat);
    left.position.set(-dw / 2 + st / 2, 0, baseThick / 2 + raised / 2);
    const right = new THREE.Mesh(new THREE.BoxGeometry(st, dh - st * 2, raised), mat);
    right.position.set(dw / 2 - st / 2, 0, baseThick / 2 + raised / 2);
    top.castShadow = bot.castShadow = left.castShadow = right.castShadow = true;
    top.receiveShadow = bot.receiveShadow = left.receiveShadow = right.receiveShadow = true;
    parent.add(top, bot, left, right);

    // Brushed brass bar pull with top & bottom cylindrical standoffs
    const px = dw / 2 - 0.044;
    const py = isUpper ? -dh / 2 + 0.14 : dh / 2 - 0.14;
    const pz = baseThick / 2 + raised;
    const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.132, 12), handleMat);
    pull.position.set(px, py, pz + 0.022);
    for (const sy of [-0.048, 0.048]) {
      const standoff = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.022, 10), handleMat);
      standoff.rotation.x = Math.PI / 2;
      standoff.position.set(px, py + sy, pz + 0.011);
      parent.add(standoff);
    }
    parent.add(pull);
  } else if (style === 'classic-wood') {
    // Ornate double-stepped raised center panel
    const frameThick = 0.06;
    const top = new THREE.Mesh(new THREE.BoxGeometry(dw, frameThick, 0.014), mat);
    top.position.set(0, dh / 2 - frameThick / 2, baseThick / 2 + 0.007);
    const bot = new THREE.Mesh(new THREE.BoxGeometry(dw, frameThick, 0.014), mat);
    bot.position.set(0, -dh / 2 + frameThick / 2, baseThick / 2 + 0.007);
    const left = new THREE.Mesh(new THREE.BoxGeometry(frameThick, dh - frameThick * 2, 0.014), mat);
    left.position.set(-dw / 2 + frameThick / 2, 0, baseThick / 2 + 0.007);
    const right = new THREE.Mesh(new THREE.BoxGeometry(frameThick, dh - frameThick * 2, 0.014), mat);
    right.position.set(dw / 2 - frameThick / 2, 0, baseThick / 2 + 0.007);
    const innerPanel = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.08, dw - 0.16), Math.max(0.12, dh - 0.16), 0.01),
      mat,
    );
    innerPanel.position.set(0, 0, baseThick / 2 + 0.006);
    parent.add(top, bot, left, right, innerPanel);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.015, 12, 10), handleMat);
    knob.position.set(dw / 2 - 0.052, isUpper ? -dh / 2 + 0.12 : dh / 2 - 0.12, baseThick / 2 + 0.025);
    parent.add(knob);
  } else if (style === 'two-tone-gloss') {
    // Sleek full-width metallic lip profile pull
    const lip = new THREE.Mesh(new THREE.BoxGeometry(dw - 0.01, 0.016, 0.028), handleMat);
    lip.position.set(0, isUpper ? -dh / 2 + 0.008 : dh / 2 - 0.008, baseThick / 2 + 0.006);
    parent.add(lip);
  } else {
    // 'fluted-oak': crisp vertical slatted ribbing
    const slats = Math.max(5, Math.floor(dw / 0.046));
    const sw = (dw - 0.016) / slats;
    for (let i = 0; i < slats; i++) {
      const x = -dw / 2 + 0.008 + sw * (i + 0.5);
      const rib = new THREE.Mesh(new THREE.BoxGeometry(sw * 0.62, dh - 0.016, 0.013), mat);
      rib.position.set(x, 0, baseThick / 2 + 0.0065);
      parent.add(rib);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.13, 0.026), darkGrooveMat);
    bar.position.set(dw / 2 - 0.052, isUpper ? -dh / 2 + 0.13 : dh / 2 - 0.13, baseThick / 2 + 0.024);
    parent.add(bar);
  }
}

export function buildKitchen(
  textures: TextureLibrary,
  style: CabinetStyleId,
  layout: KitchenLayoutId,
  colorId: CabinetColorId,
  countertopId: CountertopId,
  faucetStyle: FaucetStyleId,
  faucetFinish: FaucetFinishId,
): KitchenBuildResult {
  const group = new THREE.Group();
  const underCabLights: THREE.MeshStandardMaterial[] = [];
  const barStoolMounts: THREE.Group[] = [];
  const pendantMounts: THREE.Group[] = [];
  const teaSetMounts: THREE.Group[] = [];
  const woodenBowlMounts: THREE.Group[] = [];
  const appleMounts: THREE.Group[] = [];
  const pearMounts: THREE.Group[] = [];
  const cuttingBoardMounts: THREE.Group[] = [];
  const wineBottleMounts: THREE.Group[] = [];
  const brassPotMounts: THREE.Group[] = [];
  const ceramicVaseMounts: THREE.Group[] = [];
  const wallClockMounts: THREE.Group[] = [];

  const colorInfo = getCabinetColors(colorId);
  const woodPair = colorInfo.wood
    ? textures.createWalnutPhotoSet(1.2, 1.2)
    : undefined;

  const isGloss = style === 'two-tone-gloss';
  const doorMat = new THREE.MeshPhysicalMaterial({
    color: woodPair ? (colorId === 'natural-oak' ? '#c9a47a' : '#856548') : colorInfo.main,
    ...(woodPair
      ? {
          map: woodPair.map,
          normalMap: woodPair.normalMap,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughnessMap: woodPair.roughnessMap,
          aoMap: woodPair.aoMap,
          aoMapIntensity: 0.42,
        }
      : {}),
    roughness: isGloss ? 0.14 : woodPair ? 0.72 : style === 'fluted-oak' ? 0.58 : 0.54,
    metalness: 0.02,
    clearcoat: isGloss ? 0.75 : style === 'neoclassical' ? 0.06 : 0.02,
    clearcoatRoughness: isGloss ? 0.12 : 0.42,
  });

  // Two-tone high-gloss crisp warm-white upper contrast
  const upperContrastMat = new THREE.MeshPhysicalMaterial({
    color: colorId === 'matte-white' ? '#3d424a' : '#ede9e2',
    roughness: 0.14,
    metalness: 0.04,
    clearcoat: 0.78,
    clearcoatRoughness: 0.10,
  });

  const carcassMat = new THREE.MeshStandardMaterial({
    color: colorInfo.trim,
    roughness: 0.58,
    metalness: 0.03,
  });

  const toeKickMat = new THREE.MeshStandardMaterial({
    color: '#232426',
    roughness: 0.72,
    metalness: 0.22,
  });

  const handleMat = new THREE.MeshStandardMaterial({
    color: style === 'neoclassical' || style === 'classic-wood' ? '#c49d56' : '#b7bec4',
    metalness: 0.92,
    roughness: 0.24,
  });

  const darkGrooveMat = new THREE.MeshStandardMaterial({
    color: '#1e2024',
    metalness: 0.55,
    roughness: 0.42,
  });

  const counterTex = textures.createCountertop(countertopId);
  const counterMat = new THREE.MeshPhysicalMaterial({
    color: '#f7f4ee',
    map: counterTex.map,
    ...(counterTex.normalMap
      ? { normalMap: counterTex.normalMap, normalScale: new THREE.Vector2(0.28, 0.28) }
      : {}),
    ...(counterTex.roughnessMap ? { roughnessMap: counterTex.roughnessMap } : {}),
    ...(counterTex.aoMap ? { aoMap: counterTex.aoMap, aoMapIntensity: 0.32 } : {}),
    roughness: countertopId === 'travertine' ? 0.58 : 0.42,
    metalness: 0.02,
    clearcoat: countertopId === 'travertine' ? 0.16 : 0.34,
    clearcoatRoughness: 0.24,
  });

  const steelMat = new THREE.MeshPhysicalMaterial({
    color: '#cfd4d8',
    metalness: 0.9,
    roughness: 0.22,
    anisotropy: 0.5,
  });

  const applianceGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#111316',
    metalness: 0.3,
    roughness: 0.08,
    clearcoat: 0.9,
    clearcoatRoughness: 0.05,
  });

  const ledMat = new THREE.MeshStandardMaterial({
    color: '#fff1d1',
    emissive: '#ffcf82',
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });
  underCabLights.push(ledMat);

  const shadowTex = textures.createContactShadow();
  const baseH = 0.86;
  const counterT = 0.04;
  const worktopY = baseH + counterT; // 0.90m ergonomic height
  const baseD = 0.62;
  const upperD = 0.35;
  const upperBottomY = 1.48;
  const upperH = 0.86;
  const crownH = style === 'classic-wood' ? 0.085 : style === 'neoclassical' ? 0.055 : 0;

  // Helper to place a straight base + optional upper cabinet run along local +X (facing +Z)
  const addRun = (
    worldX: number,
    worldZ: number,
    rotY: number,
    length: number,
    options: {
      hasUpper?: boolean;
      hasBacksplash?: boolean;
      depth?: number;
      skipModules?: { from: number; to: number }[];
      counterOverhangFront?: number;
      counterOverhangBack?: number;
    } = {},
  ): THREE.Group => {
    const run = new THREE.Group();
    run.position.set(worldX, 0, worldZ);
    run.rotation.y = rotY;
    const d = options.depth ?? baseD;

    // Toe kick
    const tk = new THREE.Mesh(new THREE.BoxGeometry(length - 0.02, 0.095, d - 0.08), toeKickMat);
    tk.position.set(length / 2, 0.0475, -0.02);
    run.add(tk);

    // Base cabinet body
    const body = new THREE.Mesh(new THREE.BoxGeometry(length, baseH - 0.095, d), carcassMat);
    body.position.set(length / 2, 0.095 + (baseH - 0.095) / 2, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    run.add(body);

    // Countertop slab (with optional breakfast bar overhang!)
    const overF = options.counterOverhangFront ?? 0.02;
    const overB = options.counterOverhangBack ?? 0.0;
    const totalCD = d + overF + overB;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(length + 0.02, counterT, totalCD), counterMat);
    slab.position.set(length / 2, baseH + counterT / 2, (overF - overB) / 2);
    slab.castShadow = true;
    slab.receiveShadow = true;
    run.add(slab);

    // Front cabinet doors divided cleanly (~0.52m each)
    const modCount = Math.max(1, Math.round(length / 0.54));
    const modW = length / modCount;
    for (let i = 0; i < modCount; i++) {
      const mx = (i + 0.5) * modW;
      const skip = options.skipModules?.some((s) => mx >= s.from && mx <= s.to);
      if (skip) continue;
      const dp = new THREE.Group();
      dp.position.set(mx, 0.095 + (baseH - 0.115) / 2, d / 2 + 0.012);
      buildCabinetDoor(dp, modW, baseH - 0.125, style, doorMat, upperContrastMat, handleMat, darkGrooveMat, false);
      run.add(dp);
    }

    // Matching marble/stone backsplash on wall runs + brushed-brass duplex power outlets
    if (options.hasBacksplash) {
      const bs = new THREE.Mesh(new THREE.BoxGeometry(length, 0.58, 0.02), counterMat);
      bs.position.set(length / 2, worktopY + 0.29, -d / 2 + 0.01);
      bs.receiveShadow = true;
      run.add(bs);

      if (length >= 2.0) {
        const outletXs = length >= 2.8 ? [0.46, length - 0.92] : [length * 0.42];
        const socketRecessMat = new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.6 });
        for (const ox of outletXs) {
          const og = new THREE.Group();
          og.position.set(ox, worktopY + 0.19, -d / 2 + 0.022);
          const plate = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.085, 0.008), handleMat);
          og.add(plate);
          for (const sx of [-0.036, 0.036]) {
            const insert = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.052, 0.005), darkGrooveMat);
            insert.position.set(sx, 0, 0.004);
            og.add(insert);
            for (const py of [-0.008, 0.008]) {
              const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.004, 8), socketRecessMat);
              pin.rotation.x = Math.PI / 2;
              pin.position.set(sx, py, 0.006);
              og.add(pin);
            }
          }
          run.add(og);
        }
      }
    }

    // Wall-hung upper cabinets + framed Shaker decorative end panels + under-cabinet LED glow strip
    if (options.hasUpper) {
      const uBody = new THREE.Mesh(new THREE.BoxGeometry(length, upperH, upperD), style === 'two-tone-gloss' ? upperContrastMat : carcassMat);
      uBody.position.set(length / 2, upperBottomY + upperH / 2, -d / 2 + upperD / 2);
      uBody.castShadow = true;
      uBody.receiveShadow = true;
      run.add(uBody);

      // Framed Shaker decorative end panels on both exposed ends of upper cabinet run
      for (const side of [-1, 1]) {
        const endX = side < 0 ? -0.009 : length + 0.009;
        const endPanel = new THREE.Group();
        endPanel.position.set(endX, upperBottomY + upperH / 2, -d / 2 + upperD / 2);
        endPanel.rotation.y = side < 0 ? -Math.PI / 2 : Math.PI / 2;
        const eMat = style === 'two-tone-gloss' ? upperContrastMat : doorMat;
        const pw = upperD - 0.01;
        const ph = upperH - 0.012;
        const backing = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 0.014), eMat);
        backing.castShadow = true;
        backing.receiveShadow = true;
        endPanel.add(backing);
        const stileW = 0.048;
        const innerH = ph - stileW * 2;
        const innerW = pw - stileW * 2;
        for (const sx of [-1, 1]) {
          const stile = new THREE.Mesh(new THREE.BoxGeometry(stileW, ph, 0.010), eMat);
          stile.position.set(sx * (pw / 2 - stileW / 2), 0, 0.009);
          endPanel.add(stile);
        }
        for (const sy of [-1, 1]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(innerW, stileW, 0.010), eMat);
          rail.position.set(0, sy * (ph / 2 - stileW / 2), 0.009);
          endPanel.add(rail);
        }
        // Subtle 4-sided recessed shadow reveal along inner Shaker stiles/rails (keeps center panel in eMat)
        const gw = 0.004;
        for (const sx of [-1, 1]) {
          const g = new THREE.Mesh(new THREE.BoxGeometry(gw, innerH + gw, 0.004), darkGrooveMat);
          g.position.set(sx * (innerW / 2 - gw / 2), 0, 0.0085);
          endPanel.add(g);
        }
        for (const sy of [-1, 1]) {
          const g = new THREE.Mesh(new THREE.BoxGeometry(innerW, gw, 0.004), darkGrooveMat);
          g.position.set(0, sy * (innerH / 2 - gw / 2), 0.0085);
          endPanel.add(g);
        }
        run.add(endPanel);
      }

      for (let i = 0; i < modCount; i++) {
        const mx = (i + 0.5) * modW;
        const skip = options.skipModules?.some((s) => mx >= s.from && mx <= s.to);
        if (skip) continue;
        const up = new THREE.Group();
        up.position.set(mx, upperBottomY + upperH / 2, -d / 2 + upperD + 0.012);
        buildCabinetDoor(up, modW, upperH - 0.015, style, doorMat, upperContrastMat, handleMat, darkGrooveMat, true);
        run.add(up);
      }

      if (crownH > 0) {
        const crownMat = new THREE.MeshStandardMaterial({
          color: style === 'classic-wood' ? colorInfo.main : '#e3ddd3',
          roughness: 0.72,
          metalness: 0.0,
        });
        const crown = new THREE.Mesh(
          new THREE.BoxGeometry(length + 0.04, crownH, upperD + 0.05),
          crownMat,
        );
        crown.position.set(length / 2, upperBottomY + upperH + crownH / 2, -d / 2 + (upperD + 0.05) / 2);
        run.add(crown);
      }

      // Warm LED light bar under upper cabinets
      const led = new THREE.Mesh(new THREE.BoxGeometry(length - 0.14, 0.012, 0.025), ledMat);
      led.position.set(length / 2, upperBottomY - 0.005, -d / 2 + 0.08);
      run.add(led);
    }

    group.add(run);
    return run;
  };

  // Helper: Tall French-door refrigerator column
  const addFridge = (worldX: number, worldZ: number, rotY: number) => {
    const fg = new THREE.Group();
    fg.position.set(worldX, 0, worldZ);
    fg.rotation.y = rotY;
    // Outer surround cabinet enclosure
    const casing = new THREE.Mesh(new THREE.BoxGeometry(0.96, 2.34, 0.7), carcassMat);
    casing.position.y = 1.17;
    casing.castShadow = true;
    casing.receiveShadow = true;
    fg.add(casing);
    // Fridge body
    const fBody = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.84, 0.68), steelMat);
    fBody.position.set(0, 0.92, 0.04);
    fBody.castShadow = true;
    fg.add(fBody);
    // French doors + bottom freezer drawer
    for (const s of [-1, 1]) {
      const fd = new THREE.Mesh(new THREE.BoxGeometry(0.425, 1.12, 0.032), steelMat);
      fd.position.set(s * 0.218, 1.24, 0.39);
      fg.add(fd);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.48, 10), handleMat);
      handle.position.set(s * 0.04, 1.22, 0.435);
      fg.add(handle);
    }
    const fz = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.64, 0.032), steelMat);
    fz.position.set(0, 0.34, 0.39);
    fg.add(fz);
    const fzHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.56, 10), handleMat);
    fzHandle.rotation.z = Math.PI / 2;
    fzHandle.position.set(0, 0.58, 0.435);
    fg.add(fzHandle);
    // Water dispenser recess on left door
    const disp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.02), applianceGlassMat);
    disp.position.set(-0.22, 1.18, 0.4);
    fg.add(disp);
    // Top cabinet bridge above fridge
    const bridge = new THREE.Group();
    bridge.position.set(0, 2.09, 0.355);
    buildCabinetDoor(bridge, 0.9, 0.44, style, doorMat, upperContrastMat, handleMat, darkGrooveMat, true);
    fg.add(bridge);
    fg.name = 'Kitchen_Refrigerator';
    fg.userData.exportRole = 'Kitchen_Appliances';
    group.add(fg);
  };

  // Helper: Built-in oven + microwave tower
  const addOvenTower = (worldX: number, worldZ: number, rotY: number) => {
    const tg = new THREE.Group();
    tg.position.set(worldX, 0, worldZ);
    tg.rotation.y = rotY;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.64, 2.34, 0.62), carcassMat);
    body.position.y = 1.17;
    body.castShadow = true;
    body.receiveShadow = true;
    tg.add(body);
    // Built-in oven + microwave tower with realistic tinted glass, stainless trim, knobs & digital display
    const darkCavityMat = new THREE.MeshStandardMaterial({ color: '#0e1013', roughness: 0.75, metalness: 0.15 });
    const tintedGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#191c22',
      metalness: 0.25,
      roughness: 0.05,
      transparent: true,
      opacity: 0.68,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });
    const displayMat = new THREE.MeshStandardMaterial({
      color: '#14171c',
      emissive: '#f5be72',
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });

    // Lower drawer
    const low = new THREE.Group();
    low.position.set(0, 0.34, 0.315);
    buildCabinetDoor(low, 0.62, 0.62, style, doorMat, upperContrastMat, handleMat, darkGrooveMat, false);
    tg.add(low);

    // Built-in oven outer stainless bezel + cavity + wire racks + control panel
    const ovenBezel = new THREE.Mesh(new THREE.BoxGeometry(0.59, 0.59, 0.018), steelMat);
    ovenBezel.position.set(0, 0.98, 0.312);
    const ovenCavity = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.42, 0.022), darkCavityMat);
    ovenCavity.position.set(0, 0.93, 0.314);
    tg.add(ovenBezel, ovenCavity);
    for (const ry of [0.86, 0.94]) {
      const rack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.006, 0.008), steelMat);
      rack.position.set(0, ry, 0.32);
      tg.add(rack);
    }
    const ovenDoor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.014), tintedGlassMat);
    ovenDoor.position.set(0, 0.93, 0.328);
    const ovenControl = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.10, 0.016), applianceGlassMat);
    ovenControl.position.set(0, 1.22, 0.326);
    const ovenClock = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.026, 0.006), displayMat);
    ovenClock.position.set(0, 1.22, 0.336);
    tg.add(ovenDoor, ovenControl, ovenClock);
    for (const kx of [-0.19, -0.11, 0.11, 0.19]) {
      const k = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.016, 0.02, 16), steelMat);
      k.rotation.x = Math.PI / 2;
      k.position.set(kx, 1.22, 0.342);
      tg.add(k);
    }
    const oHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.48, 16), steelMat);
    oHandle.rotation.z = Math.PI / 2;
    oHandle.position.set(0, 1.13, 0.365);
    tg.add(oHandle);
    for (const hx of [-0.19, 0.19]) {
      const standoff = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.036, 10), steelMat);
      standoff.rotation.x = Math.PI / 2;
      standoff.position.set(hx, 1.13, 0.348);
      tg.add(standoff);
    }

    // Built-in microwave above oven with stainless trim & subtle clock
    const mwBezel = new THREE.Mesh(new THREE.BoxGeometry(0.59, 0.39, 0.018), steelMat);
    mwBezel.position.set(0, 1.50, 0.312);
    const mwGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.35, 0.014),
      new THREE.MeshPhysicalMaterial({
        color: '#0e1014',
        metalness: 0.35,
        roughness: 0.04,
        transparent: true,
        opacity: 0.92,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
      }),
    );
    mwGlass.position.set(0, 1.50, 0.326);
    const mwStrip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.35, 0.016), applianceGlassMat);
    mwStrip.position.set(0.22, 1.50, 0.328);
    const mwClock = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.024, 0.006), displayMat);
    mwClock.position.set(0.22, 1.60, 0.338);
    const mwHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.28, 12), steelMat);
    mwHandle.position.set(0.14, 1.50, 0.356);
    tg.add(mwBezel, mwGlass, mwStrip, mwClock, mwHandle);

    // Upper bridge cabinet
    const top = new THREE.Group();
    top.position.set(0, 2.04, 0.315);
    buildCabinetDoor(top, 0.62, 0.56, style, doorMat, upperContrastMat, handleMat, darkGrooveMat, true);
    tg.add(top);
    tg.name = 'Kitchen_OvenTower';
    tg.userData.exportRole = 'Kitchen_Appliances';
    group.add(tg);
  };

  // Helper: 5-burner gas cooktop + modern chimney range hood
  const addCooktopAndHood = (run: THREE.Group, localX: number, d = baseD) => {
    const hob = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.018, 0.50), applianceGlassMat);
    hob.position.set(localX, worktopY + 0.009, 0.02);
    hob.name = 'Kitchen_Cooktop';
    hob.userData.exportRole = 'Kitchen_Appliances';
    run.add(hob);
    const grateMat = new THREE.MeshStandardMaterial({ color: '#1b1c1f', roughness: 0.65, metalness: 0.6 });
    const burnerPos: [number, number, number][] = [
      [0, 0.02, 0.055],
      [-0.25, -0.09, 0.04],
      [-0.25, 0.13, 0.035],
      [0.25, -0.09, 0.042],
      [0.25, 0.13, 0.036],
    ];
    for (const [bx, bz, r] of burnerPos) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, 0.022, 16), grateMat);
      cap.position.set(localX + bx, worktopY + 0.022, bz);
      cap.userData.exportRole = 'Kitchen_Appliances';
      run.add(cap);
      const grate = new THREE.Mesh(new THREE.TorusGeometry(r * 1.4, 0.006, 6, 4), grateMat);
      grate.rotation.x = Math.PI / 2;
      grate.rotation.z = Math.PI / 4;
      grate.position.set(localX + bx, worktopY + 0.03, bz);
      grate.userData.exportRole = 'Kitchen_Appliances';
      run.add(grate);
    }
    // Control knobs row
    for (let i = 0; i < 5; i++) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.018, 12), steelMat);
      knob.position.set(localX - 0.16 + i * 0.08, worktopY + 0.02, 0.225);
      knob.userData.exportRole = 'Kitchen_Appliances';
      run.add(knob);
    }
    // Architectural chimney range hood with brushed brass/steel lip trim, multi-ribbed baffle filter & warm LED strip
    const hoodMat = style === 'neoclassical' || style === 'classic-wood' ? doorMat : steelMat;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.12, 0.46), hoodMat);
    canopy.position.set(localX, 1.60, -d / 2 + 0.23);
    canopy.castShadow = true;
    canopy.name = 'Kitchen_RangeHoodCanopy';
    canopy.userData.exportRole = 'Kitchen_Appliances';
    run.add(canopy);
    const lipTrim = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.022, 0.018), handleMat);
    lipTrim.position.set(localX, 1.548, -d / 2 + 0.46);
    run.add(lipTrim);
    const filterMat = new THREE.MeshStandardMaterial({ color: '#454a50', metalness: 0.85, roughness: 0.35 });
    const filter = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.014, 0.34), filterMat);
    filter.position.set(localX, 1.535, -d / 2 + 0.22);
    run.add(filter);
    for (let r = -2; r <= 2; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.016, 0.32), steelMat);
      rib.position.set(localX + r * 0.14, 1.532, -d / 2 + 0.22);
      run.add(rib);
    }
    const hoodLed = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.008, 0.025), ledMat);
    hoodLed.position.set(localX, 1.536, -d / 2 + 0.08);
    run.add(hoodLed);
    const flue = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, 0.28), hoodMat);
    flue.position.set(localX, 2.00, -d / 2 + 0.14);
    flue.name = 'Kitchen_RangeHoodFlue';
    flue.userData.exportRole = 'Kitchen_Appliances';
    run.add(flue);

    // Mount real CC0 hammered brass cookware pot resting on cooktop left-front burner
    const potMount = new THREE.Group();
    potMount.position.set(localX - 0.25, worktopY + 0.032, 0.13);
    run.add(potMount);
    brassPotMounts.push(potMount);
  };

  // Helper: Undermount brushed stainless sink basin with raised perimeter frame, deep dark well illusion & basket strainer
  const addSinkAndFaucet = (run: THREE.Group, localX: number): { faucetWorld: THREE.Vector3; frontLocal: THREE.Vector3 } => {
    const basinW = 0.72;
    const basinD = 0.44;
    const rimT = 0.028;
    const sinkMat = new THREE.MeshPhysicalMaterial({
      color: '#aeb5bc',
      metalness: 0.90,
      roughness: 0.26,
      clearcoat: 0.2,
    });
    const wellMat = new THREE.MeshPhysicalMaterial({
      color: '#5c6268',
      metalness: 0.82,
      roughness: 0.34,
    });

    // 4-sided brushed stainless rim frame around basin opening
    const frontRim = new THREE.Mesh(new THREE.BoxGeometry(basinW + rimT * 2, 0.008, rimT), sinkMat);
    frontRim.position.set(localX, worktopY + 0.004, 0.02 + basinD / 2 + rimT / 2);
    const backRim = new THREE.Mesh(new THREE.BoxGeometry(basinW + rimT * 2, 0.008, rimT), sinkMat);
    backRim.position.set(localX, worktopY + 0.004, 0.02 - basinD / 2 - rimT / 2);
    const leftRim = new THREE.Mesh(new THREE.BoxGeometry(rimT, 0.008, basinD), sinkMat);
    leftRim.position.set(localX - basinW / 2 - rimT / 2, worktopY + 0.004, 0.02);
    const rightRim = new THREE.Mesh(new THREE.BoxGeometry(rimT, 0.008, basinD), sinkMat);
    rightRim.position.set(localX + basinW / 2 + rimT / 2, worktopY + 0.004, 0.02);
    run.add(frontRim, backRim, leftRim, rightRim);

    // Satin metallic basin interior with subtle inner wall shading
    const well = new THREE.Mesh(new THREE.BoxGeometry(basinW, 0.006, basinD), wellMat);
    well.position.set(localX, worktopY + 0.002, 0.02);
    run.add(well);
    const innerEdgeMat = new THREE.MeshStandardMaterial({ color: '#454a50', metalness: 0.85, roughness: 0.32 });
    const innerBack = new THREE.Mesh(new THREE.BoxGeometry(basinW - 0.01, 0.007, 0.055), innerEdgeMat);
    innerBack.position.set(localX, worktopY + 0.0045, 0.02 - basinD / 2 + 0.0275);
    run.add(innerBack);

    // Brushed metallic drain flange & basket strainer
    const drainOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.006, 24), sinkMat);
    drainOuter.position.set(localX, worktopY + 0.007, 0.02);
    const drainInner = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.007, 20), innerEdgeMat);
    drainInner.position.set(localX, worktopY + 0.0078, 0.02);
    run.add(drainOuter, drainInner);

    // Actual sculpted swappable 3D faucet sitting on rear rim of sink deck!
    const faucet = buildFaucet(faucetStyle, faucetFinish, 1.08);
    faucet.position.set(localX, worktopY + 0.002, -0.22);
    run.add(faucet);

    // Amber glass ceramic soap pump bottle beside faucet
    const soap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.034, 0.14, 24),
      new THREE.MeshPhysicalMaterial({ color: '#7a5230', roughness: 0.18, clearcoat: 0.7 }),
    );
    soap.position.set(localX + 0.29, worktopY + 0.07, -0.21);
    const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.048, 12), handleMat);
    pump.position.set(localX + 0.29, worktopY + 0.16, -0.21);
    const spout = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.038), handleMat);
    spout.position.set(localX + 0.29, worktopY + 0.178, -0.19);
    run.add(soap, pump, spout);

    // Compute exact world positions after updating matrices
    group.updateMatrixWorld(true);
    const faucetWorld = new THREE.Vector3(localX, worktopY + 0.22, -0.10);
    run.localToWorld(faucetWorld);
    const frontLocal = new THREE.Vector3(localX + 0.42, worktopY + 0.46, 0.88);
    run.localToWorld(frontLocal);
    return { faucetWorld, frontLocal };
  };

  // Helper: Intentional, non-repetitive real CC0 countertop styling
  const addCounterProps = (
    run: THREE.Group,
    opts: { teaX?: number; bowlX?: number; vaseX?: number; boardX?: number; wineX?: number } = {},
  ) => {
    if (opts.teaX !== undefined) {
      // Slim beveled dark walnut serving tray so porcelain tea cups ground cleanly against pale stone
      const trayWalnut = textures.createWalnutPhotoSet(0.9, 0.9);
      const trayMat = new THREE.MeshStandardMaterial({
        map: trayWalnut.map,
        normalMap: trayWalnut.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: trayWalnut.roughnessMap,
        aoMap: trayWalnut.aoMap,
        aoMapIntensity: 0.4,
        color: '#6b4f3a',
        roughness: 0.52,
      });
      const trayGroup = new THREE.Group();
      trayGroup.position.set(opts.teaX, worktopY, -0.02);
      trayGroup.rotation.y = 0.25;
      const trayBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.012, 0.28), trayMat);
      trayBase.position.y = 0.006;
      trayBase.castShadow = true;
      trayBase.receiveShadow = true;
      trayGroup.add(trayBase);
      for (const sz of [-0.132, 0.132]) {
        const lip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.022, 0.016), trayMat);
        lip.position.set(0, 0.015, sz);
        trayGroup.add(lip);
      }
      for (const sx of [-0.202, 0.202]) {
        const lip = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.022, 0.26), trayMat);
        lip.position.set(sx, 0.015, 0);
        trayGroup.add(lip);
      }
      run.add(trayGroup);

      const teaMount = new THREE.Group();
      teaMount.position.set(opts.teaX, worktopY + 0.012, -0.02);
      teaMount.rotation.y = 0.25;
      run.add(teaMount);
      teaSetMounts.push(teaMount);
    }
    if (opts.bowlX !== undefined) {
      const bowlMount = new THREE.Group();
      bowlMount.position.set(opts.bowlX, worktopY, 0.06);
      run.add(bowlMount);
      woodenBowlMounts.push(bowlMount);

      const appleMount = new THREE.Group();
      appleMount.position.set(opts.bowlX - 0.042, worktopY + 0.028, 0.05);
      appleMount.rotation.y = 0.4;
      run.add(appleMount);
      appleMounts.push(appleMount);

      const pearMount = new THREE.Group();
      pearMount.position.set(opts.bowlX + 0.048, worktopY + 0.026, 0.068);
      pearMount.rotation.y = -0.7;
      run.add(pearMount);
      pearMounts.push(pearMount);
    }
    if (opts.boardX !== undefined) {
      const boardMount = new THREE.Group();
      boardMount.position.set(opts.boardX, worktopY + 0.084, -0.25);
      boardMount.rotation.set(Math.PI / 2 - 0.18, 0.14, 0);
      run.add(boardMount);
      cuttingBoardMounts.push(boardMount);
    }
    if (opts.wineX !== undefined) {
      const wineMount = new THREE.Group();
      wineMount.position.set(opts.wineX, worktopY, -0.10);
      wineMount.rotation.y = 0.35;
      run.add(wineMount);
      wineBottleMounts.push(wineMount);
    }
    if (opts.vaseX !== undefined) {
      const vaseMount = new THREE.Group();
      vaseMount.position.set(opts.vaseX, worktopY, -0.04);
      run.add(vaseMount);
      ceramicVaseMounts.push(vaseMount);
    }
  };

  // Helper: Mount anchor for real CC0 walnut bar stool (bar_chair_round_01)
  const addBarStool = (wx: number, wz: number, rotY = 0) => {
    const sg = new THREE.Group();
    sg.name = 'Kitchen_BarStool';
    sg.userData.exportRole = 'Kitchen_BarStools';
    sg.position.set(wx, 0, wz);
    sg.rotation.y = rotY;
    group.add(sg);
    barStoolMounts.push(sg);
  };

  // Helper: Mount anchor for real CC0 frosted-globe pendant lamp (modern_ceiling_lamp_01)
  const addPendant = (wx: number, wz: number) => {
    const pg = new THREE.Group();
    pg.name = 'Kitchen_PendantLamp';
    pg.userData.exportRole = 'Lighting_Objects';
    pg.position.set(wx, PLAN.wallH - 0.01, wz);
    group.add(pg);
    pendantMounts.push(pg);
  };

  // ==================== EXACT KITCHEN ZONE: x=[5.0, 8.2] (3.2m wide), y=[1.16, 6.06] (4.9m right wall) ====================
  const xMin = 5.06; // West inner face of kitchen (shared with bathroom down to y=2.82)
  const xMax = 8.12; // East inner face of kitchen
  const yNorth = 5.98; // North inner face of kitchen

  let sinkInfo = {
    faucetWorld: new THREE.Vector3(toWorldX(6.5), 1.12, toWorldZ(5.6)),
    frontLocal: new THREE.Vector3(toWorldX(6.1), 1.38, toWorldZ(4.5)),
  };

  if (layout === 'u-shape') {
    // North wall run (full 3.06m): sink centered on north run!
    const northRun = addRun(toWorldX(xMin), toWorldZ(yNorth - baseD / 2), 0, xMax - xMin, {
      hasUpper: true,
      hasBacksplash: true,
    });
    sinkInfo = addSinkAndFaucet(northRun, 1.53);
    addCounterProps(northRun, { boardX: 2.38 });

    // East wall run (y = 2.86 -> 5.36, 2.5m) with cooktop & hood
    const eastRun = addRun(toWorldX(xMax - baseD / 2), toWorldZ(yNorth - baseD), -Math.PI / 2, 2.5, {
      hasUpper: true,
      hasBacksplash: true,
    });
    addCooktopAndHood(eastRun, 1.25);

    // Fridge + oven tower tucked neatly along lower East wall return (y = 1.22 -> 2.84)
    addFridge(toWorldX(xMax - 0.35), toWorldZ(1.78), -Math.PI / 2);
    addOvenTower(toWorldX(xMax - 0.31), toWorldZ(2.58), -Math.PI / 2);

    // West wall run (shared with bathroom, y = 3.26 -> 5.34, 2.08m) cleanly meeting peninsula with ZERO z-fighting overlap
    const westRun = addRun(toWorldX(xMin + baseD / 2), toWorldZ(3.26), Math.PI / 2, 2.08, {
      hasUpper: true,
      hasBacksplash: true,
      counterOverhangFront: 0.01,
    });
    addCounterProps(westRun, { teaX: 0.86, wineX: 1.54 });

    // South breakfast peninsula bar extending from West wall (x = 5.06 -> 7.08, y = 2.90) facing راه رو دوم!
    const pen = addRun(toWorldX(xMin), toWorldZ(2.90), 0, 2.02, {
      depth: 0.68,
      counterOverhangFront: 0.24,
      hasUpper: false,
      hasBacksplash: false,
    });
    addCounterProps(pen, { bowlX: 0.90, vaseX: 1.38 });
    addBarStool(toWorldX(5.65), toWorldZ(2.22), 0);
    addBarStool(toWorldX(6.48), toWorldZ(2.22), 0);
    addPendant(toWorldX(5.72), toWorldZ(2.85));
    addPendant(toWorldX(6.45), toWorldZ(2.85));
  } else if (layout === 'l-shape') {
    // Classic spacious L-shape along North + East walls
    const northRun = addRun(toWorldX(xMin), toWorldZ(yNorth - baseD / 2), 0, xMax - xMin, {
      hasUpper: true,
      hasBacksplash: true,
    });
    sinkInfo = addSinkAndFaucet(northRun, 1.48);
    addCounterProps(northRun, { teaX: 0.48, bowlX: 2.32 });

    const eastRun = addRun(toWorldX(xMax - baseD / 2), toWorldZ(yNorth - baseD), -Math.PI / 2, 2.75, {
      hasUpper: true,
      hasBacksplash: true,
    });
    addCooktopAndHood(eastRun, 1.38);
    addFridge(toWorldX(xMax - 0.35), toWorldZ(1.75), -Math.PI / 2);
    addOvenTower(toWorldX(xMax - 0.31), toWorldZ(2.48), -Math.PI / 2);

    // Compact decorative wine/coffee sideboard on West wall (doesn't close off space)
    addRun(toWorldX(xMin + 0.26), toWorldZ(3.55), Math.PI / 2, 1.55, {
      depth: 0.42,
      hasUpper: false,
      hasBacksplash: true,
    });
  } else if (layout === 'island') {
    // North wall full cooking & appliance wall
    const northRun = addRun(toWorldX(xMin), toWorldZ(yNorth - baseD / 2), 0, xMax - xMin, {
      hasUpper: true,
      hasBacksplash: true,
    });
    addCooktopAndHood(northRun, 1.55);
    addCounterProps(northRun, { boardX: 2.45 });

    // East wall fridge + oven tall column (tucked along south-east wall return for open island flow)
    addFridge(toWorldX(xMax - 0.35), toWorldZ(1.75), -Math.PI / 2);
    addOvenTower(toWorldX(xMax - 0.31), toWorldZ(2.58), -Math.PI / 2);

    // Freestanding luxury central island with sink & swappable faucet facing living/foyer!
    const island = addRun(toWorldX(5.35), toWorldZ(3.85), 0, 1.72, {
      depth: 0.78,
      counterOverhangFront: 0.22,
      hasUpper: false,
      hasBacksplash: false,
    });
    sinkInfo = addSinkAndFaucet(island, 0.86);
    addCounterProps(island, { teaX: 0.28, bowlX: 1.42 });
    addBarStool(toWorldX(5.82), toWorldZ(3.12), 0);
    addBarStool(toWorldX(6.62), toWorldZ(3.12), 0);
    addPendant(toWorldX(5.82), toWorldZ(3.85));
    addPendant(toWorldX(6.62), toWorldZ(3.85));
  } else {
    // 'galley' parallel ergonomic chef layout
    const eastRun = addRun(toWorldX(xMax - baseD / 2), toWorldZ(yNorth), -Math.PI / 2, 3.35, {
      hasUpper: true,
      hasBacksplash: true,
    });
    addCooktopAndHood(eastRun, 1.72);
    addFridge(toWorldX(xMax - 0.35), toWorldZ(1.75), -Math.PI / 2);
    addOvenTower(toWorldX(xMax - 0.31), toWorldZ(2.45), -Math.PI / 2);

    const westRun = addRun(toWorldX(xMin + baseD / 2), toWorldZ(2.92), Math.PI / 2, 3.06, {
      hasUpper: true,
      hasBacksplash: true,
    });
    sinkInfo = addSinkAndFaucet(westRun, 1.52);
    addCounterProps(westRun, { teaX: 0.52, bowlX: 2.38 });
  }

  // Architectural wall clock mounted cleanly inside the bare west wall section (clear of upper cabinet & frame edge)
  const clockMount = new THREE.Group();
  clockMount.position.set(toWorldX(5.06), 1.94, toWorldZ(3.04));
  clockMount.rotation.y = Math.PI / 2;
  clockMount.name = 'Kitchen_WallClock';
  clockMount.userData.exportRole = 'Kitchen_Decor';
  group.add(clockMount);
  wallClockMounts.push(clockMount);

  void shadowTex;
  return {
    group,
    sinkWorldPos: sinkInfo.faucetWorld,
    sinkCamPos: sinkInfo.frontLocal,
    underCabLights,
    barStoolMounts,
    pendantMounts,
    teaSetMounts,
    woodenBowlMounts,
    appleMounts,
    pearMounts,
    cuttingBoardMounts,
    wineBottleMounts,
    brassPotMounts,
    ceramicVaseMounts,
    wallClockMounts,
  };
}
