"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { Server } = require("socket.io");
const QRCode = require("qrcode");

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const rooms = new Map();
const MAX_ROOMS = 80;
const ROOM_TTL = 10 * 60 * 1000;

const GAMES = new Set(["quiz", "penalty", "backgammon", "xo"]);
const GAME_LIMITS = { quiz: 8, penalty: 2, backgammon: 2, xo: 2 };

const QUESTIONS = [
  { c:"فوتبال", q:"تیم ملی پرتغال در کدام قاره قرار دارد؟", o:["اروپا","آسیا","آفریقا","آمریکای جنوبی"], a:0 },
  { c:"فوتبال", q:"رئال مادرید بازی‌های خانگی خود را در کدام ورزشگاه انجام می‌دهد؟", o:["سن‌سیرو","سانتیاگو برنابئو","آنفیلد","کامپ نو"], a:1 },
  { c:"فوتبال", q:"قهرمان جام جهانی فوتبال ۲۰۲۲ کدام کشور شد؟", o:["فرانسه","برزیل","آرژانتین","کرواسی"], a:2 },
  { c:"فوتبال", q:"کریستیانو رونالدو اهل کدام کشور است؟", o:["اسپانیا","پرتغال","ایتالیا","برزیل"], a:1 },
  { c:"فوتبال", q:"تعداد بازیکنان هر تیم در شروع مسابقه فوتبال چند نفر است؟", o:["۹","۱۰","۱۱","۱۲"], a:2 },
  { c:"فوتبال", q:"رنگ اصلی لباس خانگی رئال مادرید چیست؟", o:["قرمز","سفید","آبی","زرد"], a:1 },
  { c:"جغرافیا", q:"پایتخت ژاپن کدام شهر است؟", o:["کیوتو","اوساکا","توکیو","ناگویا"], a:2 },
  { c:"جغرافیا", q:"بزرگ‌ترین اقیانوس جهان کدام است؟", o:["اطلس","هند","منجمد شمالی","آرام"], a:3 },
  { c:"جغرافیا", q:"کشور مصر در کدام قاره قرار دارد؟", o:["آفریقا","اروپا","آسیا","آمریکای شمالی"], a:0 },
  { c:"جغرافیا", q:"پایتخت استرالیا چیست؟", o:["سیدنی","ملبورن","کانبرا","پرت"], a:2 },
  { c:"علوم", q:"نماد شیمیایی آب چیست؟", o:["CO2","H2O","O2","NaCl"], a:1 },
  { c:"علوم", q:"کدام سیاره به حلقه‌های بزرگش معروف است؟", o:["مریخ","زهره","زحل","عطارد"], a:2 },
  { c:"علوم", q:"بزرگ‌ترین سیاره منظومه شمسی کدام است؟", o:["زمین","مشتری","نپتون","اورانوس"], a:1 },
  { c:"علوم", q:"گیاهان در فرایند فتوسنتز عمدتاً چه گازی جذب می‌کنند؟", o:["اکسیژن","نیتروژن","دی‌اکسید کربن","هیدروژن"], a:2 },
  { c:"تکنولوژی", q:"CPU در کامپیوتر چه نقشی دارد؟", o:["پردازش مرکزی","ذخیره دائمی","نمایش تصویر","اتصال بی‌سیم"], a:0 },
  { c:"تکنولوژی", q:"HTML عمدتاً برای چه کاری استفاده می‌شود؟", o:["ساختار صفحه وب","ویرایش عکس","مدیریت پایگاه داده","ساخت سیستم‌عامل"], a:0 },
  { c:"تاریخ", q:"اهرام مشهور جیزه در کدام کشور قرار دارند؟", o:["یونان","مصر","مکزیک","هند"], a:1 },
  { c:"تاریخ", q:"خط فارسی امروزی بر پایه کدام خط نوشته می‌شود؟", o:["لاتین","سیریلیک","عربی-فارسی","یونانی"], a:2 },
  { c:"عمومی", q:"یک ساعت چند دقیقه است؟", o:["۳۰","۴۵","۶۰","۹۰"], a:2 },
  { c:"عمومی", q:"کدام ساز معمولاً ۸۸ کلید دارد؟", o:["گیتار","پیانو","ویولن","فلوت"], a:1 },
  { c:"طبیعت", q:"کدام حیوان پستاندار است؟", o:["کوسه","قورباغه","دلفین","تمساح"], a:2 },
  { c:"طبیعت", q:"به فرایند تبدیل آب مایع به بخار چه می‌گویند؟", o:["انجماد","تبخیر","میعان","ذوب"], a:1 },
  { c:"سینما", q:"جایزه اسکار بیشتر به کدام صنعت مربوط است؟", o:["سینما","موسیقی","معماری","ورزش"], a:0 },
  { c:"عمومی", q:"عدد رومی X نشان‌دهنده چیست؟", o:["۵","۱۰","۵۰","۱۰۰"], a:1 },
  { c:"تکنولوژی", q:"کدام یک زبان برنامه‌نویسی است؟", o:["CSS","HTTP","Python","JPEG"], a:2 },
  { c:"فوتبال", q:"در مسابقه عادی فوتبال، وقت قانونی چند دقیقه است؟", o:["۷۰","۸۰","۹۰","۱۰۰"], a:2 },
  { c:"جغرافیا", q:"کدام کشور به شکل چکمه معروف است؟", o:["یونان","ایتالیا","نروژ","شیلی"], a:1 },
  { c:"علوم", q:"کدام بخش گیاه معمولاً آب را از خاک جذب می‌کند؟", o:["ریشه","گلبرگ","میوه","ساقه‌گل"], a:0 },
  { c:"عمومی", q:"مجموع زاویه‌های داخلی مثلث چند درجه است؟", o:["۹۰","۱۸۰","۲۷۰","۳۶۰"], a:1 },
  { c:"تاریخ", q:"تمدن باستانی اینکا بیشتر در کدام منطقه شکل گرفت؟", o:["آمریکای جنوبی","شمال اروپا","شرق آسیا","شمال آفریقا"], a:0 }
];

