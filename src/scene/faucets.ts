import * as THREE from 'three';
import type { FaucetFinishId, FaucetStyleId } from '../types/design';

export function createFaucetMaterial(finish: FaucetFinishId): THREE.MeshPhysicalMaterial {
  switch (finish) {
    case 'brushed-gold':
      return new THREE.MeshPhysicalMaterial({
        color: '#c9a359',
        metalness: 0.94,
        roughness: 0.22,
        anisotropy: 0.65,
        clearcoat: 0.2,
        clearcoatRoughness: 0.3,
      });
    case 'matte-black':
      return new THREE.MeshPhysicalMaterial({
        color: '#1e2022',
        metalness: 0.35,
        roughness: 0.42,
        clearcoat: 0.12,
        clearcoatRoughness: 0.48,
      });
    case 'brushed-nickel':
      return new THREE.MeshPhysicalMaterial({
        color: '#a8afb5',
        metalness: 0.92,
        roughness: 0.28,
        anisotropy: 0.72,
      });
    case 'chrome':
    default:
      return new THREE.MeshPhysicalMaterial({
        color: '#e0e4e8',
        metalness: 0.98,
        roughness: 0.08,
        clearcoat: 0.4,
        clearcoatRoughness: 0.05,
      });
  }
}

/**
 * Builds one of 5 distinct multi-part sculpted 3D faucets.
 * Pivot is at bottom-center (y = 0, flush with countertop/deck).
 * Spout projects forward along +Z.
 */
