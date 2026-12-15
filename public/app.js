"use strict";

const $ = (selector, root = document) => root.querySelector(selector);
const app = $("#app");
const connectionBadge = $("#connectionBadge");
const toast = $("#toast");
const helpDialog = $("#helpDialog");

const GAMES = {
  quiz: { title:"Quiz Battle", fa:"اطلاعات عمومی", icon:"✦", desc:"همه هم‌زمان جواب می‌دهند؛ سرعت و دقت برنده را مشخص می‌کند.", accent:"#63b8ff", max:"۲ تا ۸ نفر" },
  penalty: { title:"Penalty Shootout", fa:"ضربات پنالتی", icon:"⚽", desc:"یک نفر شوت می‌زند و دیگری جهت شیرجه دروازه‌بان را انتخاب می‌کند.", accent:"#65dfb5", max:"۲ نفر" },
  backgammon: { title:"Backgammon", fa:"تخته‌نرد", icon:"🎲", desc:"تخته‌نرد دونفره با تاس، حرکت قانونی، زدن مهره و جمع‌کردن.", accent:"#e4b779", max:"۲ نفر" },
  xo: { title:"Tic Tac Toe", fa:"دوز (XO)", icon:"✕", desc:"بازی سریع دونفره؛ سه علامت در یک ردیف برای برد کافی است.", accent:"#ae98ff", max:"۲ نفر" }
};

let screen = "home";
let room = null;
let myId = localStorage.getItem("amp-player-token") || makeToken();
let myName = localStorage.getItem("amp-player-name") || "";
let networkInfo = null;
let selectedGame = "quiz";
let quizSelected = false;
let lastQuizIndex = -1;
let penaltySubmitted = false;
let penaltyFingerprint = "";
let bgSelectedSource = null;
let toastTimer = null;

function makeToken() {
  const value = (crypto.randomUUID ? crypto.randomUUID() : "amp" + Math.random().toString(36).slice(2) + Date.now()).replace(/[^a-zA-Z0-9_-]/g, "");
  localStorage.setItem("amp-player-token", value);
  return value;
}
const socket = io({ auth:{ token:myId }, reconnection:true, reconnectionAttempts:Infinity, reconnectionDelay:700, reconnectionDelayMax:5000 });

socket.on("connect", () => {
  setConnection(true, "متصل به سرور");
});
socket.on("disconnect", () => {
  setConnection(false, "ارتباط قطع شد؛ تلاش مجدد...");
});
socket.on("connect_error", () => setConnection(false, "سرور در دسترس نیست"));
socket.on("session", token => {
  myId = token;
  localStorage.setItem("amp-player-token", token);
});
socket.on("room:entered", () => showToast("با موفقیت وارد اتاق شدی."));
socket.on("room:state", nextRoom => {
  if (room && room.code !== nextRoom.code) bgSelectedSource = null;
  if (nextRoom.game === "quiz" && nextRoom.state && nextRoom.state.index !== lastQuizIndex) {
    lastQuizIndex = nextRoom.state.index;
    quizSelected = false;
  }
  if (nextRoom.game === "penalty" && nextRoom.state) {
    const s = nextRoom.state;
    const fingerprint = [s.suddenDeath,s.shotIndex,s.extraIndex].join("-");
    if (fingerprint !== penaltyFingerprint) {
      penaltyFingerprint = fingerprint;
      penaltySubmitted = false;
    }
  }
  if (nextRoom.game === "backgammon" && nextRoom.state?.lastMove) {
    const move = nextRoom.state.lastMove;
    if (move.player !== myId) bgSelectedSource = null;
  }
  room = nextRoom;
  screen = "room";
  render();
});
socket.on("app:error", message => showToast(message || "خطا در اجرای درخواست."));
socket.on("room:closed", () => { room=null; screen="home"; render(); showToast("اتاق بسته شد."); });