function cleanName(value) {
  return String(value || "").replace(/[<>]/g, "").trim().slice(0, 20) || "بازیکن";
}
function validToken(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{12,100}$/.test(value) ? value : crypto.randomUUID();
}
function makeCode() {
  let code;
  do { code = String(100000 + crypto.randomInt(0, 900000)); } while (rooms.has(code));
  return code;
}
function shuffle(items) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
function getPlayers(room) {
  return [...room.players.values()].map(p => ({
    id: p.id, name: p.name, connected: p.connected, score: p.score || 0,
    mark: p.mark || null
  }));
}
function emitState(room) { io.to(room.code).emit("room:state", publicRoom(room)); }
function publicRoom(room) {
  const base = {
    code: room.code, game: room.game, hostId: room.hostId,
    players: getPlayers(room), status: room.status, createdAt: room.createdAt
  };
  if (!room.gameState) return base;
  const s = room.gameState;
  if (room.game === "quiz") {
    const q = s.questions[s.index];
    base.state = {
      phase: s.phase, index: s.index, total: s.questions.length,
      deadline: s.deadline, answersCount: Object.keys(s.answers).length,
      question: q ? { category:q.c, text:q.q, options:q.o, correctIndex: s.phase === "question" ? null : q.a } : null,
      leaderboard: getPlayers(room).sort((a,b) => b.score-a.score)
    };
  } else if (room.game === "penalty") {
    base.state = {
      phase:s.phase, shotIndex:s.shotIndex, suddenDeath:s.suddenDeath,
      extraIndex:s.extraIndex, keeperId:s.keeperId, shooterId:s.shooterId,
      goals:{...s.goals}, history:s.history.slice(),
      submitted:Object.keys(s.choices).length,
      reveal:s.phase === "reveal" ? s.reveal : null,
      winnerId:s.winnerId || null
    };
  } else if (room.game === "xo") {
    base.state = { board:s.board.slice(), turnId:s.turnId, winnerId:s.winnerId,
      winningLine:s.winningLine, phase:s.phase, moves:s.moves };
  } else if (room.game === "backgammon") {
    base.state = {
      board:s.board.slice(), bar:s.bar.slice(), off:s.off.slice(),
      turnId:s.turnId, dice:s.dice ? s.dice.slice() : null,
      winnerId:s.winnerId, phase:s.phase,
      legalMoves:s.dice ? getBestTurnMoves(s, [...room.players.keys()].indexOf(s.turnId)) : [],
      lastRoll:s.lastRoll, lastMove:s.lastMove
    };
  }
  return base;
}
function clearRoomTimer(room) {
  if (room.timer) clearTimeout(room.timer);
  room.timer = null;
}
function roomForSocket(socket) {
  const code = socket.data.roomCode;
  return code ? rooms.get(code) : null;
}
function promoteHostIfNeeded(room) {
  if (room.players.get(room.hostId)?.connected) return;
  const nextHost = [...room.players.values()].find(player => player.connected);
  if (nextHost) room.hostId = nextHost.id;
}
function leaveRoom(socket) {
  const room = roomForSocket(socket);
  if (!room) return;
  const p = room.players.get(socket.data.playerId);
  if (p) p.connected = false;
  promoteHostIfNeeded(room);
  socket.leave(room.code);
  socket.data.roomCode = null;
  emitState(room);
  if (![...room.players.values()].some(x => x.connected)) {
    clearRoomTimer(room);
    room.cleanupTimer = setTimeout(() => rooms.delete(room.code), ROOM_TTL);
  }
}
function createRoom(game, socket, name) {
  if (!GAMES.has(game)) return { error:"بازی انتخاب‌شده معتبر نیست." };
  if (rooms.size >= MAX_ROOMS) return { error:"ظرفیت اتاق‌های فعال پر شده است." };
  leaveRoom(socket);
  const code = makeCode();
  const id = socket.data.playerId;
  const room = {
    code, game, hostId:id, players:new Map(), status:"waiting",
    createdAt:Date.now(), timer:null, cleanupTimer:null, gameState:null
  };
  room.players.set(id, { id, name:cleanName(name), connected:true, score:0 });
  rooms.set(code, room);
  socket.join(code);
  socket.data.roomCode = code;
  return { room };
}
function joinRoom(codeValue, socket, name) {
  const code = String(codeValue || "").replace(/\D/g, "").slice(0, 6);
  const room = rooms.get(code);
  if (!room) return { error:"اتاقی با این کد پیدا نشد." };
  const id = socket.data.playerId;
  const already = room.players.get(id);
  if (!already && room.status !== "waiting") return { error:"این مسابقه شروع شده و ورود بازیکن جدید بسته است." };
  if (!already && room.players.size >= GAME_LIMITS[room.game]) return { error:"ظرفیت این اتاق تکمیل است." };
  leaveRoom(socket);
  clearTimeout(room.cleanupTimer);
  room.cleanupTimer = null;
  const player = already || { id, name:cleanName(name), connected:true, score:0 };
  player.name = cleanName(name || player.name);
  player.connected = true;
  room.players.set(id, player);
  socket.join(code);
  socket.data.roomCode = code;
  return { room };
}

