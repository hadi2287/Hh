import * as THREE from 'three';
import {
  PLAN,
  toWorldX,
  toWorldZ,
  type FloorFinishId,
  type WallColorId,
} from '../types/design';
import type { TextureLibrary } from './textures';

export interface FloorPlanRefs {
  root: THREE.Group;
  ceilingGroup: THREE.Group;
  exteriorVistaGroup: THREE.Group;
  dimensionsGroup: THREE.Group;
  labelsGroup: THREE.Group;
  wallMaterials: THREE.MeshStandardMaterial[];
  floorMaterials: THREE.MeshStandardMaterial[];
  downlightBulbs: THREE.MeshStandardMaterial[];
  windowGlassMaterials: THREE.MeshPhysicalMaterial[];
}

const WALL_HEX: Record<WallColorId, string> = {
  'plaster-white': '#dcd5ca',
  'warm-ivory': '#d4c6b0',
  'soft-gray': '#bfc1be',
  'pale-sage': '#bcc5b8',
};

function addBoxWall(
  parent: THREE.Object3D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness: number,
  height: number,
  mat: THREE.Material,
  baseboardMat?: THREE.Material,
  yOffset = 0,
): THREE.Mesh {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const isHoriz = Math.abs(dx) >= Math.abs(dy);

  const w = isHoriz ? len : thickness;
  const d = isHoriz ? thickness : len;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, height, d), mat);
  mesh.position.set(toWorldX(cx), yOffset + height / 2, toWorldZ(cy));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'WallSegment';
  mesh.userData.exportRole = 'House_Walls';
  parent.add(mesh);

  // Detailed architectural two-step skirting baseboard & subtle crown molding on full walls
  if (baseboardMat && yOffset === 0 && height >= 1.5) {
    const bbH = 0.095;
    const bb = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.018, bbH, d + 0.018),
      baseboardMat,
    );
    bb.position.set(toWorldX(cx), bbH / 2, toWorldZ(cy));
    bb.receiveShadow = true;
    bb.castShadow = true;
    bb.name = 'WallBaseboard';
    bb.userData.exportRole = 'House_Walls';
    parent.add(bb);

    // Slim stepped top bevel cap on skirting board for crisp architectural shadow line
    const bbCap = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.010, 0.014, d + 0.010),
      baseboardMat,
    );
    bbCap.position.set(toWorldX(cx), bbH + 0.007, toWorldZ(cy));
    bbCap.receiveShadow = true;
    bbCap.name = 'WallBaseboardCap';
    bbCap.userData.exportRole = 'House_Walls';
    parent.add(bbCap);

    // Subtle upper perimeter ceiling cornice molding along full-height walls
    if (height >= PLAN.wallH - 0.1) {
      const cr = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.022, 0.048, d + 0.022),
        baseboardMat,
      );
      cr.position.set(toWorldX(cx), PLAN.wallH - 0.024, toWorldZ(cy));
      cr.receiveShadow = true;
      cr.name = 'WallCornice';
      cr.userData.exportRole = 'House_Walls';
      parent.add(cr);
    }
  }
  return mesh;
}

function createPleatedCurtainGeometry(width: number, height: number, folds: number, depth: number): THREE.BufferGeometry {
  const segX = Math.max(24, folds * 10);
  const segY = 8;
  const geom = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / width + 0.5; // 0..1
    const ny = 0.5 - y / height; // 0 top .. 1 bottom
    // Deeper drape ripples toward bottom hem
    const amp = depth * (0.65 + 0.45 * ny);
    const wave = Math.sin(nx * folds * Math.PI * 2) * amp;
    const secondary = Math.sin(nx * folds * Math.PI * 4 + 0.8) * amp * 0.14;
    pos.setZ(i, wave + secondary);
  }
  geom.computeVertexNormals();
  return geom;
}