function setConnection(online, label) {
  connectionBadge.className = "connection-badge " + (online ? "online" : "offline");
  connectionBadge.innerHTML = "<i></i><span>" + esc(label) + "</span>";
}
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[ch]));
}
function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}
function getName() {
  const field = $("#playerName");
  const value = (field?.value || myName || "").trim().slice(0,20);
  if (!value) {
    showToast("اول اسم نمایشی‌ات رو وارد کن.");
    field?.focus();
    return null;
  }
  myName = value;
  localStorage.setItem("amp-player-name", value);
  return value;
}
async function loadNetworkInfo() {
  try {
    const response = await fetch("./api/info", {cache:"no-store"});
    if (!response.ok) throw new Error("Network info unavailable");
    networkInfo = await response.json();
  } catch {
    networkInfo = {addresses:[],urls:[]};
  }
  if (screen === "home") render();
}
function preferredAccessUrl() {
  if (location.hostname && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") return location.origin;
  return networkInfo?.urls?.[0] || location.origin;
}
async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const temp = document.createElement("textarea");
    temp.value = value; document.body.appendChild(temp); temp.select();
    document.execCommand("copy"); temp.remove();
  }
  showToast("آدرس کپی شد.");
}
function networkPanel() {
  const urls = networkInfo?.urls || [];
  const usable = location.hostname !== "localhost" && location.hostname !== "127.0.0.1" ? [location.origin, ...urls.filter(u => u !== location.origin)] : urls;
  const unique = [...new Set(usable)];
  return `
    <section class="connection-panel">
      <h3 class="panel-title">اتصال محلی و هات‌اسپات</h3>
      <p class="panel-subtitle">همه دستگاه‌ها باید به یک Wi-Fi یا Hotspot مشترک وصل باشند. این سرور اینترنت نمی‌خواهد.</p>
      ${unique.length ? `
        <div class="network-addresses">
          ${unique.map(url => `<div class="address-row"><code>${esc(url)}</code><button type="button" data-copy="${esc(url)}">کپی آدرس</button></div>`).join("")}
        </div>
        <div class="qr-line">
          <img src="./api/qr?text=${encodeURIComponent(preferredAccessUrl())}" alt="QR اتصال محلی" loading="lazy">
          <p>با گوشی QR را اسکن کن تا صفحه AMP در همان شبکه باز شود. اگر چند آدرس می‌بینی، آدرس مربوط به هات‌اسپات فعال را انتخاب کن.</p>
        </div>
      ` : `<div class="empty-note">هنوز آدرس شبکه پیدا نشده است. Wi-Fi یا Hotspot لپ‌تاپ را روشن کن و صفحه را تازه‌سازی کن.</div>`}
      <div class="notice notice-warning" style="margin-top:13px">اگر گوشی‌ها همدیگر را نمی‌بینند، ممکن است Hotspot ارتباط بین دستگاه‌ها را مسدود کرده باشد. برای بازی، جداسازی کلاینت‌ها باید خاموش باشد.</div>
      <button class="ghost-button full" type="button" data-action="refresh-network">تازه‌سازی آدرس‌های شبکه</button>
    </section>
  `;
}

