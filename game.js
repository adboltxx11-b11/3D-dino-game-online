// ==========================================
// DINO 3D - ULTRA EDITION (BALANCED DIFFICULTY + 120FPS)
// ==========================================

const ROOM_PREFIX = "dino3d-120fps-v4-";
const MAX_PLAYERS = 3;
const REVIVE_SCORE_STEP = 500; // +500 Score required to revive teammates!
const SAFE_ZONE_DURATION = 3.0; // 3 Seconds Safe Zone after landing!

// Device Layout Mode ("pc" | "mobile")
let deviceMode = "pc";

// Game State
let mode = "none";
let isHost = false;
let roomCode = "";
let myId = "local";
let myName = "لاعب 1";
let gamePhase = "menu";

let players = {};
let bannedNames = new Set();
let bannedPeerIds = new Set();
let peer = null;
let hostConn = null;
let clientConns = {};

// Balanced & Fun Difficulty Tuning (Slightly Easier & More Forgiving!)
const GRAVITY = -39.5;         // Slightly floatier jump for easier timing
const JUMP_VELOCITY = 16.6;    // Generous jump height
const BASE_SPEED = 18.5;       // Smoother starting pace (was 22)
const MAX_SPEED = 43.0;        // Controllable top speed (was 56)
const SPEED_ACCEL = 0.48;      // Gradual acceleration (was 0.85)
let gameSpeed = BASE_SPEED;
let isNight = false;
let lastCycleMilestone = 0;

// Safe Zone State (3 seconds after revive)
let safeZoneTimer = 0;

// Obstacles & Seeded RNG
let obstacles = [];
let nextObstacleDist = 30;
let rngSeed = 12345;
function nextRandom() {
  rngSeed = (rngSeed * 1664525 + 1013904223) % 4294967296;
  return rngSeed / 4294967296;
}

// Network Sync Throttle (20Hz lightweight sync while rendering at 120FPS locally)
let lastNetSyncTime = 0;
const NET_SYNC_INTERVAL = 50;
let lastHudUpdateTime = 0;

// Sound Effects (Web Audio API)
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playBeep(freq, duration, type = "square", vol = 0.06) {
  if (audioCtx.state === "suspended") audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(vol, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

// ==========================================
// HIGH-FPS THREE.JS SETUP
// ==========================================
const container = document.getElementById("game-container");
const skyBg = document.getElementById("sky-bg");
let bgScrollX = 0;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 160);
camera.position.set(-7.2, 5.0, 11.2);
camera.lookAt(5.5, 1.4, 0);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  powerPreference: "high-performance"
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false;
container.appendChild(renderer.domElement);

const hemiLight = new THREE.HemisphereLight(0xffffff, 0xb8afa0, 1.1);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
dirLight.position.set(12, 24, 15);
scene.add(dirLight);

// Ground Track
const groundGeo = new THREE.PlaneGeometry(240, 18);
const groundMat = new THREE.MeshLambertMaterial({ color: 0xded6c6 });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.x = 50;
scene.add(ground);

// Ground Speed Stripes (InstancedMesh)
const stripeCount = 40;
const stripeGeo = new THREE.BoxGeometry(1.5, 0.03, 0.16);
const stripeMat = new THREE.MeshBasicMaterial({ color: 0xb0a694 });
const stripeInstanced = new THREE.InstancedMesh(stripeGeo, stripeMat, stripeCount);
const stripePositions = [];
const dummyObj = new THREE.Object3D();

for (let i = 0; i < stripeCount; i++) {
  const x = -12 + i * 3.1;
  const z = (Math.random() - 0.5) * 8.5;
  stripePositions.push({ x, z });
  dummyObj.position.set(x, 0.02, z);
  dummyObj.updateMatrix();
  stripeInstanced.setMatrixAt(i, dummyObj.matrix);
}
scene.add(stripeInstanced);

// Safe Zone Glowing Shield Ring around Dinos
const safeDomeGeo = new THREE.CylinderGeometry(3.8, 3.8, 3.2, 24, 1, true);
const safeDomeMat = new THREE.MeshBasicMaterial({
  color: 0x10b981,
  transparent: true,
  opacity: 0.25,
  side: THREE.DoubleSide
});
const safeZoneDome = new THREE.Mesh(safeDomeGeo, safeDomeMat);
safeZoneDome.position.set(0, 1.6, 0);
safeZoneDome.visible = false;
scene.add(safeZoneDome);

// ==========================================
// DEVICE LAYOUT MODE (PC vs MOBILE)
// ==========================================
function setDeviceMode(newMode) {
  deviceMode = newMode;
  document.body.classList.remove("mode-pc", "mode-mobile");
  document.body.classList.add(`mode-${newMode}`);

  document.getElementById("btn-device-pc").classList.toggle("active", newMode === "pc");
  document.getElementById("btn-device-mobile").classList.toggle("active", newMode === "mobile");

  const hintEl = document.getElementById("controls-hint");
  const mobileControlsEl = document.getElementById("mobile-controls");

  if (newMode === "mobile") {
    hintEl.innerHTML = "التحكم (تلفون): استخدم أزرار <b>القفز</b> و <b>الانحناء</b> أسفل الشاشة";
    camera.fov = 62;
    camera.position.set(-7.8, 5.6, 12.8);
    camera.lookAt(4.8, 1.4, 0);
    if (gamePhase === "playing" || gamePhase === "countdown") {
      mobileControlsEl.classList.remove("hidden");
    }
  } else {
    hintEl.innerHTML = "التحكم (كمبيوتر): <b>Space / سهم فوق</b> للقفز | <b>سهم تحت</b> للانحناء";
    camera.fov = 52;
    camera.position.set(-7.2, 5.0, 11.2);
    camera.lookAt(5.5, 1.4, 0);
    mobileControlsEl.classList.add("hidden");
  }
  camera.updateProjectionMatrix();
}

// Auto-detect small touch screen on first load
if (window.innerWidth <= 768) {
  setDeviceMode("mobile");
}

document.getElementById("btn-device-pc").addEventListener("click", () => setDeviceMode("pc"));
document.getElementById("btn-device-mobile").addEventListener("click", () => setDeviceMode("mobile"));

// Mobile Touch Buttons
const btnTouchJump = document.getElementById("btn-touch-jump");
const btnTouchDuck = document.getElementById("btn-touch-duck");

btnTouchJump.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  triggerLocalInput("jump");
});

