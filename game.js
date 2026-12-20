// ==========================================
// DINO 3D - SINGLE & ONLINE MULTIPLAYER
// ==========================================

const ROOM_PREFIX = "dino3d-room-eg-";
const MAX_PLAYERS = 3;
const DINO_COLORS = [0x7c3aed, 0x10b981, 0xf59e0b]; // Purple, Emerald, Amber
const DINO_COLOR_HEX = ["#7c3aed", "#10b981", "#f59e0b"];

// Game State
let mode = "none"; // "single" | "online"
let isHost = false;
let roomCode = "";
let myId = "local";
let myName = "لاعب 1";
let gamePhase = "menu"; // "menu" | "lobby" | "countdown" | "playing" | "gameover"

// Multiplayer State (Authoritative on Host, mirrored on Clients)
let players = {}; // { id: { id, name, colorIdx, ready, alive, score, y, vy, ducking, reviveTarget } }
let bannedNames = new Set();
let bannedPeerIds = new Set();
let peer = null;
let hostConn = null; // For clients
let clientConns = {}; // For host: { peerId: DataConnection }

// Physics & Speed (Exact Chrome Dino Style)
const GRAVITY = -38;
const JUMP_VELOCITY = 15.2;
const BASE_SPEED = 18;
const MAX_SPEED = 46;
let gameSpeed = BASE_SPEED;
let worldDistance = 0;
let isNight = false;
let lastCycleMilestone = 0;

// Obstacles
let obstacles = [];
let nextObstacleDist = 28;
let obstacleSeedCounter = 0;

// Sound Effects (Web Audio API - No external audio files needed)
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playBeep(freq, duration, type = "square", vol = 0.08) {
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
// THREE.JS 3D SCENE SETUP
// ==========================================
const container = document.getElementById("game-container");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf4f1ea);
scene.fog = new THREE.Fog(0xf4f1ea, 45, 115);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(-7.5, 5.2, 11.5);
camera.lookAt(5, 1.5, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
container.appendChild(renderer.domElement);

// Lights
const ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
dirLight.position.set(15, 28, 18);
dirLight.castShadow = true;
dirLight.shadow.camera.left = -25;
dirLight.shadow.camera.right = 45;
dirLight.shadow.camera.top = 25;
dirLight.shadow.camera.bottom = -25;
scene.add(dirLight);

// Ground
const groundGeo = new THREE.PlaneGeometry(300, 26);
const groundMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.9 });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.x = 60;
ground.receiveShadow = true;
scene.add(ground);

// Ground Track Lines & Pebbles for Speed Illusion
const trackDecor = [];
const lineGeo = new THREE.BoxGeometry(1.4, 0.04, 0.15);
const lineMat = new THREE.MeshStandardMaterial({ color: 0xbcb3a2 });
for (let i = 0; i < 45; i++) {
  const m = new THREE.Mesh(lineGeo, lineMat);
  m.position.set(-10 + i * 3.2, 0.02, (Math.random() - 0.5) * 9);
  scene.add(m);
  trackDecor.push(m);
}

// Clouds & Stars (Day / Night)
const clouds = [];
const cloudGeo = new THREE.BoxGeometry(3.2, 0.9, 1.6);
const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
for (let i = 0; i < 8; i++) {
  const c = new THREE.Mesh(cloudGeo, cloudMat);
  c.position.set(i * 18 - 10, 9 + Math.random() * 4, -8 - Math.random() * 10);
  scene.add(c);
  clouds.push(c);
}

const starsGroup = new THREE.Group();
const starGeo = new THREE.SphereGeometry(0.14, 6, 6);
const starMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
for (let i = 0; i < 40; i++) {
  const s = new THREE.Mesh(starGeo, starMat);
  s.position.set((Math.random() - 0.3) * 90, 8 + Math.random() * 14, -14 - Math.random() * 15);
  starsGroup.add(s);
}
starsGroup.visible = false;
scene.add(starsGroup);

// ==========================================
// 3D DINO BUILDER & MESH MANAGEMENT
// ==========================================
const dinoMeshes = {}; // id -> { group, legL, legR, headGroup }