function newQuizState(room) {
  const questions = shuffle(QUESTIONS).slice(0, 10);
  for (const p of room.players.values()) p.score = 0;
  return { questions, index:0, phase:"question", deadline:0, answers:{}, questionDuration:15000 };
}
function startQuizQuestion(room) {
  const s = room.gameState;
  if (!s || s.phase === "finished") return;
  s.phase = "question";
  s.answers = {};
  s.deadline = Date.now() + s.questionDuration;
  emitState(room);
  clearRoomTimer(room);
  room.timer = setTimeout(() => finishQuizQuestion(room), s.questionDuration);
}
function finishQuizQuestion(room) {
  const s = room.gameState;
  if (!s || s.phase !== "question") return;
  clearRoomTimer(room);
  const q = s.questions[s.index];
  s.phase = "reveal";
  for (const [id, answer] of Object.entries(s.answers)) {
    const p = room.players.get(id);
    if (p && answer.choice === q.a) {
      const remaining = Math.max(0, s.questionDuration - (answer.at - (s.deadline - s.questionDuration)));
      p.score += 100 + Math.round(50 * remaining / s.questionDuration);
    }
  }
  emitState(room);
  room.timer = setTimeout(() => {
    if (s.index >= s.questions.length - 1) {
      s.phase = "finished";
      emitState(room);
    } else {
      s.index += 1;
      startQuizQuestion(room);
    }
  }, 3200);
}