function addWindowUnit(
  parent: THREE.Object3D,
  exteriorVistaGroup: THREE.Group,
  planX1: number,
  planY1: number,
  planX2: number,
  planY2: number,
  sillH: number,
  winH: number,
  wallT: number,
  wallMat: THREE.Material,
  baseboardMat: THREE.Material,
  frameMat: THREE.Material,
  glassMat: THREE.MeshPhysicalMaterial,
  curtainMat: THREE.Material,
  sheerMat: THREE.Material,
  windowVistaTex: THREE.Texture,
  inwardNormal: THREE.Vector3,
): void {
  const isHoriz = Math.abs(planX2 - planX1) >= Math.abs(planY2 - planY1);
  const len = Math.hypot(planX2 - planX1, planY2 - planY1);
  const cx = (planX1 + planX2) / 2;
  const cy = (planY1 + planY2) / 2;

  // Lower knee wall & upper lintel
  addBoxWall(parent, planX1, planY1, planX2, planY2, wallT, sillH, wallMat, baseboardMat, 0);
  const topY = sillH + winH;
  addBoxWall(
    parent,
    planX1,
    planY1,
    planX2,
    planY2,
    wallT,
    PLAN.wallH - topY,
    wallMat,
    undefined,
    topY,
  );

  // Window frame group centered on opening
  const winGroup = new THREE.Group();
  winGroup.position.set(toWorldX(cx), sillH + winH / 2, toWorldZ(cy));
  if (!isHoriz) {
    winGroup.rotation.y = Math.PI / 2;
  }

  // Honed bullnose marble sill ledge protruding slightly inside with exterior drip overhang
  const sillMat = new THREE.MeshPhysicalMaterial({
    color: '#e8e4dc',
    roughness: 0.22,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
  });
  const sill = new THREE.Mesh(new THREE.BoxGeometry(len + 0.10, 0.036, wallT + 0.10), sillMat);
  sill.position.y = -winH / 2 + 0.014;
  sill.castShadow = true;
  sill.receiveShadow = true;
  winGroup.add(sill);

  // Recessed plaster jamb reveals lining the masonry opening
  const revealThick = 0.02;
  const revL = new THREE.Mesh(new THREE.BoxGeometry(revealThick, winH, wallT + 0.008), sillMat);
  revL.position.x = -len / 2 + revealThick / 2;
  const revR = new THREE.Mesh(new THREE.BoxGeometry(revealThick, winH, wallT + 0.008), sillMat);
  revR.position.x = len / 2 - revealThick / 2;
  const revT = new THREE.Mesh(new THREE.BoxGeometry(len, revealThick, wallT + 0.008), sillMat);
  revT.position.y = winH / 2 - revealThick / 2;
  winGroup.add(revL, revR, revT);

  // Architectural thermally-broken matte-black aluminum outer frame (deep extruded profile)
  const fT = 0.044;
  const fD = 0.095;
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(len, fT, fD), frameMat);
  topRail.position.y = winH / 2 - fT / 2;
  const botRail = new THREE.Mesh(new THREE.BoxGeometry(len, fT, fD), frameMat);
  botRail.position.y = -winH / 2 + fT / 2 + 0.016;
  const leftRail = new THREE.Mesh(new THREE.BoxGeometry(fT, winH, fD), frameMat);
  leftRail.position.x = -len / 2 + fT / 2;
  const rightRail = new THREE.Mesh(new THREE.BoxGeometry(fT, winH, fD), frameMat);
  rightRail.position.x = len / 2 - fT / 2;
  topRail.castShadow = leftRail.castShadow = rightRail.castShadow = true;
  winGroup.add(topRail, botRail, leftRail, rightRail);

  // Multi-bay recessed inner sashes, structural mullions, gasket beads & turn-tilt metal handles
  const bayXs = len > 2.2 ? [-len / 2, -len / 6, len / 6, len / 2] : [-len / 2, 0, len / 2];
  for (let i = 1; i < bayXs.length - 1; i++) {
    const mx = bayXs[i];
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.036, winH - fT * 2, 0.082), frameMat);
    mullion.position.x = mx;
    mullion.castShadow = true;
    winGroup.add(mullion);
  }

  const localOut = isHoriz ? -Math.sign(inwardNormal.z) : -Math.sign(inwardNormal.x);
  const inSign = -localOut;
  const innerSashH = winH - fT * 2 - 0.02;
  const sashT = 0.024;
  const sashD = 0.048;

  for (let i = 0; i < bayXs.length - 1; i++) {
    const bx1 = bayXs[i] + (i === 0 ? fT : 0.018);
    const bx2 = bayXs[i + 1] - (i === bayXs.length - 2 ? fT : 0.018);
    const bw = Math.max(0.2, bx2 - bx1);
    const bcx = (bx1 + bx2) / 2;
    const by = 0.008;

    // Inner sash perimeter (stepped slightly inward for realistic glazing reveal depth)
    const sTop = new THREE.Mesh(new THREE.BoxGeometry(bw, sashT, sashD), frameMat);
    sTop.position.set(bcx, by + innerSashH / 2 - sashT / 2, inSign * 0.012);
    const sBot = new THREE.Mesh(new THREE.BoxGeometry(bw, sashT, sashD), frameMat);
    sBot.position.set(bcx, by - innerSashH / 2 + sashT / 2, inSign * 0.012);
    const sL = new THREE.Mesh(new THREE.BoxGeometry(sashT, innerSashH, sashD), frameMat);
    sL.position.set(bcx - bw / 2 + sashT / 2, by, inSign * 0.012);
    const sR = new THREE.Mesh(new THREE.BoxGeometry(sashT, innerSashH, sashD), frameMat);
    sR.position.set(bcx + bw / 2 - sashT / 2, by, inSign * 0.012);
    winGroup.add(sTop, sBot, sL, sR);

    // Physical 12mm double-glazed low-iron glass unit (NOT zero-thickness plane)
    const pane = new THREE.Mesh(
      new THREE.BoxGeometry(bw - sashT * 1.8, innerSashH - sashT * 1.8, 0.012),
      glassMat,
    );
    pane.position.set(bcx, by, 0);
    pane.renderOrder = 2;
    winGroup.add(pane);

    // Architectural turn-tilt handle on operable center/right sash bay
    if (i === bayXs.length - 2) {
      const hMat = new THREE.MeshPhysicalMaterial({ color: '#c8cace', metalness: 0.92, roughness: 0.22 });
      const hx = bcx - bw / 2 + sashT * 0.52;
      const hy = by - innerSashH * 0.08;
      const esc = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.068, 0.014), hMat);
      esc.position.set(hx, hy, inSign * 0.042);
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.115, 0.016), hMat);
      lever.position.set(hx, hy - 0.042, inSign * 0.068);
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.028), hMat);
      neck.position.set(hx, hy, inSign * 0.056);
      winGroup.add(esc, neck, lever);
    }
  }

  // Real sunlit garden/park daylight vista backdrop outside window (grouped so dollhouse overview stays crisp)
  const vistaNode = new THREE.Group();
  vistaNode.position.copy(winGroup.position);
  vistaNode.rotation.copy(winGroup.rotation);
  const skyGrad = new THREE.Mesh(
    new THREE.PlaneGeometry(len + 2.8, winH + 2.2),
    new THREE.MeshBasicMaterial({
      map: windowVistaTex,
      color: '#f2f0ea',
      side: THREE.DoubleSide,
    }),
  );
  skyGrad.position.z = localOut * (wallT / 2 + 1.35);
  vistaNode.add(skyGrad);
  // Subtle wood terrace deck strip outside tall windows for photoreal window depth
  const terrace = new THREE.Mesh(
    new THREE.BoxGeometry(len + 2.4, 0.06, 1.25),
    new THREE.MeshStandardMaterial({ color: '#8d7861', roughness: 0.78 }),
  );
  terrace.position.set(0, -winH / 2 - 0.04, localOut * (wallT / 2 + 0.56));
  vistaNode.add(terrace);
  exteriorVistaGroup.add(vistaNode);

  // Soft pleated woven-linen interior drapes & airy sheer voile curtain
  const curtainZ = inSign * (wallT / 2 + 0.11);
  const drapeH = PLAN.wallH - 0.14;
  const drapeY = drapeH / 2 - (sillH + winH / 2) + 0.03;
  const drapeW = Math.min(0.62, len * 0.28);

  for (const side of [-1, 1]) {
    const drape = new THREE.Mesh(
      createPleatedCurtainGeometry(drapeW, drapeH, 5, 0.042),
      curtainMat,
    );
    drape.position.set(side * (len / 2 - drapeW * 0.22), drapeY, curtainZ);
    drape.castShadow = true;
    drape.receiveShadow = true;
    winGroup.add(drape);
  }

  // Airy pleated sheer panel letting sunlit garden vista breathe softly through
  const sheer = new THREE.Mesh(
    createPleatedCurtainGeometry(len - 0.16, drapeH - 0.04, 10, 0.022),
    sheerMat,
  );
  sheer.position.set(0, drapeY, curtainZ - inSign * 0.042);
  winGroup.add(sheer);

  // Matte black architectural curtain track rod with turned finials & wall brackets
  const rodY = drapeY + drapeH / 2 + 0.03;
  const rodLen = len + 0.52;
  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, rodLen, 14),
    frameMat,
  );
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, rodY, curtainZ);
  winGroup.add(rod);
  for (const side of [-1, 1]) {
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.026, 14), frameMat);
    finial.rotation.z = Math.PI / 2;
    finial.position.set(side * (rodLen / 2 + 0.013), rodY, curtainZ);
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.028, 0.11), frameMat);
    bracket.position.set(side * (len / 2 + 0.12), rodY, curtainZ - inSign * 0.055);
    winGroup.add(finial, bracket);
  }

  winGroup.name = 'WindowUnit';
  winGroup.userData.exportRole = 'House_Doors_And_Windows';
  parent.add(winGroup);
}