function renderHome() {
  const staticNotice = window.AMP_STATIC_PREVIEW ? `
    <div class="notice notice-warning static-preview-notice">
      این لینک نسخه پیش‌نمایش AMP روی GitHub Pages است. ظاهر سایت روی گوشی قابل مشاهده است، اما برای مسابقه چندنفره و اتصال هات‌اسپات باید سرور محلی روی لپ‌تاپ اجرا شود.
    </div>` : "";
  app.innerHTML = `
    <section class="hero">
      <div>
        <div class="eyebrow">LOCAL MULTIPLAYER · NO INTERNET REQUIRED</div>
        <h1>AMP <span>ARENA</span></h1>
        <p>چهار بازی، یک شبکه مشترک. گوشی‌ها و لپ‌تاپ‌ها را به یک هات‌اسپات وصل کن، اتاق بساز و رو‌در‌رو رقابت کن؛ ارتباط بازی داخل شبکه محلی انجام می‌شود.</p>
      </div>
      <div class="hero-art" aria-hidden="true">
        <div class="hero-orbit"><div class="hero-bolt">A</div></div>
        <div class="hero-label">CONNECT · COMPETE · WIN</div>
      </div>
    </section>
    ${staticNotice}

    <div class="section-heading">
      <div><h2>انتخاب بازی</h2><p>برای هر بازی، اتاق و مسابقه مستقل ساخته می‌شود.</p></div>
      <span class="pill">۴ بازی آماده رقابت</span>
    </div>

    <section class="game-grid">
      ${Object.entries(GAMES).map(([id,g]) => `
        <article class="game-card" style="--accent:${g.accent};--glow:${g.accent}">
          <div>
            <div class="game-icon">${g.icon}</div>
            <h3>${g.fa}</h3>
            <p>${g.desc}</p>
          </div>
          <div class="game-meta"><span>${g.max}</span><button class="ghost-button" type="button" data-create-game="${id}">ساخت اتاق ←</button></div>
        </article>`).join("")}
    </section>

    <section class="home-bottom">
      <div class="join-panel">
        <h3 class="panel-title">ورود به مسابقه</h3>
        <p class="panel-subtitle">کد شش‌رقمی اتاقی را وارد کن که میزبان برایت فرستاده است.</p>
        <label class="field-label" for="playerName">نام بازیکن</label>
        <input class="text-input" id="playerName" maxlength="20" placeholder="مثلاً امیرحسین" value="${esc(myName)}" autocomplete="nickname">
        <label class="field-label" for="roomCode">کد اتاق</label>
        <input class="text-input" id="roomCode" maxlength="6" inputmode="numeric" placeholder="مثلاً ۴۸۲۱۹۵" dir="ltr">
        <button class="primary-button full" type="button" data-action="join-room">ورود به اتاق</button>
      </div>
      ${networkPanel()}
    </section>
    <div class="footer-note">AMP LOCAL GAME NETWORK · BUILT FOR FRIENDS</div>
  `;
}
function getPlayer(id) {
  return room?.players?.find(p => p.id === id) || {name:"بازیکن"};
}
function playerName(id) {
  return esc(getPlayer(id).name);
}
function roomSidebar() {
  const host = room.hostId === myId;
  const address = preferredAccessUrl();
  return `
    <aside class="room-sidebar">
      <section class="room-card">
        <div class="eyebrow">ROOM CODE</div>
        <div class="room-code-wrap"><div class="room-code">${esc(room.code)}</div><button class="secondary-button" type="button" data-copy="${esc(room.code)}">کپی کد</button></div>
        <p class="panel-subtitle" style="margin:10px 0 0">این کد را برای بازیکنان بفرست. آن‌ها باید ابتدا به آدرس محلی AMP وصل شوند.</p>
        <div class="qr-line">
          <img src="./api/qr?text=${encodeURIComponent(address)}" alt="QR آدرس سرور">
          <p>اسکن QR برای بازکردن AMP روی دستگاه دیگر. سپس کد اتاق را وارد کنند.</p>
        </div>
      </section>
      <section class="room-card">
        <h3 class="panel-title">بازیکنان <span style="color:var(--muted);font-size:11px">(${room.players.length}/${room.game === "quiz" ? 8 : 2})</span></h3>
        <div class="players-list" style="margin-top:13px">
          ${room.players.map((p,i) => `
            <div class="player-row">
              <div class="avatar">${esc(p.name.slice(0,1).toUpperCase())}</div>
              <div class="player-info"><b>${esc(p.name)} ${p.id === myId ? "(تو)" : ""}</b><small>${p.connected ? "متصل" : "در حال اتصال مجدد..."}</small></div>
              ${p.id === room.hostId ? '<span class="host-label">میزبان</span>' : '<span class="player-status">●</span>'}
            </div>`).join("")}
        </div>
      </section>
      <section class="room-card">
        <h3 class="panel-title">وضعیت اتصال</h3>
        <p class="panel-subtitle" style="margin:7px 0 0">تمام دستگاه‌ها باید روی یک هات‌اسپات یا Wi-Fi باشند. پنجره سرور روی لپ‌تاپ میزبان باید باز بماند.</p>
        <button class="ghost-button full" type="button" data-action="help">راهنمای اتصال</button>
        <button class="danger-button full" type="button" data-action="leave-room">خروج از اتاق</button>
      </section>
    </aside>
  `;
}
function waitingStage() {
  const host = room.hostId === myId;
  const game = GAMES[room.game];
  const enough = room.game === "quiz" ? room.players.length >= 2 : room.players.length === 2;
  return `
    <div class="game-stage">
      <div class="stage-top"><div><h2>${game.fa}</h2><p>${game.title}</p></div><span class="pill">در انتظار بازیکن</span></div>
      <div class="waiting-state">
        <div class="waiting-icon">${game.icon}</div>
        <h3>${enough ? "همه آماده‌اند؟" : "منتظر بازیکن‌های دیگه..."}</h3>
        <p>${host ? (enough ? "می‌تونی مسابقه رو شروع کنی. با شروع بازی، بازیکن جدید وارد این مسابقه نمی‌شود." : "کد اتاق یا QR را برای دوستانت بفرست. وقتی بازیکن‌ها وارد شدند، دکمه شروع فعال می‌شود.") : "وقتی میزبان بازیکن‌های لازم را جمع کند، مسابقه را شروع می‌کند."}</p>
        <div class="player-count">${room.players.length} بازیکن متصل</div>
        ${host ? `<button class="primary-button" type="button" data-action="start-game" ${enough ? "" : "disabled"}>شروع مسابقه</button>` : '<span class="pill">منتظر شروع توسط میزبان</span>'}
      </div>
    </div>
  `;
}
function roomHeader() {
  const g = GAMES[room.game];
  return `
    <div class="room-head">
      <div><button class="back-link" type="button" data-action="leave-room">← بازگشت به بازی‌ها</button><h1 class="room-title">${g.fa}</h1><p class="room-subtitle">${g.title} · اتاق ${room.code}</p></div>
      <span class="pill ${room.status === "playing" ? "live" : ""}">${room.status === "playing" ? "● مسابقه فعال" : "اتاق انتظار"}</span>
    </div>
  `;
}
function renderRoom() {
  app.innerHTML = roomHeader() + `
    <div class="room-layout">
      <section class="room-main">${room.status === "waiting" ? waitingStage() : renderGameStage()}</section>
      ${roomSidebar()}
    </div>
  `;
}