btnTouchDuck.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  triggerLocalInput("duck_start");
});
btnTouchDuck.addEventListener("pointerup", (e) => {
  e.preventDefault();
  triggerLocalInput("duck_end");
});
btnTouchDuck.addEventListener("pointerleave", () => {
  triggerLocalInput("duck_end");
});

// ==========================================
// DINO MESH SYNCHRONIZATION
// ==========================================
const dinoMeshes = {};

function syncDinoMeshes() {
  const activeIds = Object.keys(players);

  for (const id of Object.keys(dinoMeshes)) {
    if (!players[id]) {
      scene.remove(dinoMeshes[id].group);
      scene.remove(dinoMeshes[id].shadow);
      delete dinoMeshes[id];
    }
  }

  activeIds.forEach((id, index) => {
    const p = players[id];
    if (!dinoMeshes[id]) {
      const cIdx = p.colorIdx % DINO_COLORS.length;
      dinoMeshes[id] = createHighQualityDino(DINO_COLORS[cIdx], DINO_ACCENTS[cIdx], scene);
      scene.add(dinoMeshes[id].group);
    }
    const dm = dinoMeshes[id];
    const laneZ = (index - (activeIds.length - 1) / 2) * 2.15;
    const lobbyXOffset = gamePhase === "lobby" ? -index * 1.45 : 0;

    dm.group.position.set(lobbyXOffset, p.y, laneZ);
    dm.shadow.position.set(lobbyXOffset, 0.02, laneZ);
    const shadowScale = Math.max(0.35, 1 - p.y * 0.14);
    dm.shadow.scale.set(shadowScale, shadowScale, 1);

    if (p.ducking && p.alive) {
      dm.group.scale.set(1.18, 0.54, 1.05);
    } else {
      dm.group.scale.set(1, 1, 1);
    }

    if (!p.alive && gamePhase === "playing") {
      dm.group.rotation.z = Math.PI / 2;
      dm.group.position.y = 0.45;
    } else {
      dm.group.rotation.z = 0;
    }
  });
}

// ==========================================
// HIGH-QUALITY OBSTACLE SPAWNER
// ==========================================
function clearObstacles() {
  obstacles.forEach((o) => scene.remove(o.mesh));
  obstacles = [];
}

function spawnObstacle(type, zLane, xPos = 68) {
  let obsGroup = new THREE.Group();
  let width = 0.9;
  let height = 1.65;
  let yBase = 0;

  if (type === "cactus_small") {
    obsGroup = buildDetailedCactusStem(1.62, 0.28, true, true);
    width = 0.75;
    height = 1.62;
  } else if (type === "cactus_tall") {
    obsGroup = buildDetailedCactusStem(2.1, 0.32, true, false);
    width = 0.82;
    height = 2.1;
  } else if (type === "cactus_cluster") {
    const c1 = buildDetailedCactusStem(1.85, 0.26, true, true);
    c1.position.x = -0.45;
    const c2 = buildDetailedCactusStem(1.45, 0.23, false, true);
    c2.position.set(0.45, 0, 0.15);
    obsGroup.add(c1, c2);
    width = 1.45;
    height = 1.85;
  } else if (type === "rock_wide") {
    obsGroup = buildDetailedRockFormation();
    width = 1.38;
    height = 1.15;
  } else if (type === "bird_high" || type === "bird_mid" || type === "bird_low") {
    obsGroup = buildDetailedPterodactyl();
    // Generous clearance: high birds can be ducked easily; low birds can be jumped easily
    yBase = type === "bird_high" ? 1.95 : type === "bird_mid" ? 1.42 : 0.75;
    width = 1.15;
    height = 0.58;
  }

  obsGroup.position.set(xPos, yBase, zLane);
  scene.add(obsGroup);
  obstacles.push({
    mesh: obsGroup,
    type,
    x: xPos,
    y: yBase,
    z: zLane,
    width,
    height,
  });
}