function addHingedDoor(
  parent: THREE.Object3D,
  hingePlanX: number,
  hingePlanY: number,
  width: number,
  height: number,
  closedAngleRad: number,
  openAngleRad: number,
  isEntryDoor = false,
  woodMaps?: { map: THREE.Texture; normalMap?: THREE.Texture; roughnessMap?: THREE.Texture; aoMap?: THREE.Texture },
): void {
  const frameMat = new THREE.MeshStandardMaterial({
    color: isEntryDoor ? '#3b2b22' : '#c9c1b4',
    roughness: isEntryDoor ? 0.44 : 0.50,
    metalness: 0.03,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: isEntryDoor ? '#70523c' : '#d6cec2',
    ...(isEntryDoor && woodMaps
      ? {
          map: woodMaps.map,
          normalMap: woodMaps.normalMap,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughnessMap: woodMaps.roughnessMap,
          aoMap: woodMaps.aoMap,
          aoMapIntensity: 0.4,
        }
      : {}),
    roughness: isEntryDoor ? 0.56 : 0.48,
    metalness: 0.02,
  });
  const recessMat = new THREE.MeshStandardMaterial({
    color: isEntryDoor ? '#4e3929' : '#bfb6a7',
    roughness: 0.56,
    metalness: 0.02,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: '#c9a662',
    metalness: 0.92,
    roughness: 0.22,
  });
  const thresholdMat = new THREE.MeshStandardMaterial({ color: '#8f8374', roughness: 0.42, metalness: 0.06 });

  const openingGroup = new THREE.Group();
  openingGroup.position.set(toWorldX(hingePlanX), 0, toWorldZ(hingePlanY));
  openingGroup.rotation.y = closedAngleRad;

  const jambDepth = isEntryDoor ? PLAN.extWallT + 0.03 : PLAN.intWallT + 0.03;
  const casingW = 0.072;
  const casingT = 0.016;

  // Solid inner jamb frame posts & header lining the wall opening
  const jambLeft = new THREE.Mesh(new THREE.BoxGeometry(0.052, height + 0.04, jambDepth), frameMat);
  jambLeft.position.set(0, (height + 0.04) / 2, 0);
  const jambRight = new THREE.Mesh(new THREE.BoxGeometry(0.052, height + 0.04, jambDepth), frameMat);
  jambRight.position.set(width, (height + 0.04) / 2, 0);
  const header = new THREE.Mesh(new THREE.BoxGeometry(width + 0.104, 0.055, jambDepth), frameMat);
  header.position.set(width / 2, height + 0.027, 0);
  jambLeft.receiveShadow = jambRight.receiveShadow = header.receiveShadow = true;
  openingGroup.add(jambLeft, jambRight, header);

  // Profiled door architrave casings wrapping BOTH faces of the wall opening
  for (const side of [-1, 1]) {
    const cz = side * (jambDepth / 2 + casingT / 2);
    const cL = new THREE.Mesh(new THREE.BoxGeometry(casingW, height + casingW + 0.02, casingT), frameMat);
    cL.position.set(-casingW * 0.35, (height + casingW + 0.02) / 2, cz);
    const cR = new THREE.Mesh(new THREE.BoxGeometry(casingW, height + casingW + 0.02, casingT), frameMat);
    cR.position.set(width + casingW * 0.35, (height + casingW + 0.02) / 2, cz);
    const cTop = new THREE.Mesh(new THREE.BoxGeometry(width + casingW * 1.7, casingW, casingT), frameMat);
    cTop.position.set(width / 2, height + casingW * 0.65, cz);
    cL.castShadow = cR.castShadow = cTop.castShadow = true;
    openingGroup.add(cL, cR, cTop);
  }

  // Subtle architectural stone/metal floor threshold
  const thresh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.012, jambDepth + 0.02), thresholdMat);
  thresh.position.set(width / 2, 0.006, 0);
  openingGroup.add(thresh);

  // Leaf hinged at x = 0 with realistic recessed Shaker stiles/rails, 3 barrel hinges & round-rose lever handles
  const leafPivot = new THREE.Group();
  leafPivot.rotation.y = openAngleRad;

  const leafThick = isEntryDoor ? 0.055 : 0.044;
  const leafW = width - 0.03;
  const leafH = height - 0.024;
  const cx = leafW / 2 + 0.015;
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, leafThick - 0.008), recessMat);
  leaf.position.set(cx, leafH / 2 + 0.01, 0);
  leaf.castShadow = true;
  leaf.receiveShadow = true;
  leafPivot.add(leaf);

  // Raised perimeter stiles, top/mid/bottom rails creating genuine 3D recessed panels (NO flat cream stickers!)
  const stileW = 0.115;
  const botRailH = 0.18;
  const midRailH = 0.11;
  const topRailH = 0.115;
  const railZ = 0.006;

  for (const s of [-1, 1]) {
    const faceZ = s * (leafThick / 2 - railZ / 2);
    const lStile = new THREE.Mesh(new THREE.BoxGeometry(stileW, leafH, railZ), doorMat);
    lStile.position.set(0.015 + stileW / 2, leafH / 2 + 0.01, faceZ);
    const rStile = new THREE.Mesh(new THREE.BoxGeometry(stileW, leafH, railZ), doorMat);
    rStile.position.set(leafW + 0.015 - stileW / 2, leafH / 2 + 0.01, faceZ);
    const bRail = new THREE.Mesh(new THREE.BoxGeometry(leafW - stileW * 2, botRailH, railZ), doorMat);
    bRail.position.set(cx, 0.01 + botRailH / 2, faceZ);
    const mRail = new THREE.Mesh(new THREE.BoxGeometry(leafW - stileW * 2, midRailH, railZ), doorMat);
    mRail.position.set(cx, 0.90, faceZ);
    const tRail = new THREE.Mesh(new THREE.BoxGeometry(leafW - stileW * 2, topRailH, railZ), doorMat);
    tRail.position.set(cx, leafH + 0.01 - topRailH / 2, faceZ);
    lStile.receiveShadow = rStile.receiveShadow = bRail.receiveShadow = mRail.receiveShadow = tRail.receiveShadow = true;
    leafPivot.add(lStile, rStile, bRail, mRail, tRail);

    // Subtle beveled inner panel lip framing upper & lower recessed fields
    const innerW = leafW - stileW * 2 - 0.036;
    for (const [py, ph] of [[0.515, 0.62], [1.46, 0.94]] as [number, number][]) {
      const mT = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.018, 0.008), doorMat);
      mT.position.set(cx, py + ph / 2 - 0.009, s * (leafThick / 2 - 0.002));
      const mB = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.018, 0.008), doorMat);
      mB.position.set(cx, py - ph / 2 + 0.009, s * (leafThick / 2 - 0.002));
      leafPivot.add(mT, mB);
    }

    // Brushed brass lever handle on circular rose escutcheon + lower privacy keyhole rose
    const hx = leafW - 0.068;
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.008, 24), brassMat);
    rose.rotation.x = Math.PI / 2;
    rose.position.set(hx, 1.02, s * (leafThick / 2 + 0.004));
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.032, 16), brassMat);
    neck.rotation.x = Math.PI / 2;
    neck.position.set(hx, 1.02, s * (leafThick / 2 + 0.02));
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.118, 16), brassMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(hx - 0.052, 1.02, s * (leafThick / 2 + 0.038));
    const lockRose = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.022, 0.007, 20), brassMat);
    lockRose.rotation.x = Math.PI / 2;
    lockRose.position.set(hx, 0.92, s * (leafThick / 2 + 0.004));
    leafPivot.add(rose, neck, grip, lockRose);
  }

  // 3 brushed brass knuckle barrel hinges along the hinge stile
  for (const hy of [0.34, 1.06, 1.78]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.095, 14), brassMat);
    hinge.position.set(0.016, hy, 0.024);
    leafPivot.add(hinge);
  }

  openingGroup.add(leafPivot);
  openingGroup.name = isEntryDoor ? 'EntryDoorUnit' : 'InteriorDoorUnit';
  openingGroup.userData.exportRole = 'House_Doors_And_Windows';
  parent.add(openingGroup);
}

