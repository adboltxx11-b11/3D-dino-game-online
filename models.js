// ==========================================
// DINO 3D - HIGH-QUALITY 3D MODELS MODULE
// Detailed Dinos, Saguaro Cacti, Layered Rocks, & Pterodactyl Birds
// ==========================================

const DINO_COLORS = [0x7c3aed, 0x10b981, 0xf59e0b];
const DINO_ACCENTS = [0x5b21b6, 0x047857, 0xb45309];
const DINO_COLOR_HEX = ["#7c3aed", "#10b981", "#f59e0b"];

// Shared Materials for High-FPS Batching
const sharedShadowGeo = new THREE.CircleGeometry(0.85, 16);
const sharedShadowMat = new THREE.MeshBasicMaterial({
  color: 0x000000,
  transparent: true,
  opacity: 0.22
});

// Cactus Materials (Rich Desert Greens + Flower Blooms + Spines)
const cactusMainMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.45, metalness: 0.05 });
const cactusRibMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.5 });
const cactusFlowerMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.3 });
const cactusNeedleMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });

// Rock Materials (Multi-tone Desert Sandstone & Slate)
const rockBaseMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78, flatShading: true });
const rockHighlightMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7, flatShading: true });
const rockDarkMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, flatShading: true });
const desertMossMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.6 });

// Bird (Pterodactyl) Materials
const birdBodyMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4 });
const birdWingMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, side: THREE.DoubleSide });
const birdCrestMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.35 });
const birdBeakMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.3 });
const birdEyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const birdPupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

// ==========================================
// 1. HIGH-QUALITY 3D DINOSAUR
// ==========================================
function createHighQualityDino(mainColor, accentColor, scene) {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: mainColor, roughness: 0.35, metalness: 0.08 });
  const spineMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.4 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const toothMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const clawMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });

  // Torso & Belly
  const torsoMain = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.2, 0.86), bodyMat);
  torsoMain.position.set(0, 1.2, 0);
  group.add(torsoMain);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.95, 0.82), bodyMat);
  chest.position.set(0.35, 1.38, 0);
  chest.rotation.z = -0.22;
  group.add(chest);

  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.95, 0.68), bellyMat);
  belly.position.set(0.55, 1.22, 0);
  belly.rotation.z = -0.18;
  group.add(belly);

  // Back Spines
  for (let i = 0; i < 4; i++) {
    const spine = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 4), spineMat);
    spine.position.set(-0.35 + i * 0.25, 1.88 + (i === 3 ? 0.12 : 0), 0);
    spine.rotation.z = 0.25;
    group.add(spine);
  }

  // Multi-Segment Tail
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.55, 1.15, 0);
  const tail1 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 0.62), bodyMat);
  tail1.position.set(-0.32, 0, 0);
  tail1.rotation.z = 0.15;
  const tail2 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.42), bodyMat);
  tail2.position.set(-0.88, 0.12, 0);
  tail2.rotation.z = 0.25;
  const tailTip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.24, 0.24), spineMat);
  tailTip.position.set(-1.35, 0.24, 0);
  tailTip.rotation.z = 0.32;
  tailGroup.add(tail1, tail2, tailTip);
  group.add(tailGroup);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0.52, 2.05, 0);
  const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.68, 0.78), bodyMat);
  cranium.position.set(0.05, 0.08, 0);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.46, 0.66), bodyMat);
  snout.position.set(0.58, 0.02, 0);
  headGroup.add(cranium, snout);

  const browR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.16), spineMat);
  browR.position.set(0.22, 0.34, 0.36);
  const browL = browR.clone();
  browL.position.z = -0.36;
  headGroup.add(browR, browL);

  const eyeWhiteR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.08), eyeWhiteMat);
  eyeWhiteR.position.set(0.24, 0.16, 0.38);
  const pupilR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.09), pupilMat);
  pupilR.position.set(0.28, 0.16, 0.39);
  const eyeWhiteL = eyeWhiteR.clone();
  eyeWhiteL.position.z = -0.38;
  const pupilL = pupilR.clone();
  pupilL.position.z = -0.39;
  headGroup.add(eyeWhiteR, pupilR, eyeWhiteL, pupilL);

  for (let t = 0; t < 3; t++) {
    const toothR = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 4), toothMat);
    toothR.rotation.x = Math.PI;
    toothR.position.set(0.45 + t * 0.18, -0.22, 0.26);
    const toothL = toothR.clone();
    toothL.position.z = -0.26;
    headGroup.add(toothR, toothL);
  }

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.22, 0.58), bellyMat);
  jaw.position.set(0.38, -0.28, 0);
  headGroup.add(jaw);
  group.add(headGroup);

  // Arms
  function makeArm(zSide) {
    const arm = new THREE.Group();
    arm.position.set(0.65, 1.38, zSide * 0.44);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.16), bodyMat);
    upper.position.set(0.18, -0.05, 0);
    upper.rotation.z = -0.35;
    const claw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.14), clawMat);
    claw.position.set(0.38, -0.14, 0);
    arm.add(upper, claw);
    return arm;
  }
  group.add(makeArm(1), makeArm(-1));

  // Legs
  function makeLeg(zSide) {
    const legPivot = new THREE.Group();
    legPivot.position.set(0, 0.72, zSide * 0.28);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.46, 0.28), bodyMat);
    thigh.position.set(0, -0.15, 0);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.24), spineMat);
    shin.position.set(-0.04, -0.46, 0);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.3), bodyMat);
    foot.position.set(0.1, -0.64, 0);
    const toeClaw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.26), clawMat);
    toeClaw.position.set(0.38, -0.66, 0);
    legPivot.add(thigh, shin, foot, toeClaw);
    return legPivot;
  }

  const legR = makeLeg(1);
  const legL = makeLeg(-1);
  group.add(legR, legL);

  const shadow = new THREE.Mesh(sharedShadowGeo, sharedShadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  scene.add(shadow);

  return { group, legL, legR, tailGroup, jaw, shadow };
}