function spawnWaveForAllLanes(playerArr, xPos = 68) {
  const types = ["cactus_small", "cactus_tall", "cactus_cluster", "rock_wide"];
  // Birds start appearing smoothly once speed exceeds 21
  if (gameSpeed > 21) {
    types.push("bird_high", "bird_mid", "bird_low");
  }
  const chosenType = types[Math.floor(nextRandom() * types.length)];

  playerArr.forEach((_, idx) => {
    const laneZ = (idx - (playerArr.length - 1) / 2) * 2.15;
    spawnObstacle(chosenType, laneZ, xPos);
  });

  // Slightly wider gap between obstacles for comfortable, fun gameplay
  nextObstacleDist = 25 + nextRandom() * 14 + gameSpeed * 0.34;
}

// ==========================================
// DAY / NIGHT CYCLE
// ==========================================
function setDayNight(night) {
  isNight = night;
  const hudTime = document.getElementById("time-indicator");
  if (isNight) {
    skyBg.classList.remove("day");
    skyBg.classList.add("night");
    groundMat.color.setHex(0x1e293b);
    stripeMat.color.setHex(0x475569);
    hemiLight.intensity = 0.7;
    dirLight.intensity = 0.5;
    hudTime.textContent = "🌙 ليل";
  } else {
    skyBg.classList.remove("night");
    skyBg.classList.add("day");
    groundMat.color.setHex(0xded6c6);
    stripeMat.color.setHex(0xb0a694);
    hemiLight.intensity = 1.1;
    dirLight.intensity = 0.85;
    hudTime.textContent = "☀️ نهار";
  }
}

// ==========================================
// UI & MENU NAVIGATION
// ==========================================
function showScreen(screenId) {
  document.querySelectorAll(".overlay-screen").forEach((s) => s.classList.add("hidden"));
  if (screenId) document.getElementById(screenId).classList.remove("hidden");

  const mobileControlsEl = document.getElementById("mobile-controls");
  if (!screenId && deviceMode === "mobile" && (gamePhase === "playing" || gamePhase === "countdown")) {
    mobileControlsEl.classList.remove("hidden");
  } else {
    mobileControlsEl.classList.add("hidden");
  }
}

function getInputName() {
  return document.getElementById("player-name-input").value.trim() || "لاعب";
}

document.getElementById("btn-single").addEventListener("click", () => {
  myName = getInputName();
  mode = "single";
  isHost = true;
  myId = "single_player";
  rngSeed = Date.now() % 100000;
  players = {
    [myId]: {
      id: myId,
      name: myName,
      colorIdx: 0,
      ready: true,
      alive: true,
      score: 0,
      y: 0,
      vy: 0,
      ducking: false,
      reviveTarget: null,
    },
  };
  startGameplay();
});

document.getElementById("btn-online").addEventListener("click", () => {
  myName = getInputName();
  mode = "online";
  showScreen("screen-online-choice");
});

document.getElementById("btn-back-main").addEventListener("click", () => showScreen("screen-main"));
document.getElementById("btn-back-online").addEventListener("click", () => showScreen("screen-online-choice"));

const pinBoxes = Array.from(document.querySelectorAll(".pin-box"));
pinBoxes.forEach((box, idx) => {
  box.addEventListener("input", () => {
    box.value = box.value.replace(/[^0-9]/g, "");
    if (box.value && idx < 4) pinBoxes[idx + 1].focus();
  });
  box.addEventListener("keydown", (e) => {
    if (e.key === "Backspace" && !box.value && idx > 0) pinBoxes[idx - 1].focus();
  });
  box.addEventListener("paste", (e) => {
    e.preventDefault();
    const digits = (e.clipboardData.getData("text") || "").replace(/[^0-9]/g, "").slice(0, 5);
    digits.split("").forEach((d, i) => {
      if (pinBoxes[i]) pinBoxes[i].value = d;
    });
    if (digits.length > 0) pinBoxes[Math.min(digits.length, 4)].focus();
  });
});

document.getElementById("btn-join-room-menu").addEventListener("click", () => {
  pinBoxes.forEach((b) => (b.value = ""));
  document.getElementById("join-error").classList.add("hidden");
  showScreen("screen-join");
  pinBoxes[0].focus();
});

// ==========================================
// LIGHTWEIGHT P2P MULTIPLAYER
// ==========================================
function generate5DigitCode() {
  return Math.floor(10000 + Math.random() * 90000).toString();
}

function cleanupNetwork() {
  if (peer) {
    peer.destroy();
    peer = null;
  }
  hostConn = null;
  clientConns = {};
  players = {};
  safeZoneTimer = 0;
  safeZoneDome.visible = false;
  syncDinoMeshes();
}

document.getElementById("btn-create-room").addEventListener("click", () => {
  cleanupNetwork();
  isHost = true;
  bannedNames.clear();
  bannedPeerIds.clear();
  attemptCreateHost();
});