function renderGameStage() {
  if (!room.state) return '<div class="game-stage"><div class="waiting-state"><div class="loader"></div><p>در حال همگام‌سازی بازی...</p></div></div>';
  if (room.game === "quiz") return renderQuiz(room.state);
  if (room.game === "penalty") return renderPenalty(room.state);
  if (room.game === "xo") return renderXO(room.state);
  if (room.game === "backgammon") return renderBackgammon(room.state);
  return "";
}

function renderQuiz(s) {
  if (s.phase === "finished") {
    return `<div class="game-stage"><div class="stage-top"><div><h2>Quiz Battle</h2><p>پایان مسابقه</p></div><span class="pill">نتیجه نهایی</span></div>
      <div class="waiting-state"><div class="waiting-icon">🏆</div><h3>مسابقه تمام شد!</h3><p>رتبه‌بندی نهایی بر اساس پاسخ‌های صحیح و سرعت پاسخ‌گویی.</p></div>
      <div class="leaderboard">${s.leaderboard.map((p,i)=>`<div class="leader-row"><span class="leader-rank">${i+1}</span><b>${esc(p.name)}</b><span>${p.score} امتیاز</span></div>`).join("")}</div>
      ${room.hostId===myId ? '<button class="primary-button full" type="button" data-action="quiz-restart">مسابقه دوباره</button>' : '<p class="panel-subtitle" style="text-align:center;margin-top:12px">منتظر میزبان برای مسابقه بعدی بمان.</p>'}
    </div>`;
  }
  const q = s.question;
  if (!q) return "";
  const reveal = s.phase === "reveal";
  return `
    <div class="game-stage">
      <div class="stage-top"><div><h2>Quiz Battle</h2><p>${esc(q.category)} · سؤال ${s.index+1} از ${s.total}</p></div><span class="pill ${reveal ? "" : "live"}">${reveal ? "پاسخ صحیح" : "● در حال پاسخ‌گویی"}</span></div>
      <div class="quiz-question">
        <div class="stage-top"><span class="pill">پاسخ‌ها: ${s.answersCount}/${room.players.length}</span><span class="timer-number" data-deadline="${s.deadline}">۱۵ ثانیه</span></div>
        <div class="quiz-progress"><span data-progress-deadline="${s.deadline}"></span></div>
        <h3>${esc(q.text)}</h3>
        <div class="quiz-options">
          ${q.options.map((option,i)=>{
            let cls = "quiz-option";
            if (reveal && i === q.correctIndex) cls += " correct";
            if (!reveal && quizSelected) cls += " selected";
            return `<button class="${cls}" type="button" data-quiz-answer="${i}" ${reveal || quizSelected ? "disabled" : ""}><span class="option-letter">${["الف","ب","ج","د"][i]}</span><span>${esc(option)}</span></button>`;
          }).join("")}
        </div>
        <div class="quiz-feedback">${reveal ? "پاسخ صحیح مشخص شد؛ سؤال بعدی به‌زودی شروع می‌شود." : quizSelected ? "پاسخت ثبت شد. منتظر بقیه بازیکن‌ها بمان." : "برای امتیاز سرعتی، زودتر پاسخ درست را انتخاب کن."}</div>
      </div>
    </div>
  `;
}
function renderPenalty(s) {
  const keeper = s.keeperId === myId;
  const shooter = s.shooterId === myId;
  const isChoosing = s.phase === "choosing";
  const role = keeper ? "دروازه‌بان" : shooter ? "زننده ضربه" : "تماشاگر";
  const ownGoals = s.goals[myId] || 0;
  const opponent = room.players.find(p=>p.id!==myId);
  const opponentGoals = s.goals[opponent?.id] || 0;
  let result = "";
  if (s.phase === "reveal" && s.reveal) {
    const r = s.reveal;
    result = `<div class="penalty-result ${r.goal ? "goal" : "save"}"><strong>${r.goal ? "⚽ گل!" : "🧤 مهار شد!"}</strong><span>${esc(r.shooterName)} · شوت ${["چپ","وسط","راست"][r.shooterChoice]} · شیرجه ${["چپ","وسط","راست"][r.keeperChoice]}</span></div>`;
  } else if (s.phase === "finished") {
    result = `<div class="penalty-result ${s.winnerId === myId ? "goal" : "save"}"><strong>${s.winnerId ? (s.winnerId === myId ? "🏆 تو برنده شدی!" : "مسابقه تمام شد") : "بازی مساوی شد"}</strong><span>نتیجه نهایی: ${ownGoals} - ${opponentGoals}</span></div>${room.hostId===myId ? '<button class="primary-button full" type="button" data-action="penalty-restart">ضربات دوباره</button>' : '<p class="panel-subtitle" style="text-align:center">منتظر میزبان برای مسابقه بعدی بمان.</p>'}`;
  }
  const zones = ["چپ","وسط","راست"];
  const choiceButtons = isChoosing ? zones.map((zone,i)=>`
    <button class="goal-zone" type="button" data-penalty-zone="${i}" ${(!keeper && !shooter) || penaltySubmitted ? "disabled" : ""}>
      <span class="keeper-glove">${keeper ? "🧤" : shooter ? "⚽" : "•"}</span><span>${zone}</span><small>${keeper ? "شیرجه به این سمت" : "شوت به این سمت"}</small>
    </button>`).join("") : zones.map((zone,i)=>{
      const r=s.reveal;
      const active=r && (i===r.keeperChoice || i===r.shooterChoice);
      const ball = r && i===r.shooterChoice ? '<span class="ball-flight">⚽</span>' : "";
      const glove = r && i===r.keeperChoice ? '<span class="keeper-dive">🧤</span>' : "";
      return `<div class="goal-zone ${active ? "active" : ""}">${ball}${glove}<span>${zone}</span></div>`;
    }).join("");
  return `
    <div class="game-stage">
      <div class="stage-top"><div><h2>Penalty Shootout</h2><p>${s.suddenDeath ? "ضربات مرگ ناگهانی" : "۵ ضربه برای هر بازیکن"} · نقش تو: ${role}</p></div><span class="pill ${isChoosing ? "live" : ""}">${s.phase==="finished"?"پایان مسابقه":s.phase==="reveal"?"نتیجه ضربه":"انتخاب هم‌زمان"}</span></div>
      <div class="score-row">
        <div class="score-chip"><b>${ownGoals}</b><span>${esc(getPlayer(myId).name)}</span></div><div class="score-separator">—</div>
        <div class="score-chip"><b>${opponentGoals}</b><span>${esc(opponent?.name || "حریف")}</span></div>
      </div>
      <div class="penalty-field">
        <div class="goal-frame"><div class="goal-zones">${choiceButtons}</div></div>
        <p class="penalty-hint">${isChoosing ? (penaltySubmitted ? "انتخاب تو ثبت شد؛ انتخاب طرف مقابل مخفی است." : (keeper ? "جهت شیرجه دروازه‌بان را انتخاب کن." : shooter ? "محل شوت را انتخاب کن." : "منتظر انتخاب دو بازیکن اصلی بمان.")) : s.phase==="reveal" ? "انتخاب‌ها هم‌زمان آشکار شدند." : "ضربات این مسابقه به پایان رسید."}</p>
        ${result}
      </div>
      <div class="notice notice-info">انتخاب‌ها تا وقتی هر دو بازیکن تصمیم نگرفته‌اند، برای طرف مقابل مخفی می‌ماند. جهت یکسان = مهار؛ جهت متفاوت = گل.</div>
    </div>
  `;
}
function renderXO(s) {
  const isMyTurn = s.turnId === myId;
  const me = getPlayer(myId), opponent = room.players.find(p=>p.id!==myId);
  const myMark = me.mark || (room.players[0]?.id===myId ? "X" : "O");
  const winnerText = s.phase === "finished" ? (s.winnerId ? (s.winnerId===myId ? "تو برنده شدی!" : "حریف برنده شد") : "بازی مساوی شد") : (isMyTurn ? "نوبت توست" : "نوبت حریف");
  return `
    <div class="game-stage">
      <div class="stage-top"><div><h2>Tic Tac Toe</h2><p>دوز دونفره · تو ${myMark} هستی</p></div><span class="pill ${isMyTurn && s.phase==="playing" ? "live" : ""}">${winnerText}</span></div>
      <div class="score-row"><div class="score-chip"><b style="color:#83c0ff">X</b><span>${esc(room.players.find(p=>p.mark==="X")?.name || room.players[0]?.name || "")}</span></div><div class="score-chip"><b style="color:#65dfce">O</b><span>${esc(room.players.find(p=>p.mark==="O")?.name || room.players[1]?.name || "")}</span></div></div>
      <div class="xo-board">
        ${s.board.map((v,i)=>`<button class="xo-cell ${v==="O"?"o":""} ${s.winningLine?.includes(i)?"win":""}" type="button" data-xo-cell="${i}" ${v || !isMyTurn || s.phase!=="playing" ? "disabled" : ""}>${esc(v)}</button>`).join("")}
      </div>
      ${s.phase==="finished" ? `<div style="text-align:center"><div class="notice notice-info">${winnerText}</div>${room.hostId===myId ? '<button class="primary-button" style="margin-top:12px" data-action="xo-restart">بازی مجدد</button>' : '<p class="panel-subtitle">منتظر میزبان برای شروع مجدد بمان.</p>'}</div>` : ""}
    </div>
  `;
}