// ==========================================
// 2. HIGH-QUALITY SAGUARO CACTUS BUILDER
// ==========================================
function buildDetailedCactusStem(height, radius, hasArms, hasFlower) {
  const stemGroup = new THREE.Group();

  // Main Cylinder Trunk + Rounded Top Cap
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.06, height, 10), cactusMainMat);
  trunk.position.y = height / 2;
  const topCap = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), cactusMainMat);
  topCap.position.y = height;
  stemGroup.add(trunk, topCap);

  // Vertical Ribs along Trunk for realistic 3D depth
  for (let r = 0; r < 4; r++) {
    const angle = (r * Math.PI) / 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, height * 0.92, radius * 2.08), cactusRibMat);
    rib.position.y = height * 0.48;
    rib.rotation.y = angle;
    stemGroup.add(rib);
  }

  // White Spine Needles
  for (let s = 0; s < 3; s++) {
    const yPos = height * (0.28 + s * 0.26);
    const needle = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.35, 0.03, 0.03), cactusNeedleMat);
    needle.position.y = yPos;
    needle.rotation.y = s * 0.8;
    stemGroup.add(needle);
  }

  // Saguaro Curved Arms (Left & Right)
  if (hasArms) {
    // Right Arm (+Z)
    const armRHoriz = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.65, radius * 0.68, 0.45, 8), cactusMainMat);
    armRHoriz.rotation.x = Math.PI / 2;
    armRHoriz.position.set(0, height * 0.52, radius + 0.16);
    const armRVert = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.65, height * 0.36, 8), cactusMainMat);
    armRVert.position.set(0, height * 0.52 + height * 0.16, radius + 0.34);
    const armRCap = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.62, 8, 6), cactusMainMat);
    armRCap.position.set(0, height * 0.52 + height * 0.34, radius + 0.34);
    stemGroup.add(armRHoriz, armRVert, armRCap);

    // Left Arm (-Z)
    const armLHoriz = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.65, 0.42, 8), cactusMainMat);
    armLHoriz.rotation.x = Math.PI / 2;
    armLHoriz.position.set(0, height * 0.42, -(radius + 0.15));
    const armLVert = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.6, radius * 0.62, height * 0.32, 8), cactusMainMat);
    armLVert.position.set(0, height * 0.42 + height * 0.14, -(radius + 0.32));
    const armLCap = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.6, 8, 6), cactusMainMat);
    armLCap.position.set(0, height * 0.42 + height * 0.3, -(radius + 0.32));
    stemGroup.add(armLHoriz, armLVert, armLCap);
  }

  // Desert Pink/Red Flower Crown on Top
  if (hasFlower) {
    const flower = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 0.55, 0), cactusFlowerMat);
    flower.position.y = height + radius * 0.95;
    stemGroup.add(flower);
  }

  return stemGroup;
}