function createDinoMesh(colorHex) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });

  // Torso
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.25, 0.85), mat);
  body.position.set(0, 1.15, 0);
  body.castShadow = true;
  group.add(body);

  // Belly
  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.9, 0.7), bellyMat);
  belly.position.set(0.45, 1.1, 0);
  group.add(belly);

  // Tail
  const tail = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.55), mat);
  tail.position.set(-0.9, 1.0, 0);
  tail.rotation.z = 0.25;
  tail.castShadow = true;
  group.add(tail);

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0.45, 1.95, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.75, 0.75), mat);
  head.castShadow = true;
  headGroup.add(head);

  // Eyes
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), eyeMat);
  eyeR.position.set(0.25, 0.15, 0.36);
  const eyeL = eyeR.clone();
  eyeL.position.z = -0.36;
  headGroup.add(eyeR, eyeL);
  group.add(headGroup);

  // Tiny Arms
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.18), mat);
  armR.position.set(0.65, 1.3, 0.45);
  const armL = armR.clone();
  armL.position.z = -0.45;
  group.add(armR, armL);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.32, 0.65, 0.28);
  const legR = new THREE.Mesh(legGeo, mat);
  legR.position.set(0.1, 0.32, 0.24);
  legR.castShadow = true;

  const legL = new THREE.Mesh(legGeo, mat);
  legL.position.set(-0.1, 0.32, -0.24);
  legL.castShadow = true;

  group.add(legR, legL);
  return { group, legL, legR, headGroup };
}

function syncDinoMeshes() {
  const activeIds = Object.keys(players);

  // Remove old meshes
  for (const id of Object.keys(dinoMeshes)) {
    if (!players[id]) {
      scene.remove(dinoMeshes[id].group);
      delete dinoMeshes[id];
    }
  }

  // Add or update meshes
  activeIds.forEach((id, index) => {
    const p = players[id];
    if (!dinoMeshes[id]) {
      dinoMeshes[id] = createDinoMesh(DINO_COLORS[p.colorIdx % DINO_COLORS.length]);
      scene.add(dinoMeshes[id].group);
    }
    const dm = dinoMeshes[id];
    // Spread players across lanes on Z axis (and slight X offset in lobby)
    const laneZ = (index - (activeIds.length - 1) / 2) * 2.1;
    const lobbyXOffset = gamePhase === "lobby" ? -index * 1.4 : 0;

    dm.group.position.set(lobbyXOffset, p.y, laneZ);

    // Ducking animation
    if (p.ducking && p.alive) {
      dm.group.scale.set(1.15, 0.58, 1.05);
    } else {
      dm.group.scale.set(1, 1, 1);
    }

    // Dead visual (tilted over & semi-transparent)
    if (!p.alive && gamePhase === "playing") {
      dm.group.rotation.z = Math.PI / 2;
      dm.group.position.y = 0.45;
    } else {
      dm.group.rotation.z = 0;
    }
  });
}

// ==========================================
// OBSTACLES (CACTUS & PTERODACTYL BIRDS)
// ==========================================
function clearObstacles() {
  obstacles.forEach((o) => scene.remove(o.mesh));
  obstacles = [];
}

function spawnObstacle(type, zLane, xPos = 65) {
  const obsGroup = new THREE.Group();
  let width = 1.1;
  let height = 1.8;
  let yBase = 0;

  if (type === "cactus_small") {
    const mat = new THREE.MeshStandardMaterial({ color: 0x15803d });
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.65, 0.65), mat);
    trunk.position.y = 0.825;
    trunk.castShadow = true;
    const arm1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.35), mat);
    arm1.position.set(0, 1.05, 0.35);
    obsGroup.add(trunk, arm1);
    width = 0.85;
    height = 1.65;
  } else if (type === "cactus_cluster") {
    const mat = new THREE.MeshStandardMaterial({ color: 0x166534 });
    for (let i = -1; i <= 1; i++) {
      const h = i === 0 ? 2.1 : 1.45;
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.55, h, 0.55), mat);
      c.position.set(i * 0.65, h / 2, 0);
      c.castShadow = true;
      obsGroup.add(c);
    }
    width = 1.85;
    height = 2.0;
  } else if (type === "bird_high" || type === "bird_low") {
    const mat = new THREE.MeshStandardMaterial({ color: 0xd97706 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 0.6), mat);
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 1.6), mat);
    const beak = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.25, 0.25),
      new THREE.MeshStandardMaterial({ color: 0xfef08a })
    );
    beak.position.x = -0.8;
    obsGroup.add(body, wingL, beak);
    obsGroup.userData.wing = wingL;

    yBase = type === "bird_high" ? 1.85 : 0.85; // bird_high can be ducked under!
    width = 1.2;
    height = 0.65;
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