function renderBGPoint(index, position, s, selected, legal) {
  const value = s.board[index], count = Math.abs(value);
  const isTarget = selected !== null && legal.some(m => m.from === selected && m.to === index);
  const classes = ["bg-point",position];
  if (selected === index) classes.push("selected");
  if (isTarget) classes.push("target");
  const checkers = Array.from({length:Math.min(count,5)},()=>`<i class="checker ${value>0?"white":"black"}"></i>`).join("");
  return `<button type="button" class="${classes.join(" ")}" data-bg-point="${index}" title="خانه ${index+1}">
    <span class="point-number">${index+1}</span><span class="checker-stack">${checkers}</span>${count>5?`<small>+${count-5}</small>`:""}
  </button>`;
}
function renderBackgammon(s) {
  const ids = room.players.map(p=>p.id);
  const playerIndex = ids[0] === myId ? 0 : 1;
  const isMyTurn = s.turnId === myId;
  const legal = s.legalMoves || [];
  const selectedMoves = bgSelectedSource === null ? [] : legal.filter(m=>String(m.from)===String(bgSelectedSource));
  const top = Array.from({length:12},(_,i)=>23-i);
  const bottom = Array.from({length:12},(_,i)=>i);
  const sourceCounts = playerIndex===0 ? s.bar[0] : s.bar[1];
  const offCount = s.off[playerIndex];
  const opponent = room.players.find(p=>p.id!==myId);
  const status = s.phase==="finished" ? (s.winnerId===myId ? "تو برنده شدی!" : "حریف برنده شد") : isMyTurn ? (s.dice ? "حرکت مهره‌ها" : "نوبت تو · تاس بریز") : "نوبت حریف";
  const dice = s.dice ? s.dice.map((d,i)=>`<span class="pill">${d}</span>`).join("") : "—";
  return `
    <div class="game-stage">
      <div class="stage-top"><div><h2>Backgammon</h2><p>تخته‌نرد استاندارد · سفید: ${esc(room.players[0]?.name||"")} · مشکی: ${esc(room.players[1]?.name||"")}</p></div><span class="pill ${isMyTurn && s.phase==="playing" ? "live" : ""}">${status}</span></div>
      <div class="score-row">
        <div class="score-chip"><b>${s.off[0]}</b><span>خارج‌شده سفید</span></div>
        <div class="score-chip"><b>${s.off[1]}</b><span>خارج‌شده مشکی</span></div>
        <div class="score-chip"><b>${dice}</b><span>تاس‌های باقی‌مانده</span></div>
      </div>
      <div class="bg-board" aria-label="صفحه تخته نرد">
        ${top.map((idx,i)=>renderBGPoint(idx,"top",s,bgSelectedSource,legal)).join("")}
        ${bottom.map((idx,i)=>renderBGPoint(idx,"bottom",s,bgSelectedSource,legal)).join("")}
      </div>
      <div class="bg-middle"><span>نوار سفید: ${s.bar[0]}</span><span>نوار مشکی: ${s.bar[1]}</span><span>مهره‌های خارج‌شده تو: ${offCount}</span></div>
      <div class="bg-actions">
        <button class="primary-button" type="button" data-action="bg-roll" ${!isMyTurn || !!s.dice || s.phase!=="playing" ? "disabled" : ""}>🎲 انداختن تاس</button>
        <button class="ghost-button" type="button" data-bg-point="bar" ${!isMyTurn || !sourceCounts || !legal.some(m=>m.from==="bar") ? "disabled" : ""}>انتخاب مهره روی بار (${sourceCounts})</button>
        <button class="ghost-button" type="button" data-bg-point-clear>لغو انتخاب</button>
      </div>
      ${bgSelectedSource!==null ? `<div class="panel-subtitle" style="margin:13px 0 6px">مقصد مجاز برای مهره انتخاب‌شده:</div><div class="bg-move-list">
        ${selectedMoves.length ? selectedMoves.map((m,i)=>`<button type="button" class="bg-move" data-bg-move="${encodeURIComponent(JSON.stringify(m))}">${m.to==="off"?"خارج‌کردن مهره":"خانه "+(m.to+1)} · تاس ${m.die}</button>`).join("") : '<span class="empty-note">برای این خانه حرکت مجازی وجود ندارد.</span>'}
      </div>` : s.dice && isMyTurn ? '<p class="panel-subtitle" style="margin-top:12px">یکی از خانه‌های دارای مهره خودت را انتخاب کن تا حرکت‌های مجاز نمایش داده شوند.</p>' : ""}
      ${s.phase==="finished" ? `<div class="notice notice-info" style="margin-top:14px">${status}</div>${room.hostId===myId?'<button class="primary-button" style="margin-top:12px" data-action="bg-restart">شروع مجدد</button>':'<p class="panel-subtitle">منتظر میزبان برای شروع مجدد بمان.</p>'}` : ""}
    </div>
  `;
}