function attemptCreateHost() {
  roomCode = generate5DigitCode();
  peer = new Peer(ROOM_PREFIX + roomCode);

  peer.on("open", (id) => {
    myId = id;
    players[myId] = {
      id: myId,
      name: myName,
      colorIdx: 0,
      ready: false,
      alive: true,
      score: 0,
      y: 0,
      vy: 0,
      ducking: false,
      reviveTarget: null,
    };
    enterLobbyUI();
  });

  peer.on("error", (err) => {
    if (err.type === "unavailable-id") {
      peer.destroy();
      attemptCreateHost();
    } else {
      alert("خطأ في الاتصال: " + err.type);
    }
  });

  peer.on("connection", (conn) => {
    conn.on("data", (data) => handleHostReceive(conn, data));
    conn.on("close", () => {
      if (players[conn.peer]) {
        delete players[conn.peer];
        delete clientConns[conn.peer];
        broadcastLobbyState();
      }
    });
  });
}

function handleHostReceive(conn, msg) {
  if (msg.type === "join_request") {
    const count = Object.keys(players).length;
    if (bannedPeerIds.has(conn.peer) || bannedNames.has(msg.name)) {
      conn.send({ type: "join_rejected", reason: "تم حظرك (Ban) من هذه الغرفة!" });
      setTimeout(() => conn.close(), 250);
      return;
    }
    if (count >= MAX_PLAYERS) {
      conn.send({ type: "join_rejected", reason: "الغرفة ممتلئة (الحد الأقصى 3 لاعبين)." });
      setTimeout(() => conn.close(), 250);
      return;
    }
    if (gamePhase !== "lobby") {
      conn.send({ type: "join_rejected", reason: "الجولة جارية حالياً، انتظر انتهاءها." });
      setTimeout(() => conn.close(), 250);
      return;
    }

    const usedColors = new Set(Object.values(players).map((p) => p.colorIdx));
    let colorIdx = 0;
    while (usedColors.has(colorIdx)) colorIdx++;

    clientConns[conn.peer] = conn;
    players[conn.peer] = {
      id: conn.peer,
      name: msg.name,
      colorIdx,
      ready: false,
      alive: true,
      score: 0,
      y: 0,
      vy: 0,
      ducking: false,
      reviveTarget: null,
    };

    conn.send({ type: "join_accepted", roomCode });
    broadcastLobbyState();
  } else if (msg.type === "toggle_ready") {
    if (players[conn.peer]) {
      players[conn.peer].ready = !players[conn.peer].ready;
      broadcastLobbyState();
      checkAllReadyToStart();
    }
  } else if (msg.type === "player_input") {
    applyPlayerInput(conn.peer, msg.action);
    broadcastExcept(conn.peer, { type: "remote_input", id: conn.peer, action: msg.action });
  } else if (msg.type === "play_same_team") {
    if (players[conn.peer]) {
      players[conn.peer].ready = false;
      gamePhase = "lobby";
      enterLobbyUI();
      broadcastLobbyState();
    }
  }
}

function broadcastExcept(excludeId, payload) {
  for (const [pid, c] of Object.entries(clientConns)) {
    if (pid !== excludeId && c.open) c.send(payload);
  }
}

function broadcastAll(payload) {
  for (const c of Object.values(clientConns)) {
    if (c.open) c.send(payload);
  }
}

document.getElementById("btn-submit-join").addEventListener("click", () => {
  const code = pinBoxes.map((b) => b.value).join("");
  const errEl = document.getElementById("join-error");
  if (code.length !== 5 || !/^\d{5}$/.test(code)) {
    errEl.textContent = "يرجى إدخال 5 أرقام صحيحة.";
    errEl.classList.remove("hidden");
    return;
  }
  errEl.classList.add("hidden");
  connectToHostRoom(code);
});

function connectToHostRoom(code) {
  cleanupNetwork();
  isHost = false;
  roomCode = code;
  const errEl = document.getElementById("join-error");
  errEl.textContent = "جاري الاتصال بالغرفة...";
  errEl.classList.remove("hidden");

  peer = new Peer();
  peer.on("open", (id) => {
    myId = id;
    hostConn = peer.connect(ROOM_PREFIX + code, { reliable: true });

    hostConn.on("open", () => {
      hostConn.send({ type: "join_request", name: myName });
    });

    hostConn.on("data", (msg) => {
      if (msg.type === "join_rejected") {
        errEl.textContent = msg.reason;
        errEl.classList.remove("hidden");
        cleanupNetwork();
      } else if (msg.type === "join_accepted") {
        errEl.classList.add("hidden");
        enterLobbyUI();
      } else if (msg.type === "kicked") {
        alert(msg.reason || "تم طردك من الغرفة.");
        cleanupNetwork();
        showScreen("screen-main");
      } else if (msg.type === "lobby_state") {
        players = msg.players;
        if (gamePhase !== "lobby") {
          gamePhase = "lobby";
          enterLobbyUI();
        }
        renderLobbyPlayers();
        syncDinoMeshes();
      } else if (msg.type === "start_countdown") {
        players = msg.players;
        rngSeed = msg.seed;
        runCountdownAndStart();
      } else if (msg.type === "remote_input") {
        if (msg.id !== myId) applyPlayerInput(msg.id, msg.action);
      } else if (msg.type === "sync_snapshot") {
        gameSpeed = msg.speed;
        safeZoneTimer = msg.safeTimer || 0;
        if (isNight !== msg.night) setDayNight(msg.night);
        for (const [pid, sp] of Object.entries(msg.p)) {
          if (players[pid]) {
            players[pid].alive = sp.a;
            players[pid].score = sp.s;
            players[pid].reviveTarget = sp.rt;
            if (pid !== myId) {
              players[pid].y = sp.y;
              players[pid].vy = sp.vy;
              players[pid].ducking = sp.d;
            }
          }
        }
        if (msg.reviveEvent) {
          clearObstacles(); // Clear track for the 3-second safe zone!
          nextObstacleDist = gameSpeed * SAFE_ZONE_DURATION;
          playBeep(980, 0.22, "sine", 0.1);
        }
      } else if (msg.type === "game_over") {
        players = msg.players;
        showGameOverScreen();
      }
    });

    hostConn.on("close", () => {
      if (gamePhase !== "menu") {
        alert("انقطع الاتصال بصاحب الغرفة.");
        cleanupNetwork();
        showScreen("screen-main");
      }
    });
  });

  peer.on("error", () => {
    errEl.textContent = "لم يتم العثور على غرفة بهذا الكود!";
    errEl.classList.remove("hidden");
  });
}