export function buildFloorPlan(
  textures: TextureLibrary,
  initialFloor: FloorFinishId,
  initialWall: WallColorId,
): FloorPlanRefs {
  const root = new THREE.Group();
  const exteriorVistaGroup = new THREE.Group();
  exteriorVistaGroup.userData.exportSkip = true;
  root.add(exteriorVistaGroup);

  const wallMaterials: THREE.MeshStandardMaterial[] = [];
  const floorMaterials: THREE.MeshStandardMaterial[] = [];
  const downlightBulbs: THREE.MeshStandardMaterial[] = [];
  const windowGlassMaterials: THREE.MeshPhysicalMaterial[] = [];

  // Real CC0 Poly Haven painted limewash plaster PBR maps (normal, roughness, AO — zero vertical striping)
  const plasterPhoto = textures.createPlasterPhotoSet(2.2, 1.5);
  const mainWallMat = new THREE.MeshStandardMaterial({
    color: WALL_HEX[initialWall],
    roughness: 0.96,
    metalness: 0.0,
    normalMap: plasterPhoto.normalMap,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: plasterPhoto.roughnessMap,
    aoMap: plasterPhoto.aoMap,
    aoMapIntensity: 0.38,
  });
  wallMaterials.push(mainWallMat);

  const walnutDoorSet = textures.createWalnutPhotoSet(1.0, 2.0);

  const baseboardMat = new THREE.MeshStandardMaterial({
    color: '#d4ccc0',
    roughness: 0.50,
    metalness: 0.03,
  });

  const windowFrameMat = new THREE.MeshStandardMaterial({
    color: '#151618',
    roughness: 0.34,
    metalness: 0.42,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#e6eff5',
    roughness: 0.03,
    metalness: 0.0,
    transparent: true,
    opacity: 0.15,
    ior: 1.52,
    reflectivity: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.4,
    depthWrite: false,
  });
  windowGlassMaterials.push(glassMat);

  // Real CC0 woven linen/wool normal, roughness & AO maps for soft architectural greige drapes
  const weaveMaps = textures.createFabricWeavePhotoMaps(4, 9);
  const curtainMat = new THREE.MeshPhysicalMaterial({
    color: '#8f8273',
    normalMap: weaveMaps.normalMap,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughnessMap: weaveMaps.roughnessMap,
    aoMap: weaveMaps.aoMap,
    aoMapIntensity: 0.42,
    roughness: 0.96,
    sheen: 0.72,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color('#d9d1c5'),
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const sheerMaps = textures.createFabricWeavePhotoMaps(6, 12);
  const sheerMat = new THREE.MeshPhysicalMaterial({
    color: '#f2eee7',
    normalMap: sheerMaps.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughness: 0.92,
    sheen: 0.45,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const windowVistaTex = textures.createWindowVistaTexture();

  // Real CC0 Poly Haven warm Italian travertine/honed marble stone tiles (diffuse, normal, roughness, AO)
  const bathTileTex = textures.createBathroomWallTile();
  const bathWallMat = new THREE.MeshStandardMaterial({
    map: bathTileTex.map,
    color: '#f4efe6',
    normalMap: bathTileTex.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: bathTileTex.roughnessMap,
    aoMap: bathTileTex.aoMap,
    aoMapIntensity: 0.48,
    roughness: 0.68,
    metalness: 0.02,
  });

  const floorTex = textures.createFloor(initialFloor);
  const mainFloorMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    normalMap: floorTex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: floorTex.roughnessMap,
    aoMap: floorTex.aoMap,
    aoMapIntensity: 0.52,
    roughness: initialFloor === 'calacatta-tile' ? 0.60 : 0.86,
    metalness: 0.02,
  });
  floorMaterials.push(mainFloorMat);

  const bathFloorTex = textures.createBathroomFloorTile();
  const bathFloorMat = new THREE.MeshStandardMaterial({
    map: bathFloorTex.map,
    color: '#cdc3b4',
    normalMap: bathFloorTex.normalMap,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughnessMap: bathFloorTex.roughnessMap,
    aoMap: bathFloorTex.aoMap,
    aoMapIntensity: 0.48,
    roughness: 0.78,
    metalness: 0.02,
  });

  // Outer architectural base plinth slab (under the entire footprint)
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#c9c4bc', roughness: 0.88 });
  const addFloorSlab = (
    px1: number,
    py1: number,
    px2: number,
    py2: number,
    mat: THREE.Material,
    yTop = 0,
  ) => {
    const w = px2 - px1;
    const d = py2 - py1;
    const cx = (px1 + px2) / 2;
    const cy = (py1 + py2) / 2;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d), mat);
    slab.position.set(toWorldX(cx), yTop - 0.11, toWorldZ(cy));
    slab.receiveShadow = true;
    slab.name = 'FloorSlab';
    slab.userData.exportRole = 'House_Floor';
    root.add(slab);
  };

  // Exact polygon floor slabs matching the paper sketch footprint!
  // 1) Living Room (پذیرایی) + Bedroom (اتاق) west strip: x=[0, 3.4], y=[0, 8.5]
  addFloorSlab(PLAN.xWest, PLAN.ySouth, PLAN.xBedRight, PLAN.yNorth, mainFloorMat);
  // 2) Second Hallway (راه رو دوم) lower zone: x=[3.4, 8.2], y=[0, 2.82]
  addFloorSlab(PLAN.xBedRight, PLAN.ySouth, PLAN.xKitchenRight, PLAN.yBathBottom, mainFloorMat);
  // 3) Kitchen (آشپزخانه): x=[5.0, 8.2], y=[2.82, 6.06]
  addFloorSlab(PLAN.xBathRight, PLAN.yBathBottom, PLAN.xKitchenRight, PLAN.yMidNorth, mainFloorMat);
  // 4) First Hallway (راه رو اول): x=[8.2, 13.0], y=[0, 1.16]
  addFloorSlab(PLAN.xKitchenRight, PLAN.ySouth, PLAN.xEast, PLAN.yHallTop, mainFloorMat);
  // 5) Bathroom (سرویس بهداشتی) waterproof tile floor: x=[3.4, 5.0], y=[2.82, 6.06]
  addFloorSlab(PLAN.xBedRight, PLAN.yBathBottom, PLAN.xBathRight, PLAN.yMidNorth, bathFloorMat, 0.004);

  // Subtle architectural stone threshold under bathroom door
  const threshold = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.015, 0.14),
    new THREE.MeshStandardMaterial({ color: '#d8d2c8', roughness: 0.25 }),
  );
  threshold.position.set(toWorldX(4.18), 0.008, toWorldZ(PLAN.yBathBottom));
  threshold.name = 'BathroomThreshold';
  threshold.userData.exportRole = 'House_Floor';
  root.add(threshold);

  // Exterior studio ground plane beneath plinth so dollhouse & window vistas stay grounded
  const extGround = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshStandardMaterial({ color: '#cbc4b9', roughness: 0.96, metalness: 0 }),
  );
  extGround.rotation.x = -Math.PI / 2;
  extGround.position.y = -0.23;
  extGround.receiveShadow = true;
  extGround.userData.exportSkip = true;
  root.add(extGround);

  // Subtle dark underside rim around exterior slabs
  const rimParts: [number, number, number, number][] = [
    [PLAN.xWest, PLAN.ySouth, PLAN.xEast, PLAN.yHallTop],
    [PLAN.xWest, PLAN.yHallTop, PLAN.xKitchenRight, PLAN.yMidNorth],
    [PLAN.xWest, PLAN.yMidNorth, PLAN.xBedRight, PLAN.yNorth],
  ];
  for (const [x1, y1, x2, y2] of rimParts) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(x2 - x1 + 0.22, 0.16, y2 - y1 + 0.22), plinthMat);
    rim.position.set(toWorldX((x1 + x2) / 2), -0.19, toWorldZ((y1 + y2) / 2));
    rim.receiveShadow = true;
    rim.name = 'FoundationPlinth';
    rim.userData.exportRole = 'House_Floor';
    root.add(rim);
  }

  // ==================== EXTERIOR WALLS ====================
  const tExt = PLAN.extWallT;
  const tInt = PLAN.intWallT;
  const H = PLAN.wallH;

  // 1) South exterior wall (13.0m long, y = 0) with wide living room window
  addBoxWall(root, 0, 0, 0.9, 0, tExt, H, mainWallMat, baseboardMat);
  addWindowUnit(
    root,
    exteriorVistaGroup,
    0.9,
    0,
    3.1,
    0,
    0.52,
    1.88,
    tExt,
    mainWallMat,
    baseboardMat,
    windowFrameMat,
    glassMat,
    curtainMat,
    sheerMat,
    windowVistaTex,
    new THREE.Vector3(0, 0, -1),
  );
  // Wide secondary window in راه رو دوم letting daylight reach kitchen!
  addBoxWall(root, 3.1, 0, 4.9, 0, tExt, H, mainWallMat, baseboardMat);
  addWindowUnit(
    root,
    exteriorVistaGroup,
    4.9,
    0,
    7.2,
    0,
    0.65,
    1.75,
    tExt,
    mainWallMat,
    baseboardMat,
    windowFrameMat,
    glassMat,
    curtainMat,
    sheerMat,
    windowVistaTex,
    new THREE.Vector3(0, 0, -1),
  );
  addBoxWall(root, 7.2, 0, 13.0, 0, tExt, H, mainWallMat, baseboardMat);

  // 2) West exterior wall (8.5m long, x = 0) with tall living room window
  addBoxWall(root, 0, 0, 0, 1.85, tExt, H, mainWallMat, baseboardMat);
  addWindowUnit(
    root,
    exteriorVistaGroup,
    0,
    1.85,
    0,
    4.25,
    0.32,
    2.12,
    tExt,
    mainWallMat,
    baseboardMat,
    windowFrameMat,
    glassMat,
    curtainMat,
    sheerMat,
    windowVistaTex,
    new THREE.Vector3(1, 0, 0),
  );
  addBoxWall(root, 0, 4.25, 0, 8.5, tExt, H, mainWallMat, baseboardMat);

  // 3) Bedroom North exterior wall (3.4m wide, y = 8.5) with bright bedroom window
  addBoxWall(root, 0, 8.5, 0.75, 8.5, tExt, H, mainWallMat, baseboardMat);
  addWindowUnit(
    root,
    exteriorVistaGroup,
    0.75,
    8.5,
    2.65,
    8.5,
    0.72,
    1.58,
    tExt,
    mainWallMat,
    baseboardMat,
    windowFrameMat,
    glassMat,
    curtainMat,
    sheerMat,
    windowVistaTex,
    new THREE.Vector3(0, 0, 1),
  );
  addBoxWall(root, 2.65, 8.5, 3.4, 8.5, tExt, H, mainWallMat, baseboardMat);

  // 4) Bedroom East exterior wall (2.44m tall, x = 3.4, y = 6.06 -> 8.5)
  addBoxWall(root, 3.4, 6.06, 3.4, 8.5, tExt, H, mainWallMat, baseboardMat);

  // 5) Bathroom + Kitchen North exterior wall (x = 3.4 -> 8.2, y = 6.06)
  addBoxWall(root, 3.4, 6.06, 5.0, 6.06, tExt, H, mainWallMat, undefined);
  addBoxWall(root, 5.0, 6.06, 8.2, 6.06, tExt, H, mainWallMat, baseboardMat);

  // 6) Kitchen East exterior wall (4.9m tall, x = 8.2, y = 1.16 -> 6.06)
  addBoxWall(root, 8.2, 1.16, 8.2, 6.06, tExt, H, mainWallMat, baseboardMat);

  // 7) First Hallway North exterior wall (4.8m long, x = 8.2 -> 13.0, y = 1.16)
  addBoxWall(root, 8.2, 1.16, 13.0, 1.16, tExt, H, mainWallMat, baseboardMat);

  // 8) First Hallway East wall (entry door spanning ~1.05m opening at x = 13.0, y = 0 -> 1.16)
  const entryH = 2.22;
  addBoxWall(root, 13.0, 0, 13.0, 1.16, tExt, H - entryH, mainWallMat, undefined, entryH);
  // Entry door hinged on South side (y = 0.08), swinging inward (West = +0.34 rad from PI/2)
  addHingedDoor(root, 13.0, 0.08, 1.0, entryH, Math.PI / 2, 0.34, true, walnutDoorSet);

  // ==================== INTERIOR PARTITION WALLS ====================
  // A) Bedroom <-> Living room horizontal partition (y = 6.06, x = 0 -> 3.4)
  // Door opening from x = 2.48 to 3.32 (0.84m wide), swinging inward into bedroom (+Y / -Z)
  addBoxWall(root, 0, 6.06, 2.48, 6.06, tInt, H, mainWallMat, baseboardMat);
  addBoxWall(root, 2.48, 6.06, 3.34, 6.06, tInt, H - 2.15, mainWallMat, undefined, 2.15);
  addBoxWall(root, 3.34, 6.06, 3.4, 6.06, tInt, H, mainWallMat);
  // Hinge at x = 3.30, y = 6.06; leaf runs along -X when closed (angle = Math.PI), swings inward (+Y / -Z)
  addHingedDoor(root, 3.30, 6.06, 0.82, 2.12, Math.PI, -0.52, false);

  // B) Bathroom West wall (separating پذیرایی from سرویس بهداشتی: x = 3.4, y = 2.82 -> 6.06)
  addBoxWall(root, 3.4, 2.82, 3.4, 6.06, tInt, H, mainWallMat, baseboardMat);

  // C) Bathroom East wall (separating سرویس بهداشتی from آشپزخانه: x = 5.0, y = 2.82 -> 6.06)
  addBoxWall(root, 5.0, 2.82, 5.0, 6.06, tInt, H, mainWallMat, baseboardMat);

  // D) Bathroom South wall (y = 2.82, x = 3.4 -> 5.0) with door swinging inward into bathroom
  addBoxWall(root, 3.4, 2.82, 3.72, 2.82, tInt, H, mainWallMat, baseboardMat);
  addBoxWall(root, 3.72, 2.82, 4.56, 2.82, tInt, H - 2.15, mainWallMat, undefined, 2.15);
  addBoxWall(root, 4.56, 2.82, 5.0, 2.82, tInt, H, mainWallMat, baseboardMat);
  addHingedDoor(root, 4.55, 2.82, 0.82, 2.12, Math.PI, -0.45, false);

  // Inner ceramic tile lining inside bathroom (x=3.4..5.0, y=2.82..6.06)
  const lining = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    normalOffsetX: number,
    normalOffsetZ: number,
  ) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const isH = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
    const w = isH ? len : 0.014;
    const d = isH ? 0.014 : len;
    const tile = new THREE.Mesh(new THREE.BoxGeometry(w, H - 0.06, d), bathWallMat);
    tile.position.set(
      toWorldX((x1 + x2) / 2) + normalOffsetX,
      H / 2,
      toWorldZ((y1 + y2) / 2) + normalOffsetZ,
    );
    tile.receiveShadow = true;
    tile.name = 'BathroomWallTile';
    tile.userData.exportRole = 'House_Walls';
    root.add(tile);
  };
  lining(3.46, 6.0, 4.94, 6.0, 0, 0.04); // North bath wall
  lining(3.46, 2.88, 3.46, 6.0, 0.025, 0); // West bath wall
  lining(4.94, 2.88, 4.94, 6.0, -0.025, 0); // East bath wall

  // ==================== CEILING & RECESSED LIGHTING ====================
  const ceilingGroup = new THREE.Group();
  const ceilMat = new THREE.MeshStandardMaterial({
    color: '#faf8f4',
    emissive: '#f1ebe0',
    emissiveIntensity: 0.38,
    roughness: 0.92,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const coveMat = new THREE.MeshStandardMaterial({
    color: '#fff1d6',
    emissive: '#ffdca3',
    emissiveIntensity: 0.85,
    roughness: 0.5,
  });
  downlightBulbs.push(coveMat);

  const addCeilingSlab = (x1: number, y1: number, x2: number, y2: number) => {
    const w = x2 - x1;
    const d = y2 - y1;
    const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), ceilMat);
    s.position.set(toWorldX((x1 + x2) / 2), H + 0.07, toWorldZ((y1 + y2) / 2));
    s.receiveShadow = true;
    s.name = 'CeilingSlab';
    s.userData.exportRole = 'House_Ceiling';
    ceilingGroup.add(s);
  };
  addCeilingSlab(PLAN.xWest, PLAN.ySouth, PLAN.xBedRight, PLAN.yNorth);
  addCeilingSlab(PLAN.xBedRight, PLAN.ySouth, PLAN.xKitchenRight, PLAN.yMidNorth);
  addCeilingSlab(PLAN.xKitchenRight, PLAN.ySouth, PLAN.xEast, PLAN.yHallTop);

  // Subtle ceiling perimeter cornice / gypsum drop tray in living room
  const trayRing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 4.4), ceilMat);
  trayRing.position.set(toWorldX(1.7), H - 0.03, toWorldZ(3.05));
  trayRing.name = 'CeilingTrayLiving';
  trayRing.userData.exportRole = 'House_Ceiling';
  ceilingGroup.add(trayRing);

  // Recessed LED spotlights across all rooms
  const trimMat = new THREE.MeshStandardMaterial({ color: '#e5e2db', roughness: 0.4, metalness: 0.3 });
  const spots: [number, number][] = [
    [1.1, 1.4], [2.3, 1.4], [1.1, 3.0], [2.3, 3.0], [1.1, 4.7], [2.3, 4.7],
    [1.0, 7.25], [2.4, 7.25],
    [4.2, 4.5], [4.2, 3.5],
    [5.9, 4.8], [7.3, 4.8], [5.9, 3.2], [7.3, 3.2],
    [4.5, 1.45], [6.5, 1.45],
    [9.4, 0.58], [10.8, 0.58], [12.1, 0.58],
  ];
  for (const [sx, sy] of spots) {
    const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.02, 16), trimMat);
    trim.position.set(toWorldX(sx), H - 0.008, toWorldZ(sy));
    trim.name = 'DownlightTrim';
    trim.userData.exportRole = 'Lighting_Objects';
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.022, 16), coveMat);
    bulb.position.set(toWorldX(sx), H - 0.011, toWorldZ(sy));
    bulb.name = 'DownlightBulb';
    bulb.userData.exportRole = 'Lighting_Objects';
    ceilingGroup.add(trim, bulb);
  }
  root.add(ceilingGroup);

  // ==================== ROOM LABELS & DIMENSIONS (MATCHES PAPER SKETCH!) ====================
  const labelsGroup = new THREE.Group();
  const roomMarkers: [string, string, number, number][] = [
    ['اتاق خواب', '3.4 × 2.44 m', 1.7, 7.28],
    ['پذیرایی', '3.4 × 6.06 m', 1.7, 3.1],
    ['سرویس بهداشتی', '1.6 × 3.24 m', 4.2, 4.44],
    ['آشپزخانه', '3.2 × 4.9 m', 6.6, 4.15],
    ['راه رو دوم', '4.8 × 2.82 m', 5.8, 1.35],
    ['راه رو اول', '4.8 × 1.1 m', 10.6, 0.58],
  ];
  for (const [title, dim, px, py] of roomMarkers) {
    const tex = textures.createTextLabel(title, dim);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.9, 0.56, 1);
    sprite.position.set(toWorldX(px), 3.35, toWorldZ(py));
    sprite.renderOrder = 20;
    labelsGroup.add(sprite);
  }
  root.add(labelsGroup);

  const dimensionsGroup = new THREE.Group();
  const lineMat = new THREE.LineBasicMaterial({ color: '#d9b571' });
  const addDimLine = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    label: string,
    offsetX = 0,
    offsetY = 0,
  ) => {
    const pts = [
      new THREE.Vector3(toWorldX(x1 + offsetX), 0.14, toWorldZ(y1 + offsetY)),
      new THREE.Vector3(toWorldX(x2 + offsetX), 0.14, toWorldZ(y2 + offsetY)),
    ];
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat);
    dimensionsGroup.add(line);

    const badge = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.createDimensionBadge(label),
        transparent: true,
        depthTest: false,
      }),
    );
    badge.scale.set(1.22, 0.38, 1);
    badge.position.set(
      toWorldX((x1 + x2) / 2 + offsetX),
      0.28,
      toWorldZ((y1 + y2) / 2 + offsetY),
    );
    badge.renderOrder = 21;
    dimensionsGroup.add(badge);
  };

  // Exact paper-sketch measurement callouts:
  addDimLine(0, 0, 13.0, 0, '13 m', 0, -0.78);
  addDimLine(0, 0, 0, 8.5, '8.5 m', -0.82, 0);
  addDimLine(0, 8.5, 3.4, 8.5, '3.4 m', 0, 0.72);
  addDimLine(3.4, 6.06, 3.4, 8.5, '2.44 m', 0.65, 0);
  addDimLine(3.4, 6.06, 5.0, 6.06, '1.6 m', 0, 0.62);
  addDimLine(3.4, 2.82, 3.4, 6.06, '3.24 m', -0.55, 0);
  addDimLine(5.0, 6.06, 8.2, 6.06, '3.2 m', 0, 0.62);
  addDimLine(8.2, 1.16, 8.2, 6.06, '4.9 m', 0.72, 0);
  addDimLine(8.2, 1.16, 13.0, 1.16, '4.8 m', 0, 0.68);
  addDimLine(13.0, 0, 13.0, 1.16, '1.1 m', 0.72, 0);
  root.add(dimensionsGroup);

  // Subtle floor-wall AO shadow strips for grounded architectural depth across rooms
  const aoTex = textures.createWallAOTexture();
  const aoMat = new THREE.MeshBasicMaterial({
    map: aoTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const addAOStrip = (x1: number, y1: number, x2: number, y2: number, dirX: number, dirZ: number) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.28), aoMat);
    strip.rotation.x = -Math.PI / 2;
    const isH = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
    if (!isH) strip.rotation.z = Math.PI / 2;
    if (dirZ < 0) strip.rotation.z = Math.PI;
    if (dirX < 0) strip.rotation.z = -Math.PI / 2;
    strip.position.set(toWorldX((x1 + x2) / 2) + dirX * 0.14, 0.004, toWorldZ((y1 + y2) / 2) + dirZ * 0.14);
    strip.renderOrder = 0;
    strip.userData.exportSkip = true;
    root.add(strip);
  };
  addAOStrip(0.16, 6.00, 3.34, 6.00, 0, 1); // Living N wall
  addAOStrip(0.16, 0.16, 0.16, 6.00, 1, 0); // Living W wall
  addAOStrip(3.34, 2.82, 3.34, 6.00, -1, 0); // Living E wall
  addAOStrip(0.16, 0.16, 12.84, 0.16, 0, -1); // South wall

  return {
    root,
    ceilingGroup,
    exteriorVistaGroup,
    dimensionsGroup,
    labelsGroup,
    wallMaterials,
    floorMaterials,
    downlightBulbs,
    windowGlassMaterials,
  };
}

export function getWallHex(id: WallColorId): string {
  return WALL_HEX[id];
}