export function buildFaucet(
  style: FaucetStyleId,
  finish: FaucetFinishId,
  scale = 1.0,
): THREE.Group {
  const group = new THREE.Group();
  const metal = createFaucetMaterial(finish);
  const darkSeal = new THREE.MeshStandardMaterial({
    color: '#18181a',
    roughness: 0.75,
    metalness: 0.05,
  });
  const aeratorMat = new THREE.MeshStandardMaterial({
    color: '#c2c7cc',
    metalness: 0.85,
    roughness: 0.35,
  });

  if (style === 'spring-industrial') {
    // Escutcheon base ring (LatheGeometry)
    const basePts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.032, 0),
      new THREE.Vector2(0.032, 0.014),
      new THREE.Vector2(0.024, 0.022),
      new THREE.Vector2(0.021, 0.095),
      new THREE.Vector2(0.018, 0.11),
      new THREE.Vector2(0.001, 0.11),
    ];
    const base = new THREE.Mesh(new THREE.LatheGeometry(basePts, 24), metal);
    base.castShadow = true;
    group.add(base);

    // Tall curved industrial hose inside helical coil spring
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.105, 0),
      new THREE.Vector3(0, 0.29, 0.0),
      new THREE.Vector3(0, 0.43, 0.045),
      new THREE.Vector3(0, 0.45, 0.145),
      new THREE.Vector3(0, 0.36, 0.22),
      new THREE.Vector3(0, 0.265, 0.225),
    ]);
    const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 36, 0.0085, 10, false), darkSeal);
    hose.castShadow = true;
    group.add(hose);

    // Real helical coil spring wrapping vertical-to-arch section
    const springPts: THREE.Vector3[] = [];
    const turns = 15;
    const totalPts = turns * 10;
    for (let i = 0; i <= totalPts; i++) {
      const t = i / totalPts;
      const center = hoseCurve.getPoint(0.05 + t * 0.62);
      const tangent = hoseCurve.getTangent(0.05 + t * 0.62).normalize();
      const side = new THREE.Vector3(1, 0, 0);
      const binorm = new THREE.Vector3().crossVectors(tangent, side).normalize();
      const angle = t * turns * Math.PI * 2;
      const r = 0.015;
      springPts.push(
        new THREE.Vector3(
          center.x + side.x * Math.cos(angle) * r + binorm.x * Math.sin(angle) * r,
          center.y + side.y * Math.cos(angle) * r + binorm.y * Math.sin(angle) * r,
          center.z + side.z * Math.cos(angle) * r + binorm.z * Math.sin(angle) * r,
        ),
      );
    }
    const springCurve = new THREE.CatmullRomCurve3(springPts);
    const spring = new THREE.Mesh(new THREE.TubeGeometry(springCurve, 180, 0.0022, 6, false), metal);
    spring.castShadow = true;
    group.add(spring);

    // Horizontal brace arm connecting riser to spray cradle
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.16, 12), metal);
    brace.rotation.x = Math.PI / 2;
    brace.position.set(0, 0.285, 0.085);
    group.add(brace);

    // Spray head cradle ring
    const cradle = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0045, 10, 20), metal);
    cradle.rotation.x = Math.PI / 2;
    cradle.position.set(0, 0.285, 0.218);
    group.add(cradle);

    // Sculpted conical pull-down sprayer nozzle
    const nozzlePts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.022, 0),
      new THREE.Vector2(0.019, 0.032),
      new THREE.Vector2(0.013, 0.072),
      new THREE.Vector2(0.011, 0.085),
      new THREE.Vector2(0.001, 0.085),
    ];
    const nozzle = new THREE.Mesh(new THREE.LatheGeometry(nozzlePts, 20), metal);
    nozzle.position.set(0, 0.195, 0.225);
    nozzle.castShadow = true;
    group.add(nozzle);

    const nozzleFace = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.004, 18), aeratorMat);
    nozzleFace.position.set(0, 0.194, 0.225);
    group.add(nozzleFace);

    // Side pin lever handle
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.036, 16), metal);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(0.032, 0.068, 0);
    group.add(hub);
    const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.095, 10), metal);
    lever.position.set(0.048, 0.112, 0.012);
    lever.rotation.x = 0.22;
    lever.rotation.z = -0.14;
    group.add(lever);
  } else if (style === 'classic-bridge') {
    // Traditional twin-column bridge faucet with curved goose spout and cross handles
    for (const side of [-1, 1]) {
      const colPts = [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(0.031, 0),
        new THREE.Vector2(0.029, 0.012),
        new THREE.Vector2(0.018, 0.025),
        new THREE.Vector2(0.016, 0.072),
        new THREE.Vector2(0.024, 0.088),
        new THREE.Vector2(0.016, 0.112),
        new THREE.Vector2(0.001, 0.112),
      ];
      const col = new THREE.Mesh(new THREE.LatheGeometry(colPts, 20), metal);
      col.position.x = side * 0.085;
      col.castShadow = true;
      group.add(col);

      // Porcelain-white collar cap on classic handles
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.012, 0.012, 16),
        new THREE.MeshStandardMaterial({ color: '#f3f1ec', roughness: 0.18 }),
      );
      cap.position.set(side * 0.085, 0.125, 0);
      group.add(cap);

      // Cross spokes
      const spokeA = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.075, 10), metal);
      spokeA.rotation.z = Math.PI / 2;
      spokeA.position.set(side * 0.085, 0.116, 0);
      group.add(spokeA);
      const spokeB = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.075, 10), metal);
      spokeB.rotation.x = Math.PI / 2;
      spokeB.position.set(side * 0.085, 0.116, 0);
      group.add(spokeB);
    }

    // Horizontal bridge manifold bar
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.175, 16), metal);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.088, 0);
    bar.castShadow = true;
    group.add(bar);

    // Central ornamental collar
    const midCollar = new THREE.Mesh(new THREE.SphereGeometry(0.021, 18, 14), metal);
    midCollar.position.set(0, 0.088, 0);
    group.add(midCollar);

    // Curved classic swan arch
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.09, 0),
      new THREE.Vector3(0, 0.25, 0.01),
      new THREE.Vector3(0, 0.34, 0.09),
      new THREE.Vector3(0, 0.32, 0.175),
      new THREE.Vector3(0, 0.245, 0.205),
    ]);
    const arch = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 32, 0.011, 14, false), metal);
    arch.castShadow = true;
    group.add(arch);

    // Flared bell aerator tip
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, 0.022, 16), metal);
    tip.position.set(0, 0.238, 0.206);
    group.add(tip);
  } else if (style === 'modern-l') {
    // Crisp architectural rectilinear square L-spout
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.012, 0.056), metal);
    plinth.position.y = 0.006;
    group.add(plinth);

    const riser = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.31, 0.036), metal);
    riser.position.y = 0.165;
    riser.castShadow = true;
    group.add(riser);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.215), metal);
    arm.position.set(0, 0.306, 0.098);
    arm.castShadow = true;
    group.add(arm);

    const spoutLip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.022, 0.026), metal);
    spoutLip.position.set(0, 0.285, 0.192);
    group.add(spoutLip);

    const aerator = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.005, 0.018), aeratorMat);
    aerator.position.set(0, 0.273, 0.192);
    group.add(aerator);

    // Flat geometric side lever
    const leverHub = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.026, 0.026), metal);
    leverHub.position.set(0.028, 0.088, 0);
    group.add(leverHub);
    const leverBlade = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.092, 0.022), metal);
    leverBlade.position.set(0.042, 0.125, 0.015);
    leverBlade.rotation.x = 0.25;
    group.add(leverBlade);
  } else if (style === 'waterfall') {
    // Low sculptural modern waterfall flat-blade spout
    const shape = new THREE.Shape();
    shape.moveTo(-0.026, 0);
    shape.lineTo(0.026, 0);
    shape.lineTo(0.022, 0.165);
    shape.lineTo(-0.022, 0.165);
    shape.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.042,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.003,
      bevelThickness: 0.003,
    });
    bodyGeo.translate(0, 0, -0.021);
    const body = new THREE.Mesh(bodyGeo, metal);
    body.rotation.x = 0.14;
    body.castShadow = true;
    group.add(body);

    // Wide open waterfall trough blade
    const trough = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.011, 0.16), metal);
    trough.position.set(0, 0.158, 0.085);
    trough.rotation.x = 0.16;
    trough.castShadow = true;
    group.add(trough);

    // Side rails forming the water channel
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.016, 0.155), metal);
      rail.position.set(s * 0.033, 0.167, 0.084);
      rail.rotation.x = 0.16;
      group.add(rail);
    }

    // Subtle glass-like water film accent inside trough
    const glassStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.056, 0.003, 0.12),
      new THREE.MeshPhysicalMaterial({
        color: '#bfe6f5',
        roughness: 0.06,
        metalness: 0.0,
        transparent: true,
        opacity: 0.55,
      }),
    );
    glassStrip.position.set(0, 0.164, 0.095);
    glassStrip.rotation.x = 0.16;
    group.add(glassStrip);

    // Wide top lever paddle
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.008, 0.095), metal);
    paddle.position.set(0, 0.188, -0.015);
    paddle.rotation.x = -0.18;
    group.add(paddle);
  } else {
    // 'high-arc' minimalist slim tapered pull-out spout
    const basePts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.028, 0),
      new THREE.Vector2(0.025, 0.018),
      new THREE.Vector2(0.019, 0.095),
      new THREE.Vector2(0.015, 0.125),
      new THREE.Vector2(0.001, 0.125),
    ];
    const base = new THREE.Mesh(new THREE.LatheGeometry(basePts, 24), metal);
    base.castShadow = true;
    group.add(base);

    const arcCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.115, 0),
      new THREE.Vector3(0, 0.30, 0.005),
      new THREE.Vector3(0, 0.39, 0.085),
      new THREE.Vector3(0, 0.365, 0.178),
      new THREE.Vector3(0, 0.275, 0.215),
    ]);
    const arc = new THREE.Mesh(new THREE.TubeGeometry(arcCurve, 36, 0.012, 16, false), metal);
    arc.castShadow = true;
    group.add(arc);

    // Magnetic seam collar + pull-out head
    const seam = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0135, 0.004, 18), darkSeal);
    seam.position.set(0, 0.278, 0.214);
    seam.rotation.x = 0.2;
    group.add(seam);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.056, 18), metal);
    head.position.set(0, 0.252, 0.219);
    head.rotation.x = 0.18;
    head.castShadow = true;
    group.add(head);

    // Minimalist rod lever
    const leverBase = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.032, 14), metal);
    leverBase.rotation.z = Math.PI / 2;
    leverBase.position.set(0.025, 0.068, 0);
    group.add(leverBase);
    const leverRod = new THREE.Mesh(new THREE.CylinderGeometry(0.0038, 0.0042, 0.086, 10), metal);
    leverRod.position.set(0.04, 0.106, 0.014);
    leverRod.rotation.x = 0.26;
    group.add(leverRod);
  }

  group.scale.setScalar(scale);
  return group;
}