// ==========================================
// LOBBY UI & HOST KICK / BAN
// ==========================================
function enterLobbyUI() {
  gamePhase = "lobby";
  safeZoneTimer = 0;
  safeZoneDome.visible = false;
  document.getElementById("hud").classList.add("hidden");
  document.getElementById("room-code-display").textContent = roomCode;
  showScreen("screen-lobby");
  setDayNight(false);
  clearObstacles();
  renderLobbyPlayers();
  syncDinoMeshes();
}

function broadcastLobbyState() {
  renderLobbyPlayers();
  syncDinoMeshes();
  broadcastAll({ type: "lobby_state", players });
}

function renderLobbyPlayers() {
  const list = document.getElementById("lobby-players-list");
  list.innerHTML = "";
  const arr = Object.values(players);

  document.getElementById("lobby-status-text").textContent =
    `اللاعبون المتصلون (${arr.length}/${MAX_PLAYERS}) — اضغط Ready للبدء`;

  arr.forEach((p, idx) => {
    const row = document.createElement("div");
    row.className = "player-row";
    const isRoomCreator = idx === 0;
    const colorHex = DINO_COLOR_HEX[p.colorIdx % DINO_COLOR_HEX.length];

    let actionsHTML = `
      <span class="ready-badge ${p.ready ? "yes" : "no"}">
        ${p.ready ? "جاهز ✔" : "غير جاهز"}
      </span>
    `;

    if (isHost && p.id !== myId) {
      actionsHTML += `
        <div class="host-actions">
          <button class="btn-kick" onclick="hostKickPlayer('${p.id}', false)">طرد (Kick)</button>
          <button class="btn-ban" onclick="hostKickPlayer('${p.id}', true)">حظر (Ban)</button>
        </div>
      `;
    }

    row.innerHTML = `
      <div class="player-info">
        <span class="color-dot" style="background:${colorHex}"></span>
        <span>${p.name} ${isRoomCreator ? "👑" : ""} ${p.id === myId ? "(أنت)" : ""}</span>
      </div>
      <div style="display:flex;align-items:center;gap:8px;">${actionsHTML}</div>
    `;
    list.appendChild(row);
  });

  const me = players[myId];
  const readyBtn = document.getElementById("btn-ready");
  if (me && me.ready) {
    readyBtn.classList.add("ready-active");
    readyBtn.textContent = "✅ تم الاستعداد (اضغط للإلغاء)";
  } else {
    readyBtn.classList.remove("ready-active");
    readyBtn.textContent = "✅ Ready (جاهز)";
  }
}

window.hostKickPlayer = function (targetId, isBan) {
  if (!isHost || !clientConns[targetId]) return;
  const targetPlayer = players[targetId];
  if (isBan && targetPlayer) {
    bannedPeerIds.add(targetId);
    bannedNames.add(targetPlayer.name);
  }
  clientConns[targetId].send({
    type: "kicked",
    reason: isBan ? "تم حظرك (Ban) من الغرفة." : "تم طردك من الغرفة.",
  });
  setTimeout(() => {
    if (clientConns[targetId]) clientConns[targetId].close();
  }, 150);
};

document.getElementById("btn-ready").addEventListener("click", () => {
  if (isHost) {
    players[myId].ready = !players[myId].ready;
    broadcastLobbyState();
    checkAllReadyToStart();
  } else if (hostConn) {
    hostConn.send({ type: "toggle_ready" });
  }
});

document.getElementById("btn-copy-code").addEventListener("click", () => {
  navigator.clipboard.writeText(roomCode);
  const btn = document.getElementById("btn-copy-code");
  btn.textContent = "تم النسخ ✔";
  setTimeout(() => (btn.textContent = "نسخ الكود"), 1400);
});

document.getElementById("btn-leave-lobby").addEventListener("click", () => {
  cleanupNetwork();
  showScreen("screen-main");
});

function checkAllReadyToStart() {
  if (!isHost) return;
  const arr = Object.values(players);
  if (arr.length >= 1 && arr.every((p) => p.ready)) {
    rngSeed = Math.floor(Math.random() * 999999) + 1;
    broadcastAll({ type: "start_countdown", players, seed: rngSeed });
    runCountdownAndStart();
  }
}