function render() {
  if (screen === "room" && room) renderRoom();
  else renderHome();
}
function startCreate(game) {
  const name = getName();
  if (!name) return;
  selectedGame = game;
  socket.emit("room:create", {game,name});
}
function joinRoom() {
  const name = getName();
  if (!name) return;
  const code = ($("#roomCode")?.value || "").replace(/\D/g,"").slice(0,6);
  if (code.length !== 6) return showToast("کد اتاق باید شش رقم باشد.");
  socket.emit("room:join", {code,name});
}
function handleBGPoint(raw) {
  if (!room?.state || room.game!=="backgammon") return;
  const state=room.state;
  if (state.turnId!==myId || !state.dice) return;
  const source = raw === "bar" ? "bar" : Number(raw);
  if (!state.legalMoves.some(m=>String(m.from)===String(source))) {
    showToast("این خانه مهره قابل حرکت ندارد یا حرکت مجاز نیست.");
    return;
  }
  bgSelectedSource=source;
  render();
}

document.addEventListener("click", event => {
  const target = event.target.closest("button,[data-create-game]");
  if (!target) return;
  if (target.dataset.createGame) return startCreate(target.dataset.createGame);
  if (target.dataset.copy) return copyText(target.dataset.copy);
  if (target.dataset.quizAnswer !== undefined) {
    if (!quizSelected && room?.state?.phase==="question") {
      quizSelected=true;
      socket.emit("quiz:answer",{choice:Number(target.dataset.quizAnswer)});
      render();
    }
    return;
  }
  if (target.dataset.penaltyZone !== undefined) {
    if (!penaltySubmitted && room?.state?.phase==="choosing") {
      penaltySubmitted=true;
      socket.emit("penalty:choose",{zone:Number(target.dataset.penaltyZone)});
      render();
    }
    return;
  }
  if (target.dataset.xoCell !== undefined) return socket.emit("xo:move",{index:Number(target.dataset.xoCell)});
  if (target.dataset.bgPoint !== undefined) return handleBGPoint(target.dataset.bgPoint);
  if (target.dataset.bgMove) {
    try {
      const move=JSON.parse(decodeURIComponent(target.dataset.bgMove));
      socket.emit("bg:move",move);
      bgSelectedSource=null;
    } catch { showToast("حرکت قابل خواندن نیست."); }
    return;
  }
  if (target.hasAttribute("data-bg-point-clear")) { bgSelectedSource=null; render(); return; }
  switch(target.dataset.action) {
    case "join-room": return joinRoom();
    case "start-game": return socket.emit("room:start");
    case "leave-room":
      socket.emit("room:leave"); room=null; screen="home"; bgSelectedSource=null; render(); return;
    case "refresh-network": return loadNetworkInfo();
    case "help": return helpDialog.showModal();
    case "xo-restart": return socket.emit("xo:restart");
    case "quiz-restart": return socket.emit("quiz:restart");
    case "penalty-restart": return socket.emit("penalty:restart");
    case "bg-roll": return socket.emit("bg:roll");
    case "bg-restart": return socket.emit("bg:restart");
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Enter" && event.target.id === "roomCode") joinRoom();
  if (event.key === "Enter" && event.target.id === "playerName") $("#roomCode")?.focus();
});
$("#helpButton").addEventListener("click",()=>helpDialog.showModal());

setInterval(() => {
  const timer = $("[data-deadline]");
  if (timer && room?.game==="quiz" && room.state?.phase==="question") {
    const remaining = Math.max(0, Number(timer.dataset.deadline)-Date.now());
    timer.textContent = Math.ceil(remaining/1000) + " ثانیه";
    const progress=$("[data-progress-deadline]");
    if (progress) progress.style.width = Math.max(0,remaining/15000*100)+"%";
  }
}, 200);

render();
loadNetworkInfo();