// ==========================================
// DAY / NIGHT CYCLE (Every 700 Points)
// ==========================================
function setDayNight(night) {
  isNight = night;
  const hudTime = document.getElementById("time-indicator");
  if (isNight) {
    scene.background.setHex(0x0f172a);
    scene.fog.color.setHex(0x0f172a);
    groundMat.color.setHex(0x1e293b);
    ambientLight.intensity = 0.35;
    dirLight.intensity = 0.4;
    starsGroup.visible = true;
    clouds.forEach((c) => (c.visible = false));
    hudTime.textContent = "🌙 ليل";
  } else {
    scene.background.setHex(0xf4f1ea);
    scene.fog.color.setHex(0xf4f1ea);
    groundMat.color.setHex(0xe6dfd3);
    ambientLight.intensity = 0.72;
    dirLight.intensity = 0.85;
    starsGroup.visible = false;
    clouds.forEach((c) => (c.visible = true));
    hudTime.textContent = "☀️ نهار";
  }
}

// ==========================================
// UI NAVIGATION & LOBBY CONTROLS
// ==========================================
function showScreen(screenId) {
  document.querySelectorAll(".overlay-screen").forEach((s) => s.classList.add("hidden"));
  if (screenId) {
    document.getElementById(screenId).classList.remove("hidden");
  }
}

function getInputName() {
  const val = document.getElementById("player-name-input").value.trim();
  return val || "لاعب";
}

// Main Menu Buttons
document.getElementById("btn-single").addEventListener("click", () => {
  myName = getInputName();
  mode = "single";
  isHost = true;
  myId = "single_player";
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

document.getElementById("btn-back-main").addEventListener("click", () => {
  showScreen("screen-main");
});

document.getElementById("btn-back-online").addEventListener("click", () => {
  showScreen("screen-online-choice");
});

// 5-Digit PIN Input Handling (Numbers Only)
const pinBoxes = Array.from(document.querySelectorAll(".pin-box"));
pinBoxes.forEach((box, idx) => {
  box.addEventListener("input", (e) => {
    box.value = box.value.replace(/[^0-9]/g, "");
    if (box.value && idx < 4) {
      pinBoxes[idx + 1].focus();
    }
  });
  box.addEventListener("keydown", (e) => {
    if (e.key === "Backspace" && !box.value && idx > 0) {
      pinBoxes[idx - 1].focus();
    }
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
// ONLINE MULTIPLAYER (PEERJS P2P)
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
  syncDinoMeshes();
}

// CREATE ROOM (HOST)
document.getElementById("btn-create-room").addEventListener("click", () => {
  cleanupNetwork();
  isHost = true;
  bannedNames.clear();
  bannedPeerIds.clear();
  attemptCreateHost();
});

function attemptCreateHost() {
  roomCode = generate5DigitCode();
  const peerId = ROOM_PREFIX + roomCode;
  peer = new Peer(peerId);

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
      alert("خطأ في الاتصال بالشبكة: " + err.type);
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
      setTimeout(() => conn.close(), 300);
      return;
    }
    if (count >= MAX_PLAYERS) {
      conn.send({ type: "join_rejected", reason: "الغرفة ممتلئة (الحد الأقصى 3 لاعبين)." });
      setTimeout(() => conn.close(), 300);
      return;
    }
    if (gamePhase !== "lobby") {
      conn.send({ type: "join_rejected", reason: "المباراة جارية حالياً، انتظر انتهاء الجولة." });
      setTimeout(() => conn.close(), 300);
      return;
    }

    // Pick available color index (0, 1, 2)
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
  } else if (msg.type === "play_same_team") {
    if (players[conn.peer]) {
      players[conn.peer].ready = false;
      gamePhase = "lobby";
      enterLobbyUI();
      broadcastLobbyState();
    }
  }
}

// JOIN ROOM (CLIENT)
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
        alert(msg.reason || "تم طردك من الغرفة بواسطة صاحب الغرفة.");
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
        runCountdownAndStart();
      } else if (msg.type === "game_state") {
        players = msg.players;
        gameSpeed = msg.gameSpeed;
        if (isNight !== msg.isNight) setDayNight(msg.isNight);
        syncClientObstacles(msg.obstacles);
        syncDinoMeshes();
        updateHUD();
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

// LOBBY UI & HOST KICK/BAN
function enterLobbyUI() {
  gamePhase = "lobby";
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
  const payload = { type: "lobby_state", players };
  Object.values(clientConns).forEach((c) => c.send(payload));
}

function renderLobbyPlayers() {
  const list = document.getElementById("lobby-players-list");
  list.innerHTML = "";
  const arr = Object.values(players);

  document.getElementById("lobby-status-text").textContent =
    `اللاعبون المتصلون (${arr.length}/${MAX_PLAYERS}) — يجب أن يضغط الجميع على Ready للبدء`;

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

    // Host can Kick or Ban other players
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

  // Update my Ready button style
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
    reason: isBan ? "تم حظرك (Ban) نهائياً من الغرفة." : "تم طردك من الغرفة.",
  });
  setTimeout(() => {
    if (clientConns[targetId]) clientConns[targetId].close();
  }, 200);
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
  setTimeout(() => (btn.textContent = "نسخ الكود"), 1500);
});