// ==========================================
// COUNTDOWN & GAMEPLAY START
// ==========================================
function runCountdownAndStart() {
  gamePhase = "countdown";
  showScreen(null);
  document.getElementById("hud").classList.remove("hidden");
  document.getElementById("revive-banner").classList.add("hidden");
  document.getElementById("safezone-banner").classList.add("hidden");

  Object.values(players).forEach((p) => {
    p.alive = true;
    p.score = 0;
    p.y = 0;
    p.vy = 0;
    p.ducking = false;
    p.reviveTarget = null;
  });
  syncDinoMeshes();
  updateHUD();

  const cdEl = document.getElementById("countdown-overlay");
  cdEl.classList.remove("hidden");
  let count = 3;
  cdEl.textContent = count;
  playBeep(520, 0.1);

  const timer = setInterval(() => {
    count--;
    if (count > 0) {
      cdEl.textContent = count;
      playBeep(520, 0.1);
    } else {
      clearInterval(timer);
      cdEl.classList.add("hidden");
      playBeep(880, 0.18);
      startGameplay();
    }
  }, 800);
}

function startGameplay() {
  gamePhase = "playing";
  showScreen(null);
  document.getElementById("hud").classList.remove("hidden");
  document.getElementById("revive-banner").classList.add("hidden");
  document.getElementById("safezone-banner").classList.add("hidden");

  gameSpeed = BASE_SPEED;
  safeZoneTimer = 0;
  safeZoneDome.visible = false;
  lastCycleMilestone = 0;
  nextObstacleDist = 30;
  clearObstacles();
  setDayNight(false);

  Object.values(players).forEach((p) => {
    p.alive = true;
    p.score = 0;
    p.y = 0;
    p.vy = 0;
    p.ducking = false;
    p.reviveTarget = null;
  });
  syncDinoMeshes();
  updateHUD();
}

// ==========================================
// ZERO-LATENCY CLIENT-PREDICTED INPUTS
// ==========================================
function applyPlayerInput(playerId, action) {
  const p = players[playerId];
  if (!p || !p.alive || gamePhase !== "playing") return;

  if (action === "jump") {
    // Allow slightly forgiving jump buffer when very close to ground (p.y <= 0.12)
    if (p.y <= 0.12) {
      p.y = 0;
      p.vy = JUMP_VELOCITY;
      p.ducking = false;
      if (playerId === myId) playBeep(640, 0.08, "sine");
    }
  } else if (action === "duck_start") {
    p.ducking = true;
    if (p.y > 0) p.vy -= 19;
  } else if (action === "duck_end") {
    p.ducking = false;
  }
}

function triggerLocalInput(action) {
  if (gamePhase !== "playing") return;
  applyPlayerInput(myId, action);

  if (mode === "online") {
    if (isHost) {
      broadcastAll({ type: "remote_input", id: myId, action });
    } else if (hostConn && hostConn.open) {
      hostConn.send({ type: "player_input", action });
    }
  }
}

window.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
    if (gamePhase === "playing") {
      e.preventDefault();
      triggerLocalInput("jump");
    }
  } else if (e.code === "ArrowDown" || e.code === "KeyS") {
    if (gamePhase === "playing") {
      e.preventDefault();
      triggerLocalInput("duck_start");
    }
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "ArrowDown" || e.code === "KeyS") {
    triggerLocalInput("duck_end");
  }
});

// ==========================================
// HUD & GAME OVER
// ==========================================
function updateHUD() {
  const board = document.getElementById("players-scoreboard");
  board.innerHTML = "";
  const arr = Object.values(players);

  arr.forEach((p) => {
    const pill = document.createElement("div");
    pill.className = `score-pill ${p.alive ? "" : "dead"}`;
    const colorHex = DINO_COLOR_HEX[p.colorIdx % DINO_COLOR_HEX.length];
    const formattedScore = String(Math.floor(p.score)).padStart(5, "0");
    pill.innerHTML = `
      <span class="color-dot" style="background:${colorHex}"></span>
      <span>${p.name}</span>
      <span>${formattedScore}</span>
      <span>${p.alive ? "" : "💀"}</span>
    `;
    board.appendChild(pill);
  });

  document.getElementById("speed-indicator").textContent =
    `السرعة: ${(gameSpeed / BASE_SPEED).toFixed(1)}x`;

  // Revive (+500 Score) Banner
  const deadPlayers = arr.filter((p) => !p.alive);
  const alivePlayers = arr.filter((p) => p.alive);
  const banner = document.getElementById("revive-banner");

  if (mode === "online" && deadPlayers.length > 0 && alivePlayers.length > 0) {
    const survivor = alivePlayers[0];
    const target = survivor.reviveTarget || (survivor.score + REVIVE_SCORE_STEP);
    const needed = Math.max(0, Math.ceil(target - survivor.score));
    banner.textContent = `⚡ ${survivor.name} لازم يوصل لـ ${Math.ceil(target)} سكور (باقي ${needed}) عشان ينزل صحابه في نفس المكان!`;
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }

  // 3-Second Safe Zone Banner
  const safeBanner = document.getElementById("safezone-banner");
  if (safeZoneTimer > 0) {
    safeBanner.textContent = `🛡️ منطقة آمنة: ${safeZoneTimer.toFixed(1)} ثانية`;
    safeBanner.classList.remove("hidden");
  } else {
    safeBanner.classList.add("hidden");
  }
}