function startPenalty(room) {
  const ids = [...room.players.keys()];
  room.gameState = {
    phase:"choosing", shotIndex:0, suddenDeath:false, extraIndex:0,
    goals:{[ids[0]]:0,[ids[1]]:0}, history:[], choices:{},
    keeperId:ids[0], shooterId:ids[1], reveal:null, winnerId:null
  };
  setPenaltyRoles(room);
}
function setPenaltyRoles(room) {
  const s = room.gameState, ids = [...room.players.keys()];
  if (!s.suddenDeath) {
    s.keeperId = s.shotIndex < 5 ? ids[0] : ids[1];
    s.shooterId = s.shotIndex < 5 ? ids[1] : ids[0];
  } else {
    s.keeperId = s.extraIndex % 2 === 0 ? ids[0] : ids[1];
    s.shooterId = s.extraIndex % 2 === 0 ? ids[1] : ids[0];
  }
  s.phase = "choosing";
  s.choices = {};
  s.reveal = null;
}
function resolvePenalty(room) {
  const s = room.gameState;
  if (s.phase !== "choosing" || Object.keys(s.choices).length !== 2) return;
  clearRoomTimer(room);
  const keeperChoice = s.choices[s.keeperId];
  const shooterChoice = s.choices[s.shooterId];
  const goal = keeperChoice !== shooterChoice;
  if (goal) s.goals[s.shooterId] += 1;
  s.reveal = { keeperChoice, shooterChoice, goal, keeperId:s.keeperId, shooterId:s.shooterId,
    shooterName:room.players.get(s.shooterId)?.name || "بازیکن" };
  s.history.push({...s.reveal, number:s.history.length + 1});
  s.phase = "reveal";
  emitState(room);
  room.timer = setTimeout(() => {
    if (!s.suddenDeath && s.shotIndex < 9) {
      s.shotIndex += 1; setPenaltyRoles(room); emitState(room); return;
    }
    const ids = [...room.players.keys()];
    if (!s.suddenDeath) {
      if (s.goals[ids[0]] !== s.goals[ids[1]]) finishPenalty(room);
      else { s.suddenDeath = true; s.extraIndex = 0; setPenaltyRoles(room); emitState(room); }
      return;
    }
    if (s.extraIndex % 2 === 1 && s.goals[ids[0]] !== s.goals[ids[1]]) {
      finishPenalty(room); return;
    }
    s.extraIndex += 1; setPenaltyRoles(room); emitState(room);
  }, 2200);
}
function finishPenalty(room) {
  const s = room.gameState, ids = [...room.players.keys()];
  s.phase = "finished";
  s.winnerId = s.goals[ids[0]] === s.goals[ids[1]] ? null :
    (s.goals[ids[0]] > s.goals[ids[1]] ? ids[0] : ids[1]);
  clearRoomTimer(room); emitState(room);
}

function startXO(room) {
  const ids = [...room.players.keys()];
  room.gameState = { board:Array(9).fill(""), turnId:ids[0], winnerId:null,
    winningLine:null, phase:"playing", moves:0, marks:{[ids[0]]:"X",[ids[1]]:"O"} };
  room.players.get(ids[0]).mark = "X";
  room.players.get(ids[1]).mark = "O";
}
const WIN_LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
function checkXO(board) {
  for (const line of WIN_LINES) {
    const [a,b,c] = line;
    if (board[a] && board[a] === board[b] && board[b] === board[c]) return line;
  }
  return null;
}