// ==========================================
// 3. HIGH-QUALITY LAYERED ROCKS BUILDER
// ==========================================
function buildDetailedRockFormation() {
  const rockGroup = new THREE.Group();

  // Main Jagged Boulder
  const mainBoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.76, 1), rockBaseMat);
  mainBoulder.scale.set(1.15, 0.85, 1.05);
  mainBoulder.position.set(-0.25, 0.52, 0);
  mainBoulder.rotation.set(0.3, 0.5, 0.2);

  // Secondary Craggy Stone
  const sideStone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 0), rockHighlightMat);
  sideStone.scale.set(1.2, 0.78, 0.95);
  sideStone.position.set(0.48, 0.38, 0.14);
  sideStone.rotation.set(-0.2, 0.9, 0.4);

  // Dark Base Pebble & Accent Pebbles
  const darkPebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), rockDarkMat);
  darkPebble.position.set(-0.68, 0.24, -0.25);

  const frontPebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), rockHighlightMat);
  frontPebble.position.set(0.22, 0.18, -0.36);

  // Desert Moss / Grass Tuft
  const moss = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.22, 5), desertMossMat);
  moss.position.set(-0.18, 1.08, 0.05);

  rockGroup.add(mainBoulder, sideStone, darkPebble, frontPebble, moss);
  return rockGroup;
}

// ==========================================
// 4. HIGH-QUALITY PTERODACTYL BIRD BUILDER
// ==========================================
function buildDetailedPterodactyl() {
  const birdGroup = new THREE.Group();

  // Streamlined Aerodynamic Body
  const torso = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.25, 8), birdBodyMat);
  torso.rotation.z = Math.PI / 2;
  birdGroup.add(torso);

  // Head & Cranial Crest
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.28), birdBodyMat);
  head.position.set(-0.62, 0.08, 0);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.58, 4), birdCrestMat);
  crest.rotation.z = -Math.PI / 2.4;
  crest.position.set(-0.35, 0.28, 0);
  birdGroup.add(head, crest);

  // Sharp Pointed Beak (Upper + Lower)
  const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.65, 5), birdBeakMat);
  upperBeak.rotation.z = Math.PI / 2;
  upperBeak.position.set(-1.05, 0.08, 0);
  const lowerBeak = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.52, 4), birdCrestMat);
  lowerBeak.rotation.z = Math.PI / 2;
  lowerBeak.position.set(-0.98, -0.02, 0);
  birdGroup.add(upperBeak, lowerBeak);

  // Eyes (Left & Right)
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.05), birdEyeWhiteMat);
  eyeR.position.set(-0.68, 0.12, 0.14);
  const pupilR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.06), birdPupilMat);
  pupilR.position.set(-0.71, 0.12, 0.145);

  const eyeL = eyeR.clone();
  eyeL.position.z = -0.14;
  const pupilL = pupilR.clone();
  pupilL.position.z = -0.145;
  birdGroup.add(eyeR, pupilR, eyeL, pupilL);

  // Tail Fin
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 4), birdCrestMat);
  tail.rotation.z = -Math.PI / 2;
  tail.position.set(0.78, 0.02, 0);
  birdGroup.add(tail);

  // Articulated Left & Right Wings (Pivoted at Shoulder for Realistic Flapping!)
  const wingRightPivot = new THREE.Group();
  wingRightPivot.position.set(-0.1, 0.08, 0.18);
  const wingRInner = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.72), birdWingMat);
  wingRInner.position.set(0, 0, 0.36);
  const wingRTip = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.65, 3), birdCrestMat);
  wingRTip.rotation.x = Math.PI / 2;
  wingRTip.rotation.y = Math.PI / 2;
  wingRTip.position.set(0.05, 0, 0.88);
  wingRightPivot.add(wingRInner, wingRTip);

  const wingLeftPivot = new THREE.Group();
  wingLeftPivot.position.set(-0.1, 0.08, -0.18);
  const wingLInner = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.72), birdWingMat);
  wingLInner.position.set(0, 0, -0.36);
  const wingLTip = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.65, 3), birdCrestMat);
  wingLTip.rotation.x = -Math.PI / 2;
  wingLTip.rotation.y = Math.PI / 2;
  wingLTip.position.set(0.05, 0, -0.88);
  wingLeftPivot.add(wingLInner, wingLTip);

  birdGroup.add(wingRightPivot, wingLeftPivot);
  birdGroup.userData.wingR = wingRightPivot;
  birdGroup.userData.wingL = wingLeftPivot;

  return birdGroup;
}