function showGameOverScreen() {
  gamePhase = "gameover";
  safeZoneTimer = 0;
  safeZoneDome.visible = false;
  playBeep(170, 0.3, "sawtooth", 0.1);
  showScreen("screen-gameover");

  const scoresBox = document.getElementById("gameover-scores");
  scoresBox.innerHTML = "";
  Object.values(players)
    .sort((a, b) => b.score - a.score)
    .forEach((p) => {
      const row = document.createElement("div");
      row.className = "go-row";
      row.innerHTML = `<span>${p.name}</span><span>${Math.floor(p.score)} نقطة</span>`;
      scoresBox.appendChild(row);
    });

  if (mode === "single") {
    document.getElementById("gameover-single-actions").classList.remove("hidden");
    document.getElementById("gameover-online-actions").classList.add("hidden");
  } else {
    document.getElementById("gameover-single-actions").classList.add("hidden");
    document.getElementById("gameover-online-actions").classList.remove("hidden");
  }
}

document.getElementById("btn-restart-single").addEventListener("click", () => startGameplay());
document.getElementById("btn-home-single").addEventListener("click", () => {
  cleanupNetwork();
  showScreen("screen-main");
});
document.getElementById("btn-leave-team").addEventListener("click", () => {
  cleanupNetwork();
  showScreen("screen-main");
});
document.getElementById("btn-play-same-team").addEventListener("click", () => {
  if (isHost) {
    players[myId].ready = false;
    enterLobbyUI();
    broadcastLobbyState();
  } else if (hostConn) {
    hostConn.send({ type: "play_same_team" });
    enterLobbyUI();
  }
});
document.getElementById("btn-quit-game").addEventListener("click", () => {
  cleanupNetwork();
  showScreen("screen-main");
});

// ==========================================
// 120FPS+ UNLOCKED RENDER & SIMULATION LOOP
// ==========================================
let lastTime = performance.now();
let runAnimTimer = 0;
let fpsFrames = 0;
let fpsLastCheck = performance.now();
const fpsEl = document.getElementById("fps-indicator");