function initialBG() {
  const board = Array(24).fill(0);
  board[23]=2; board[12]=5; board[7]=3; board[5]=5;
  board[0]=-2; board[11]=-5; board[16]=-3; board[18]=-5;
  return { board, bar:[0,0], off:[0,0] };
}
function bgAllHome(s, player) {
  if (s.bar[player] > 0) return false;
  if (player === 0) return s.board.slice(6).every(v => v <= 0);
  return s.board.slice(0,18).every(v => v >= 0);
}
function bgSingleMoves(s, player, die) {
  const sign = player === 0 ? 1 : -1;
  const moves = [];
  const sources = s.bar[player] > 0 ? ["bar"] :
    s.board.map((v,i) => (sign*v > 0 ? i : null)).filter(v => v !== null);
  for (const from of sources) {
    let to;
    if (from === "bar") to = player === 0 ? 23 - die : die - 1;
    else to = player === 0 ? from - die : from + die;
    if (to < 0 || to > 23) {
      if (!bgAllHome(s, player) || from === "bar") continue;
      const distance = player === 0 ? from + 1 : 24 - from;
      if (die < distance) continue;
      if (die > distance) {
        const hasFarther = player === 0
          ? s.board.some((v,i) => i > from && v > 0)
          : s.board.some((v,i) => i < from && v < 0);
        if (hasFarther) continue;
      }
      moves.push({from, to:"off", die}); continue;
    }
    const target = s.board[to];
    if (sign*target < -1) continue;
    moves.push({from, to, die});
  }
  return moves;
}
function bgApply(s, player, move) {
  const next = {board:s.board.slice(),bar:s.bar.slice(),off:s.off.slice()};
  const sign = player === 0 ? 1 : -1;
  if (move.from === "bar") next.bar[player] -= 1;
  else next.board[move.from] -= sign;
  if (move.to === "off") next.off[player] += 1;
  else {
    const dest = next.board[move.to];
    if (sign*dest === -1) { next.board[move.to] = 0; next.bar[1-player] += 1; }
    next.board[move.to] += sign;
  }
  return next;
}
function bgSequences(s, player, dice) {
  if (!dice.length) return [[]];
  const out = [];
  let any = false;
  const seenDice = new Set();
  for (let i=0;i<dice.length;i++) {
    const die = dice[i];
    if (seenDice.has(die)) continue;
    seenDice.add(die);
    const moves = bgSingleMoves(s, player, die);
    if (!moves.length) continue;
    any = true;
    const rest = dice.slice(0,i).concat(dice.slice(i+1));
    for (const move of moves) {
      const next = bgApply(s, player, move);
      for (const suffix of bgSequences(next, player, rest)) out.push([move,...suffix]);
    }
  }
  if (!any) return [[]];
  return out;
}
function getBestTurnMoves(s, player) {
  if (!s.dice || !s.dice.length) return [];
  const seqs = bgSequences(s, player, s.dice);
  const max = Math.max(0, ...seqs.map(x => x.length));
  let best = seqs.filter(x => x.length === max && x.length > 0);
  if (max === 1 && s.dice.length === 2 && s.dice[0] !== s.dice[1]) {
    const high = Math.max(...s.dice);
    if (bgSingleMoves(s, player, high).length) best = best.filter(x => x[0].die === high);
  }
  const unique = new Map();
  for (const seq of best) {
    const m = seq[0], key = [m.from,m.to,m.die].join(":");
    unique.set(key,m);
  }
  return [...unique.values()];
}
function startBG(room) {
  const ids = [...room.players.keys()];
  room.gameState = {...initialBG(), turnId:ids[crypto.randomInt(0, ids.length)], dice:null, lastRoll:null,
    winnerId:null, phase:"playing", lastMove:null};
  room.players.get(ids[0]).mark = "سفید";
  room.players.get(ids[1]).mark = "مشکی";
}

function networkAddresses() {
  const found = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family !== "IPv4" || item.internal || item.address.startsWith("169.254.")) continue;
      found.push(item.address);
    }
  }
  return [...new Set(found)];
}
const mime = {
  ".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8",
  ".js":"text/javascript; charset=utf-8", ".json":"application/json; charset=utf-8",
  ".svg":"image/svg+xml", ".png":"image/png", ".ico":"image/x-icon"
};
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/info") {
    const addresses = networkAddresses();
    res.writeHead(200, {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
    res.end(JSON.stringify({port:PORT,addresses,urls:addresses.map(ip => "http://" + ip + ":" + PORT)}));
    return;
  }
  if (url.pathname === "/api/qr") {
    try {
      const text = url.searchParams.get("text") || "";
      if (!text || text.length > 500) throw new Error("Invalid QR text");
      const png = await QRCode.toBuffer(text, {type:"png", width:280, margin:1, errorCorrectionLevel:"M"});
      res.writeHead(200, {"Content-Type":"image/png","Cache-Control":"no-store"});
      res.end(png);
    } catch {
      res.writeHead(400, {"Content-Type":"text/plain; charset=utf-8"});
      res.end("Unable to create QR code");
    }
    return;
  }
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { pathname = "/"; }
  if (pathname === "/") pathname = "/index.html";
  const file = path.resolve(PUBLIC_DIR, "." + pathname);
  if (!file.startsWith(PUBLIC_DIR + path.sep) && file !== path.join(PUBLIC_DIR, "index.html")) {
    res.writeHead(403); res.end("Forbidden"); return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, {"Content-Type":"text/plain; charset=utf-8"});
      res.end("Not found");
      return;
    }
    res.writeHead(200, {"Content-Type":mime[path.extname(file)] || "application/octet-stream"});
    res.end(data);
  });
});