document.getElementById("btn-leave-lobby").addEventListener("click", () => {
  cleanupNetwork();
  showScreen("screen-main");
});

function checkAllReadyToStart() {
  if (!isHost) return;
  const arr = Object.values(players);
  if (arr.length >= 1 && arr.every((p) => p.ready)) {
    Object.values(clientConns).forEach((c) =>
      c.send({ type: "start_countdown", players })
    );
    runCountdownAndStart();
  }
}

// ==========================================
// COUNTDOWN (3 - 2 - 1) & GAME START
// ==========================================
function runCountdownAndStart() {
  gamePhase = "countdown";
  showScreen(null);
  document.getElementById("hud").classList.remove("hidden");
  document.getElementById("revive-banner").classList.add("hidden");

  // Reset player run states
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
  playBeep(520, 0.12);

  const timer = setInterval(() => {
    count--;
    if (count > 0) {
      cdEl.textContent = count;
      playBeep(520, 0.12);
    } else {
      clearInterval(timer);
      cdEl.classList.add("hidden");
      playBeep(880, 0.22);
      startGameplay();
    }
  }, 850);
}

function startGameplay() {
  gamePhase = "playing";
  showScreen(null);
  document.getElementById("hud").classList.remove("hidden");
  document.getElementById("revive-banner").classList.add("hidden");

  gameSpeed = BASE_SPEED;
  worldDistance = 0;
  lastCycleMilestone = 0;
  nextObstacleDist = 28;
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
// PLAYER CONTROLS (JUMP & DUCK)
// ==========================================
function applyPlayerInput(playerId, action) {
  const p = players[playerId];
  if (!p || !p.alive || gamePhase !== "playing") return;

  if (action === "jump") {
    if (p.y <= 0.01) {
      p.vy = JUMP_VELOCITY;
      p.ducking = false;
      if (playerId === myId) playBeep(620, 0.09, "sine");
    }
  } else if (action === "duck_start") {
    p.ducking = true;
    if (p.y > 0) p.vy -= 14; // Fast drop like Chrome Dino!
  } else if (action === "duck_end") {
    p.ducking = false;
  }
}

function triggerLocalInput(action) {
  if (gamePhase !== "playing") return;
  if (isHost) {
    applyPlayerInput(myId, action);
  } else if (hostConn) {
    hostConn.send({ type: "player_input", action });
    if (action === "jump" && players[myId]?.y <= 0.01) {
      playBeep(620, 0.09, "sine");
    }
  }
}

window.addEventListener("keydown", (e) => {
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

// Touch support for mobile/tablet
window.addEventListener("touchstart", () => {
  if (gamePhase === "playing") triggerLocalInput("jump");
});

// ==========================================
// GAME LOOP, REVIVE (+1000 SCORE) & COLLISIONS
// ==========================================
function syncClientObstacles(serverObsList) {
  while (obstacles.length > serverObsList.length) {
    const rem = obstacles.pop();
    scene.remove(rem.mesh);
  }
  serverObsList.forEach((so, i) => {
    if (!obstacles[i] || obstacles[i].type !== so.type) {
      if (obstacles[i]) scene.remove(obstacles[i].mesh);
      const temp = obstacles.length;
      spawnObstacle(so.type, so.z, so.x);
      if (temp > i) {
        const created = obstacles.pop();
        obstacles[i] = created;
      }
    }
    obstacles[i].x = so.x;
    obstacles[i].y = so.y;
    obstacles[i].z = so.z;
    obstacles[i].mesh.position.set(so.x, so.y, so.z);
  });
}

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

  // Revive Banner Logic (If at least 1 player died and survivors must reach +1000)
  const deadPlayers = arr.filter((p) => !p.alive);
  const alivePlayers = arr.filter((p) => p.alive);
  const banner = document.getElementById("revive-banner");

  if (mode === "online" && deadPlayers.length > 0 && alivePlayers.length > 0) {
    const survivor = alivePlayers[0];
    const needed = Math.max(0, Math.ceil((survivor.reviveTarget || 1000) - survivor.score));
    banner.textContent = `⚡ ${survivor.name} لازم يوصل لـ ${Math.ceil(survivor.reviveTarget)} سكور (باقي ${needed}) عشان ينزل صحابه تلقائياً!`;
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }
}

function showGameOverScreen() {
  gamePhase = "gameover";
  playBeep(180, 0.35, "sawtooth", 0.12);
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

// Game Over Buttons
document.getElementById("btn-restart-single").addEventListener("click", () => {
  startGameplay();
});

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

// Main Animation Loop
let lastTime = performance.now();
let runAnimTimer = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  // Animate dino legs when running or in lobby idle
  runAnimTimer += dt * (gamePhase === "playing" ? gameSpeed * 0.9 : 4);
  Object.values(players).forEach((p) => {
    const dm = dinoMeshes[p.id];
    if (!dm) return;
    if (gamePhase === "playing" && p.alive && p.y <= 0.01) {
      dm.legL.rotation.z = Math.sin(runAnimTimer) * 0.65;
      dm.legR.rotation.z = -Math.sin(runAnimTimer) * 0.65;
    } else {
      dm.legL.rotation.z = 0;
      dm.legR.rotation.z = 0;
    }
  });

  // Bird wing flap
  obstacles.forEach((o) => {
    if (o.mesh.userData.wing) {
      o.mesh.userData.wing.rotation.x = Math.sin(now * 0.012) * 0.55;
    }
  });

  if (gamePhase === "playing" && isHost) {
    // Increase speed smoothly like Chrome Dino
    gameSpeed = Math.min(MAX_SPEED, gameSpeed + dt * 0.55);
    const moveStep = gameSpeed * dt;
    worldDistance += moveStep;

    // Move ground lines & clouds
    trackDecor.forEach((m) => {
      m.position.x -= moveStep;
      if (m.position.x < -15) m.position.x += 144;
    });
    clouds.forEach((c) => {
      c.position.x -= moveStep * 0.18;
      if (c.position.x < -20) c.position.x = 95;
    });

    const playerArr = Object.values(players);

    // Update alive players score & jump physics
    playerArr.forEach((p) => {
      if (!p.alive) return;

      // Score increases with speed
      p.score += moveStep * 0.55;

      // Day / Night toggle every 700 score
      const cycle = Math.floor(p.score / 700);
      if (cycle > lastCycleMilestone) {
        lastCycleMilestone = cycle;
        setDayNight(cycle % 2 === 1);
      }

      // Vertical Jump Physics
      if (p.y > 0 || p.vy > 0) {
        p.y += p.vy * dt;
        p.vy += GRAVITY * dt;
        if (p.y <= 0) {
          p.y = 0;
          p.vy = 0;
        }
      }
    });

    // Check +1000 Score Automatic Revive Mechanic
    const alivePlayers = playerArr.filter((p) => p.alive);
    const deadPlayers = playerArr.filter((p) => !p.alive);

    if (mode === "online" && deadPlayers.length > 0 && alivePlayers.length > 0) {
      const revived = alivePlayers.some(
        (survivor) => survivor.reviveTarget && survivor.score >= survivor.reviveTarget
      );
      if (revived) {
        const currentScore = Math.max(...alivePlayers.map((s) => s.score));
        deadPlayers.forEach((dp) => {
          dp.alive = true;
          dp.y = 4.5; // Drop down from sky safely!
          dp.vy = 0;
          dp.score = currentScore;
        });
        alivePlayers.forEach((ap) => (ap.reviveTarget = null));
        // Clear nearby obstacles so revived teammates don't die immediately on landing
        obstacles = obstacles.filter((o) => {
          if (o.x < 22) {
            scene.remove(o.mesh);
            return false;
          }
          return true;
        });
        playBeep(980, 0.25, "sine", 0.12);
      }
    }

    // Spawn Obstacles across active lanes
    nextObstacleDist -= moveStep;
    if (nextObstacleDist <= 0) {
      const types = ["cactus_small", "cactus_cluster"];
      if (gameSpeed > 22) types.push("bird_high", "bird_low");
      const chosenType = types[Math.floor(Math.random() * types.length)];

      // Spawn the same obstacle pattern for every player lane so everyone faces fair obstacles!
      playerArr.forEach((_, idx) => {
        const laneZ = (idx - (playerArr.length - 1) / 2) * 2.1;
        spawnObstacle(chosenType, laneZ, 68);
      });

      nextObstacleDist = 24 + Math.random() * 16 + gameSpeed * 0.35;
    }

    // Move Obstacles & Check Collisions
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const obs = obstacles[i];
      obs.x -= moveStep;
      obs.mesh.position.x = obs.x;

      if (obs.x < -18) {
        scene.remove(obs.mesh);
        obstacles.splice(i, 1);
        continue;
      }

      // Collision check against each alive player in the matching Z lane
      playerArr.forEach((p, idx) => {
        if (!p.alive) return;
        const laneZ = (idx - (playerArr.length - 1) / 2) * 2.1;
        if (Math.abs(obs.z - laneZ) > 0.6) return;

        const dinoHalfW = 0.42;
        const dinoHeight = p.ducking ? 0.95 : 1.95;
        const dinoBottom = p.y;
        const dinoTop = p.y + dinoHeight;

        const obsLeft = obs.x - obs.width / 2 + 0.12;
        const obsRight = obs.x + obs.width / 2 - 0.12;
        const obsBottom = obs.y;
        const obsTop = obs.y + obs.height - 0.1;

        const hitX = dinoHalfW > obsLeft && -dinoHalfW < obsRight;
        const hitY = dinoTop > obsBottom && dinoBottom < obsTop;

        if (hitX && hitY) {
          p.alive = false;
          if (p.id === myId) playBeep(160, 0.25, "sawtooth");

          // Set +1000 target for remaining alive players
          const stillAlive = playerArr.filter((pl) => pl.alive);
          if (mode === "online" && stillAlive.length > 0) {
            stillAlive.forEach((survivor) => {
              if (!survivor.reviveTarget) {
                survivor.reviveTarget = survivor.score + 1000;
              }
            });
          }
        }
      });
    }

    // Check if ALL players are dead
    if (playerArr.every((p) => !p.alive)) {
      if (mode === "online") {
        Object.values(clientConns).forEach((c) =>
          c.send({ type: "game_over", players })
        );
      }
      showGameOverScreen();
    } else if (mode === "online") {
      // Broadcast state to clients
      const obsPayload = obstacles.map((o) => ({
        type: o.type,
        x: o.x,
        y: o.y,
        z: o.z,
      }));
      Object.values(clientConns).forEach((c) =>
        c.send({
          type: "game_state",
          players,
          gameSpeed,
          isNight,
          obstacles: obsPayload,
        })
      );
    }

    syncDinoMeshes();
    updateHUD();
  } else if (gamePhase === "playing" && !isHost) {
    // Client local visual scrolling
    const moveStep = gameSpeed * dt;
    trackDecor.forEach((m) => {
      m.position.x -= moveStep;
      if (m.position.x < -15) m.position.x += 144;
    });
    clouds.forEach((c) => {
      c.position.x -= moveStep * 0.18;
      if (c.position.x < -20) c.position.x = 95;
    });
  }

  renderer.render(scene, camera);
}

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

requestAnimationFrame(animate);