function animate(now) {
  requestAnimationFrame(animate);

  fpsFrames++;
  if (now - fpsLastCheck >= 500) {
    const currentFps = Math.round((fpsFrames * 1000) / (now - fpsLastCheck));
    fpsEl.textContent = `FPS: ${currentFps}`;
    fpsFrames = 0;
    fpsLastCheck = now;
  }

  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  // Dino Animations
  runAnimTimer += dt * (gamePhase === "playing" ? gameSpeed * 0.95 : 4.5);
  Object.values(players).forEach((p) => {
    const dm = dinoMeshes[p.id];
    if (!dm) return;
    if (gamePhase === "playing" && p.alive && p.y <= 0.01) {
      dm.legL.rotation.z = Math.sin(runAnimTimer) * 0.72;
      dm.legR.rotation.z = -Math.sin(runAnimTimer) * 0.72;
      dm.tailGroup.rotation.y = Math.sin(runAnimTimer * 0.5) * 0.14;
      dm.jaw.rotation.z = Math.abs(Math.sin(runAnimTimer * 0.5)) * 0.12;
    } else {
      dm.legL.rotation.z = 0;
      dm.legR.rotation.z = 0;
      dm.tailGroup.rotation.y = Math.sin(now * 0.004) * 0.08;
    }
  });

  // Realistic Pterodactyl Dual-Wing Flapping
  for (let i = 0; i < obstacles.length; i++) {
    const ud = obstacles[i].mesh.userData;
    if (ud.wingR && ud.wingL) {
      const flapAngle = Math.sin(now * 0.015) * 0.55;
      ud.wingR.rotation.x = flapAngle;
      ud.wingL.rotation.x = -flapAngle;
    }
  }

  if (gamePhase === "playing") {
    gameSpeed = Math.min(MAX_SPEED, gameSpeed + dt * SPEED_ACCEL);
    const moveStep = gameSpeed * dt;

    // Safe Zone Timer Countdown
    if (safeZoneTimer > 0) {
      safeZoneTimer = Math.max(0, safeZoneTimer - dt);
      safeZoneDome.visible = true;
      safeZoneDome.rotation.y += dt * 2.5;
      safeZoneMat.opacity = 0.16 + Math.sin(now * 0.015) * 0.08;
    } else {
      safeZoneDome.visible = false;
    }

    // Scroll Repeating Image Background
    bgScrollX -= moveStep * 8;
    skyBg.style.backgroundPositionX = `${bgScrollX}px`;

    // Update Instanced Ground Stripes
    for (let i = 0; i < stripeCount; i++) {
      stripePositions[i].x -= moveStep;
      if (stripePositions[i].x < -15) stripePositions[i].x += 124;
      dummyObj.position.set(stripePositions[i].x, 0.02, stripePositions[i].z);
      dummyObj.updateMatrix();
      stripeInstanced.setMatrixAt(i, dummyObj.matrix);
    }
    stripeInstanced.instanceMatrix.needsUpdate = true;

    const playerArr = Object.values(players);

    // Physics & Score Progression
    playerArr.forEach((p) => {
      if (!p.alive) return;
      p.score += moveStep * 0.72; // Slightly faster score gain so +500 revive feels rewarding!

      const cycle = Math.floor(p.score / 700);
      if (cycle > lastCycleMilestone) {
        lastCycleMilestone = cycle;
        setDayNight(cycle % 2 === 1);
      }

      if (p.y > 0 || p.vy > 0) {
        p.y += p.vy * dt;
        p.vy += GRAVITY * dt;
        if (p.y <= 0) {
          p.y = 0;
          p.vy = 0;
        }
      }
    });

    // Spawn Obstacles ONLY when Safe Zone is inactive
    if (safeZoneTimer <= 0) {
      nextObstacleDist -= moveStep;
      if (nextObstacleDist <= 0) {
        spawnWaveForAllLanes(playerArr, 68);
      }
    }

    // Move Obstacles & Check Fair Hitbox Collisions (Disabled during 3s Safe Zone)
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const obs = obstacles[i];
      obs.x -= moveStep;
      obs.mesh.position.x = obs.x;

      if (obs.x < -18) {
        scene.remove(obs.mesh);
        obstacles.splice(i, 1);
        continue;
      }

      if (isHost && safeZoneTimer <= 0) {
        playerArr.forEach((p, idx) => {
          if (!p.alive) return;
          const laneZ = (idx - (playerArr.length - 1) / 2) * 2.15;
          if (Math.abs(obs.z - laneZ) > 0.6) return;

          // Fair, Forgiving Hitboxes (No cheap edge-clipping deaths!)
          const dinoHalfW = 0.36;
          const dinoHeight = p.ducking ? 0.86 : 1.88;
          const dinoBottom = p.y;
          const dinoTop = p.y + dinoHeight;

          const obsLeft = obs.x - obs.width / 2 + 0.16;
          const obsRight = obs.x + obs.width / 2 - 0.16;
          const obsBottom = obs.y;
          const obsTop = obs.y + obs.height - 0.14;

          if (dinoHalfW > obsLeft && -dinoHalfW < obsRight && dinoTop > obsBottom && dinoBottom < obsTop) {
            p.alive = false;
            if (p.id === myId) playBeep(160, 0.22, "sawtooth");

            // Set +500 Score target for surviving teammates
            const stillAlive = playerArr.filter((pl) => pl.alive);
            if (mode === "online" && stillAlive.length > 0) {
              stillAlive.forEach((survivor) => {
                if (!survivor.reviveTarget) {
                  survivor.reviveTarget = survivor.score + REVIVE_SCORE_STEP;
                }
              });
            }
          }
        });
      }
    }

    // Host Revive (+500 Score) -> Spawn in Same Area with 3-Second Safe Zone
    let reviveHappened = false;
    if (isHost) {
      const alivePlayers = playerArr.filter((p) => p.alive);
      const deadPlayers = playerArr.filter((p) => !p.alive);

      if (mode === "online" && deadPlayers.length > 0 && alivePlayers.length > 0) {
        const revived = alivePlayers.some(
          (s) => s.reviveTarget && s.score >= s.reviveTarget
        );
        if (revived) {
          reviveHappened = true;
          const currentScore = Math.max(...alivePlayers.map((s) => s.score));

          // Respawn dead teammates right alongside survivors in the exact same area!
          deadPlayers.forEach((dp) => {
            dp.alive = true;
            dp.y = 0;
            dp.vy = 0;
            dp.ducking = false;
            dp.score = currentScore;
          });
          alivePlayers.forEach((ap) => (ap.reviveTarget = null));

          // Activate 3-second Safe Zone & clear current obstacles
          safeZoneTimer = SAFE_ZONE_DURATION;
          clearObstacles();
          nextObstacleDist = gameSpeed * SAFE_ZONE_DURATION;

          playBeep(980, 0.22, "sine", 0.1);
        }
      }

      if (playerArr.every((p) => !p.alive)) {
        if (mode === "online") {
          broadcastAll({ type: "game_over", players });
        }
        showGameOverScreen();
      } else if (mode === "online" && (reviveHappened || now - lastNetSyncTime >= NET_SYNC_INTERVAL)) {
        lastNetSyncTime = now;
        const compactPlayers = {};
        for (const [pid, pl] of Object.entries(players)) {
          compactPlayers[pid] = {
            a: pl.alive,
            s: Math.round(pl.score),
            y: Number(pl.y.toFixed(2)),
            vy: Number(pl.vy.toFixed(2)),
            d: pl.ducking,
            rt: pl.reviveTarget ? Math.round(pl.reviveTarget) : null
          };
        }
        broadcastAll({
          type: "sync_snapshot",
          speed: Number(gameSpeed.toFixed(2)),
          night: isNight,
          safeTimer: Number(safeZoneTimer.toFixed(2)),
          reviveEvent: reviveHappened,
          p: compactPlayers
        });
      }
    }

    syncDinoMeshes();

    if (now - lastHudUpdateTime >= 65) {
      lastHudUpdateTime = now;
      updateHUD();
    }
  }

  renderer.render(scene, camera);
}

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

requestAnimationFrame(animate);