const io = new Server(server, {serveClient:true, cors:{origin:false}, pingInterval:10000, pingTimeout:20000, maxHttpBufferSize:1e6});

io.on("connection", socket => {
  const token = validToken(socket.handshake.auth?.token);
  socket.data.playerId = token;
  socket.emit("session", token);

  for (const room of rooms.values()) {
    const p = room.players.get(token);
    if (p) {
      clearTimeout(room.cleanupTimer); room.cleanupTimer = null;
      p.connected = true; socket.join(room.code); socket.data.roomCode = room.code;
      emitState(room); break;
    }
  }

  socket.on("room:create", payload => {
    const result = createRoom(payload?.game, socket, payload?.name);
    if (result.error) return socket.emit("app:error", result.error);
    socket.emit("room:entered", {code:result.room.code}); emitState(result.room);
  });
  socket.on("room:join", payload => {
    const result = joinRoom(payload?.code, socket, payload?.name);
    if (result.error) return socket.emit("app:error", result.error);
    socket.emit("room:entered", {code:result.room.code}); emitState(result.room);
  });
  socket.on("room:leave", () => leaveRoom(socket));

  socket.on("room:start", () => {
    const room = roomForSocket(socket);
    if (!room || socket.data.playerId !== room.hostId) return socket.emit("app:error","فقط میزبان می‌تواند مسابقه را شروع کند.");
    if (room.status !== "waiting") return;
    if (room.players.size < 2) return socket.emit("app:error","برای شروع حداقل دو بازیکن لازم است.");
    if (room.game !== "quiz" && room.players.size !== 2) return socket.emit("app:error","این بازی دقیقاً به دو بازیکن نیاز دارد.");
    room.status = "playing";
    if (room.game === "quiz") { room.gameState = newQuizState(room); startQuizQuestion(room); }
    else if (room.game === "penalty") { startPenalty(room); emitState(room); }
    else if (room.game === "xo") { startXO(room); emitState(room); }
    else if (room.game === "backgammon") { startBG(room); emitState(room); }
  });

  socket.on("quiz:answer", payload => {
    const room = roomForSocket(socket), s = room?.gameState;
    if (!room || room.game !== "quiz" || room.status !== "playing" || !s || s.phase !== "question") return;
    const id = socket.data.playerId;
    if (s.answers[id]) return;
    const choice = Number(payload?.choice);
    if (!Number.isInteger(choice) || choice < 0 || choice > 3 || !room.players.has(id)) return;
    if (Date.now() > s.deadline) { finishQuizQuestion(room); return; }
    s.answers[id] = {choice, at:Date.now()};
    if (Object.keys(s.answers).length >= room.players.size) finishQuizQuestion(room);
    else emitState(room);
  });

  socket.on("quiz:restart", () => {
    const room = roomForSocket(socket);
    if (!room || room.game !== "quiz" || socket.data.playerId !== room.hostId) return;
    clearRoomTimer(room);
    room.gameState = newQuizState(room);
    room.status = "playing";
    startQuizQuestion(room);
  });

  socket.on("penalty:choose", payload => {
    const room = roomForSocket(socket), s = room?.gameState, id = socket.data.playerId;
    if (!room || room.game !== "penalty" || room.status !== "playing" || !s || s.phase !== "choosing") return;
    if (id !== s.keeperId && id !== s.shooterId) return;
    const zone = Number(payload?.zone);
    if (!Number.isInteger(zone) || zone < 0 || zone > 2 || s.choices[id] !== undefined) return;
    s.choices[id] = zone;
    if (Object.keys(s.choices).length === 2) resolvePenalty(room);
    else emitState(room);
  });

  socket.on("penalty:restart", () => {
    const room = roomForSocket(socket);
    if (!room || room.game !== "penalty" || socket.data.playerId !== room.hostId) return;
    clearRoomTimer(room);
    startPenalty(room);
    room.status = "playing";
    emitState(room);
  });

  socket.on("xo:move", payload => {
    const room = roomForSocket(socket), s = room?.gameState, id = socket.data.playerId;
    if (!room || room.game !== "xo" || !s || s.phase !== "playing" || s.turnId !== id) return;
    const index = Number(payload?.index);
    if (!Number.isInteger(index) || index < 0 || index > 8 || s.board[index]) return;
    const mark = s.marks[id];
    if (!mark) return;
    s.board[index] = mark; s.moves += 1;
    const line = checkXO(s.board);
    if (line) { s.phase = "finished"; s.winnerId = id; s.winningLine = line; }
    else if (s.moves >= 9) { s.phase = "finished"; s.winnerId = null; }
    else s.turnId = [...room.players.keys()].find(x => x !== id);
    emitState(room);
  });
  socket.on("xo:restart", () => {
    const room = roomForSocket(socket);
    if (!room || room.game !== "xo" || socket.data.playerId !== room.hostId) return;
    startXO(room); emitState(room);
  });

  socket.on("bg:roll", () => {
    const room = roomForSocket(socket), s = room?.gameState, id = socket.data.playerId;
    if (!room || room.game !== "backgammon" || !s || s.phase !== "playing" || s.turnId !== id || s.dice) return;
    const a = crypto.randomInt(1,7), b = crypto.randomInt(1,7);
    s.lastRoll = [a,b]; s.dice = a === b ? [a,a,a,a] : [a,b];
    const player = id === [...room.players.keys()][0] ? 0 : 1;
    const legal = getBestTurnMoves(s, player);
    if (!legal.length) {
      emitState(room);
      room.timer = setTimeout(() => {
        if (s.dice && s.turnId === id) { s.dice = null; s.turnId = [...room.players.keys()].find(x => x !== id); emitState(room); }
      }, 1800);
    } else emitState(room);
  });

  socket.on("bg:move", payload => {
    const room = roomForSocket(socket), s = room?.gameState, id = socket.data.playerId;
    if (!room || room.game !== "backgammon" || !s || s.phase !== "playing" || s.turnId !== id || !s.dice) return;
    const ids = [...room.players.keys()], player = id === ids[0] ? 0 : 1;
    const from = payload?.from === "bar" ? "bar" : Number(payload?.from);
    const to = payload?.to === "off" ? "off" : Number(payload?.to);
    const die = Number(payload?.die);
    const move = getBestTurnMoves(s, player).find(m => m.from === from && m.to === to && m.die === die);
    if (!move) return socket.emit("app:error","این حرکت طبق قوانین تخته‌نرد مجاز نیست.");
    const next = bgApply(s, player, move);
    s.board = next.board; s.bar = next.bar; s.off = next.off;
    s.dice.splice(s.dice.indexOf(die),1);
    s.lastMove = {player:id,from,to,die};
    if (s.off[player] >= 15) { s.phase = "finished"; s.winnerId = id; s.dice = null; }
    else if (!s.dice.length || !getBestTurnMoves(s, player).length) {
      s.dice = null; s.turnId = ids.find(x => x !== id);
    }
    emitState(room);
  });
  socket.on("bg:restart", () => {
    const room = roomForSocket(socket);
    if (!room || room.game !== "backgammon" || socket.data.playerId !== room.hostId) return;
    startBG(room); emitState(room);
  });

  socket.on("disconnect", () => {
    const room = roomForSocket(socket);
    if (!room) return;
    const p = room.players.get(socket.data.playerId);
    if (p) p.connected = false;
    promoteHostIfNeeded(room);
    emitState(room);
    if (![...room.players.values()].some(x => x.connected)) {
      clearRoomTimer(room);
      room.cleanupTimer = setTimeout(() => rooms.delete(room.code), ROOM_TTL);
    }
  });
});

if (require.main === module) server.listen(PORT, "0.0.0.0", () => {
  console.log("");
  console.log("  AMP — Local Multiplayer");
  console.log("  Local:  http://localhost:" + PORT);
  for (const ip of networkAddresses()) console.log("  LAN:    http://" + ip + ":" + PORT);
  console.log("");
  console.log("  Connect every phone and laptop to the SAME hotspot/Wi-Fi.");
  console.log("  Keep this terminal open while playing.");
});

module.exports = { server, io, rooms, networkAddresses, QUESTIONS, initialBG, bgSingleMoves, bgApply, getBestTurnMoves, checkXO, startPenalty, setPenaltyRoles, publicRoom };