// 챗GPT · 클로드 · 뮤즈 AI 협업 채팅방
// GitHub Pages(정적) + Firebase Realtime Database(실시간 동기화) + 선택적 AI API 직접 호출
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  ref,
  push,
  set,
  update,
  onValue,
  query,
  orderByChild,
  limitToLast,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

// ────────────────────────────────────────────────
// Firebase 설정 (Firebase Console > 프로젝트 설정에서 발급된 공개용 웹 앱 설정)
// ※ 이 값들은 웹 앱 식별자이며 비밀 키가 아닙니다. 실제 접근 제어는 Realtime Database 보안 규칙이 담당합니다.
// ────────────────────────────────────────────────
const firebaseConfig = {
  apiKey: "AIzaSyDsAtlQWYEnD77jX2L-FW8ebkAD2UwlcM4",
  authDomain: "ai-collab-chat-97473.firebaseapp.com",
  databaseURL: "https://ai-collab-chat-97473-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "ai-collab-chat-97473",
  storageBucket: "ai-collab-chat-97473.firebasestorage.app",
  messagingSenderId: "719574492066",
  appId: "1:719574492066:web:594273d1f893546ddd88fb",
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// ────────────────────────────────────────────────
// 상수
// ────────────────────────────────────────────────
const CHANNELS = [
  { id: "general", name: "전체-협업방" },
  { id: "ideas", name: "아이디어-기획" },
  { id: "content", name: "콘텐츠-제작" },
  { id: "resources", name: "자료-공유" },
];

const ROLES = {
  jinhyang: { name: "정진향", color: "#7c3aed", short: "정", ai: null },
  myeonggeun: { name: "송명근", color: "#2563eb", short: "송", ai: null },
  chatgpt: { name: "챗GPT", color: "#10a37f", short: "G", ai: "openai" },
  claude: { name: "클로드", color: "#d97757", short: "C", ai: "anthropic" },
  muse: { name: "뮤즈", color: "#f59e0b", short: "M", ai: "gemini" },
  pickle: { name: "피클", color: "#65a30d", short: "P", ai: null },
};

const MENTION_ALIASES = {
  "챗gpt": "chatgpt",
  chatgpt: "chatgpt",
  gpt: "chatgpt",
  "클로드": "claude",
  claude: "claude",
  "뮤즈": "muse",
  muse: "muse",
  gemini: "muse",
  "제미나이": "muse",
};

const AI_DEFAULTS = {
  openai: { model: "gpt-4o-mini", label: "챗GPT" },
  anthropic: { model: "claude-sonnet-4-5", label: "클로드" },
  gemini: { model: "gemini-3.5-flash-lite", label: "뮤즈" },
};

const AI_SYSTEM = {
  openai:
    '당신은 팀 협업 채팅방("챗GPT · 클로드 · 뮤즈 AI 협업 채팅방")의 AI 참여자 "챗GPT"입니다. 팀원들과 한국어로 대화하며 실무에 바로 쓸 수 있게 간결하고 명확하게 답하세요. 필요하면 짧은 목록을 사용하세요. 이전 대화 맥락을 고려하되 모르는 것은 지어내지 마세요.',
  anthropic:
    '당신은 팀 협업 채팅방("챗GPT · 클로드 · 뮤즈 AI 협업 채팅방")의 AI 참여자 "클로드"입니다. 팀원들과 한국어로 대화하며 실무에 바로 쓸 수 있게 간결하고 명확하게 답하세요. 필요하면 짧은 목록을 사용하세요. 이전 대화 맥락을 고려하되 모르는 것은 지어내지 마세요.',
  gemini:
    '당신은 팀 협업 채팅방("챗GPT · 클로드 · 뮤즈 AI 협업 채팅방")의 AI 참여자 "뮤즈"입니다. 팀원들과 한국어로 대화하며 실무에 바로 쓸 수 있게 간결하고 명확하게 답하세요. 필요하면 짧은 목록을 사용하세요. 이전 대화 맥락을 고려하되 모르는 것은 지어내지 마세요.',
};

const LS_ROLE = "collabchat_role_v1";
const LS_CHANNEL = "collabchat_channel_v1";
const LS_AI = "collabchat_ai_settings_v1";

// ────────────────────────────────────────────────
// 상태
// ────────────────────────────────────────────────
const state = {
  channel: CHANNELS.some((c) => c.id === localStorage.getItem(LS_CHANNEL))
    ? localStorage.getItem(LS_CHANNEL)
    : CHANNELS[0].id,
  myRole: ROLES[localStorage.getItem(LS_ROLE)] ? localStorage.getItem(LS_ROLE) : "jinhyang",
  messages: [],
  unsubscribe: null,
  activeAi: new Set(),
};

// ────────────────────────────────────────────────
// DOM
// ────────────────────────────────────────────────
const $ = (sel) => document.querySelector(sel);
const el = {
  connStatus: $("#connStatus"),
  channelTabs: $("#channelTabs"),
  pinnedBar: $("#pinnedBar"),
  messages: $("#messages"),
  typing: $("#typingIndicator"),
  rolePicker: $("#rolePicker"),
  composer: $("#composer"),
  input: $("#messageInput"),
  sendBtn: $("#sendBtn"),
  toast: $("#toast"),
  modal: $("#settingsModal"),
  openSettingsBtn: $("#openSettingsBtn"),
  closeSettingsBtn: $("#closeSettingsBtn"),
  cancelSettingsBtn: $("#cancelSettingsBtn"),
  saveSettingsBtn: $("#saveSettingsBtn"),
  clearSettingsBtn: $("#clearSettingsBtn"),
};

// ────────────────────────────────────────────────
// 연결 상태 표시
// ────────────────────────────────────────────────
onValue(ref(db, ".info/connected"), (snap) => {
  const online = snap.val() === true;
  el.connStatus.textContent = online ? "● 실시간 연결됨" : "● 연결 끊김";
  el.connStatus.classList.toggle("online", online);
  el.connStatus.classList.toggle("offline", !online);
  el.connStatus.classList.remove("connecting");
});

// ────────────────────────────────────────────────
// 채널 탭
// ────────────────────────────────────────────────
function renderChannelTabs() {
  el.channelTabs.innerHTML = "";
  for (const ch of CHANNELS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "channel-tab" + (ch.id === state.channel ? " active" : "");
    btn.setAttribute("aria-pressed", ch.id === state.channel ? "true" : "false");
    const hash = document.createElement("span");
    hash.className = "hash";
    hash.textContent = "#";
    btn.append(hash, document.createTextNode(ch.name));
    btn.addEventListener("click", () => switchChannel(ch.id));
    el.channelTabs.appendChild(btn);
  }
}

function switchChannel(channelId) {
  if (channelId === state.channel) return;
  state.channel = channelId;
  localStorage.setItem(LS_CHANNEL, channelId);
  history.replaceState(null, "", "#" + channelId);
  for (const id of state.activeAi) state.activeAi.delete(id);
  renderTyping();
  renderChannelTabs();
  subscribeChannel();
  el.input.focus();
}

// ────────────────────────────────────────────────
// 역할 선택
// ────────────────────────────────────────────────
function renderRolePicker() {
  el.rolePicker.innerHTML = "";
  for (const [id, role] of Object.entries(ROLES)) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "role-chip" + (id === state.myRole ? " selected" : "");
    chip.style.setProperty("--role-color", role.color);
    chip.setAttribute("role", "radio");
    chip.setAttribute("aria-checked", id === state.myRole ? "true" : "false");
    chip.title = role.ai ? `${role.name} 역할로 직접 보내기` : `${role.name} 역할로 보내기`;

    const av = document.createElement("span");
    av.className = "chip-avatar";
    av.style.background = role.color;
    av.textContent = role.short;

    const nm = document.createElement("span");
    nm.textContent = role.name;

    chip.append(av, nm);
    chip.addEventListener("click", () => {
      state.myRole = id;
      localStorage.setItem(LS_ROLE, id);
      renderRolePicker();
      el.input.placeholder = `${role.name}(으)로 메시지 입력… (Enter 전송 · Shift+Enter 줄바꿈)`;
    });
    el.rolePicker.appendChild(chip);
  }
}

// ────────────────────────────────────────────────
// 실시간 메시지 구독
// ────────────────────────────────────────────────
function subscribeChannel() {
  if (state.unsubscribe) {
    state.unsubscribe();
    state.unsubscribe = null;
  }
  state.messages = [];
  el.messages.innerHTML = "";
  renderPinned();

  const q = query(
    ref(db, `channels/${state.channel}/messages`),
    orderByChild("ts"),
    limitToLast(200)
  );

  state.unsubscribe = onValue(
    q,
    (snap) => {
      const val = snap.val() || {};
      const list = Object.entries(val).map(([id, m]) => ({ id, ...m }));
      list.sort((a, b) => (a.ts || 0) - (b.ts || 0));
      state.messages = list;
      renderMessages();
      renderPinned();
    },
    (err) => {
      console.error("메시지 구독 오류:", err);
      showToast("메시지를 불러오지 못했습니다: " + err.message);
    }
  );
}

// ────────────────────────────────────────────────
// 날짜/시간 포맷 (Asia/Seoul)
// ────────────────────────────────────────────────
const timeFmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const dateKeyFmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dateLabelFmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "short",
});

function dateKey(ts) {
  return dateKeyFmt.format(new Date(ts));
}

function dateLabel(ts) {
  const d = new Date(ts);
  const key = dateKey(ts);
  const now = Date.now();
  if (key === dateKey(now)) return "오늘";
  if (key === dateKey(now - 86400000)) return "어제";
  return dateLabelFmt.format(d);
}

// ────────────────────────────────────────────────
// 텍스트 렌더링 (URL 링크화 + @멘션 강조, XSS 방지를 위해 textContent만 사용)
// ────────────────────────────────────────────────
const TEXT_TOKEN_RE = /(https?:\/\/[^\s<>"']+)|@([\p{L}\p{N}_]+)/gu;

function appendRichText(container, text) {
  let last = 0;
  for (const m of text.matchAll(TEXT_TOKEN_RE)) {
    const idx = m.index;
    if (idx > last) container.append(document.createTextNode(text.slice(last, idx)));
    if (m[1]) {
      // URL: 끝에 붙은 문장부호는 링크에서 제외
      let url = m[1];
      let trail = "";
      const tm = url.match(/[).,!?]+$/);
      if (tm) {
        trail = tm[0];
        url = url.slice(0, -trail.length);
      }
      const a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = url;
      container.appendChild(a);
      if (trail) container.append(document.createTextNode(trail));
    } else if (m[2]) {
      const span = document.createElement("span");
      span.className = "mention";
      span.textContent = "@" + m[2];
      container.appendChild(span);
    }
    last = idx + m[0].length;
  }
  if (last < text.length) container.append(document.createTextNode(text.slice(last)));
}

// ────────────────────────────────────────────────
// 메시지 렌더링
// ────────────────────────────────────────────────
function renderMessages() {
  const nearBottom =
    el.messages.scrollHeight - el.messages.scrollTop - el.messages.clientHeight < 140;
  const prevCount = el.messages.querySelectorAll(".msg-row").length;

  el.messages.innerHTML = "";

  if (state.messages.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const emoji = document.createElement("span");
    emoji.className = "emoji";
    emoji.textContent = "💬";
    const p1 = document.createElement("p");
    p1.textContent = "아직 메시지가 없습니다.";
    const p2 = document.createElement("p");
    p2.textContent = "첫 메시지를 남겨 협업을 시작해 보세요.";
    empty.append(emoji, p1, p2);
    el.messages.appendChild(empty);
    return;
  }

  let currentDay = "";
  for (const m of state.messages) {
    const ts = m.ts || Date.now();
    const day = dateKey(ts);
    if (day !== currentDay) {
      currentDay = day;
      const div = document.createElement("div");
      div.className = "date-divider";
      div.textContent = dateLabel(ts);
      el.messages.appendChild(div);
    }
    el.messages.appendChild(buildMessageElement(m));
  }

  if (nearBottom || state.messages.length > prevCount) {
    el.messages.scrollTop = el.messages.scrollHeight;
  }
}

function buildMessageElement(m) {
  const role = ROLES[m.role] || { name: m.author || "알 수 없음", color: "#64748b", short: "?", ai: null };
  const row = document.createElement("div");
  row.className = "msg-row" + (m.role === state.myRole ? " mine" : "");
  row.id = "msg-" + m.id;
  row.dataset.id = m.id;

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.style.background = role.color;
  avatar.textContent = role.short;
  avatar.setAttribute("aria-hidden", "true");

  const body = document.createElement("div");
  body.className = "msg-body";

  const meta = document.createElement("div");
  meta.className = "msg-meta";

  const author = document.createElement("span");
  author.className = "msg-author";
  author.textContent = m.author || role.name;
  meta.appendChild(author);

  if (role.ai) {
    const badge = document.createElement("span");
    badge.className = "msg-badge ai";
    badge.textContent = "AI";
    meta.appendChild(badge);
  }
  if (m.aiGenerated) {
    const badge = document.createElement("span");
    badge.className = "msg-badge";
    badge.textContent = "자동 답장";
    meta.appendChild(badge);
  }
  if (m.pinned) {
    const badge = document.createElement("span");
    badge.className = "msg-badge pin-mark";
    badge.textContent = "📌 고정";
    meta.appendChild(badge);
  }

  const time = document.createElement("span");
  time.className = "msg-time";
  time.title = new Date(m.ts || Date.now()).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
  time.textContent = timeFmt.format(new Date(m.ts || Date.now()));
  meta.appendChild(time);

  const text = document.createElement("div");
  text.className = "msg-text";
  appendRichText(text, m.text || "");

  body.append(meta, text);

  const actions = document.createElement("div");
  actions.className = "msg-actions";
  const pinBtn = document.createElement("button");
  pinBtn.type = "button";
  pinBtn.className = "pin-btn" + (m.pinned ? " pinned" : "");
  pinBtn.textContent = m.pinned ? "📌" : "📍";
  pinBtn.title = m.pinned ? "고정 해제" : "공지·결정사항으로 고정";
  pinBtn.setAttribute("aria-label", m.pinned ? "고정 해제" : "메시지 고정");
  pinBtn.addEventListener("click", () => togglePin(m.id, !m.pinned));
  actions.appendChild(pinBtn);

  row.append(avatar, body, actions);
  return row;
}

// ────────────────────────────────────────────────
// 고정(핀) 메시지
// ────────────────────────────────────────────────
async function togglePin(id, nextPinned) {
  try {
    await update(ref(db, `channels/${state.channel}/messages/${id}`), { pinned: nextPinned });
    showToast(nextPinned ? "📌 메시지를 상단에 고정했습니다." : "고정을 해제했습니다.");
  } catch (err) {
    showToast("고정 변경 실패: " + err.message);
  }
}

function renderPinned() {
  const pinned = state.messages.filter((m) => m.pinned);
  if (pinned.length === 0) {
    el.pinnedBar.classList.add("hidden");
    el.pinnedBar.innerHTML = "";
    return;
  }
  el.pinnedBar.classList.remove("hidden");
  el.pinnedBar.innerHTML = "";

  for (const m of pinned) {
    const item = document.createElement("div");
    item.className = "pinned-item";

    const jump = document.createElement("button");
    jump.type = "button";
    jump.className = "pinned-jump";
    jump.title = "해당 메시지로 이동";
    jump.addEventListener("click", () => jumpToMessage(m.id));

    const head = document.createElement("b");
    head.textContent = `📌 ${m.author || (ROLES[m.role]?.name ?? "알 수 없음")} · ${timeFmt.format(new Date(m.ts || Date.now()))}`;
    const body = document.createElement("span");
    body.className = "pinned-text";
    body.textContent = m.text || "";
    jump.append(head, body);

    const unpin = document.createElement("button");
    unpin.type = "button";
    unpin.className = "pinned-unpin";
    unpin.textContent = "해제";
    unpin.title = "고정 해제";
    unpin.addEventListener("click", () => togglePin(m.id, false));

    item.append(jump, unpin);
    el.pinnedBar.appendChild(item);
  }
}

function jumpToMessage(id) {
  const target = document.getElementById("msg-" + id);
  if (!target) {
    showToast("메시지를 찾을 수 없습니다. (최근 200개만 표시됩니다)");
    return;
  }
  target.scrollIntoView({ behavior: "smooth", block: "center" });
  target.classList.remove("flash");
  void target.offsetWidth;
  target.classList.add("flash");
}

// ────────────────────────────────────────────────
// 메시지 전송
// ────────────────────────────────────────────────
function autoResize() {
  el.input.style.height = "auto";
  el.input.style.height = Math.min(el.input.scrollHeight, 140) + "px";
}

el.input.addEventListener("input", autoResize);
el.input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    el.composer.requestSubmit();
  }
});

el.composer.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = el.input.value.trim();
  if (!text) return;

  const roleId = state.myRole;
  const role = ROLES[roleId];
  el.input.value = "";
  autoResize();

  const msgRef = push(ref(db, `channels/${state.channel}/messages`));
  const id = msgRef.key;
  const ts = Date.now();
  const payload = { role: roleId, author: role.name, text, ts };

  el.sendBtn.disabled = true;
  try {
    await set(msgRef, payload);
  } catch (err) {
    console.error("전송 실패:", err);
    el.input.value = text;
    autoResize();
    showToast("메시지 전송 실패: " + err.message);
    return;
  } finally {
    el.sendBtn.disabled = false;
  }

  // 사람이 보낸 메시지에 AI 멘션이 있으면 자동 답장
  if (!role.ai) {
    const targets = detectMentions(text);
    if (targets.length > 0) {
      runAIReplies(targets, { id, ...payload }, state.channel);
    }
  }
});

// ────────────────────────────────────────────────
// AI 멘션 감지 & 자동 답장
// ────────────────────────────────────────────────
function detectMentions(text) {
  const found = [];
  for (const m of text.matchAll(/@([\p{L}\p{N}_]+)/gu)) {
    const roleId = MENTION_ALIASES[m[1].toLowerCase()];
    if (roleId && !found.includes(roleId)) found.push(roleId);
  }
  return found;
}

function getAISettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_AI) || "{}");
    return {
      openai: { apiKey: raw?.openai?.apiKey || "", model: raw?.openai?.model || AI_DEFAULTS.openai.model },
      anthropic: { apiKey: raw?.anthropic?.apiKey || "", model: raw?.anthropic?.model || AI_DEFAULTS.anthropic.model },
      gemini: {
        apiKey: raw?.gemini?.apiKey || "",
        model:
          !raw?.gemini?.model || raw.gemini.model === "gemini-2.5-flash"
            ? AI_DEFAULTS.gemini.model
            : raw.gemini.model,
      },
    };
  } catch {
    return {
      openai: { apiKey: "", model: AI_DEFAULTS.openai.model },
      anthropic: { apiKey: "", model: AI_DEFAULTS.anthropic.model },
      gemini: { apiKey: "", model: AI_DEFAULTS.gemini.model },
    };
  }
}

function renderTyping() {
  if (state.activeAi.size === 0) {
    el.typing.classList.add("hidden");
    el.typing.textContent = "";
    return;
  }
  const names = [...state.activeAi].map((id) => ROLES[id]?.name || id);
  el.typing.textContent = `✍️ ${names.join(", ")}가 답변을 작성 중…`;
  el.typing.classList.remove("hidden");
}

async function runAIReplies(targetRoleIds, triggerMsg, channelId) {
  // 답장 생성용 대화 맥락 (최근 12개 + 방금 보낸 메시지)
  const history = state.messages.filter((m) => m.id !== triggerMsg.id);
  const context = [...history.slice(-12), triggerMsg];
  const settings = getAISettings();

  for (const roleId of targetRoleIds) {
    const role = ROLES[roleId];
    const provider = role.ai;
    const cfg = settings[provider];

    if (!cfg.apiKey) {
      showToast(`${role.name} API 키가 설정되어 있지 않습니다. 상단 "⚙️ AI 키 설정"에서 등록해 주세요.`);
      continue;
    }

    state.activeAi.add(roleId);
    renderTyping();
    try {
      const reply = await callAI(provider, cfg, context, role);
      if (!reply) throw new Error("빈 응답을 받았습니다.");
      await push(ref(db, `channels/${channelId}/messages`), {
        role: roleId,
        author: role.name,
        text: reply,
        ts: Date.now(),
        aiGenerated: true,
      });
    } catch (err) {
      console.error(`${role.name} 응답 오류:`, err);
      const errMsg = `${role.name} 응답 실패: ${err.message}`;
      showToast(errMsg, 10000);
      if (el.typing) {
        el.typing.textContent = `⚠️ ${errMsg}`;
        el.typing.classList.remove("hidden");
        setTimeout(() => {
          if (state.activeAi.size === 0 && el.typing.textContent === `⚠️ ${errMsg}`) {
            el.typing.classList.add("hidden");
            el.typing.textContent = "";
          }
        }, 12000);
      }
    } finally {
      state.activeAi.delete(roleId);
      if (state.activeAi.size > 0 || !el.typing.textContent.startsWith("⚠️")) {
        renderTyping();
      }
    }
  }
}

function buildChatTurns(context) {
  const turns = [];
  for (const m of context) {
    const role = ROLES[m.role];
    const isAi = !!(role && role.ai);
    const speaker = isAi ? role.name : m.author || role?.name || "팀원";
    const content = isAi ? m.text : `${speaker}: ${m.text}`;
    const turnRole = isAi ? "assistant" : "user";
    if (turns.length && turns[turns.length - 1].role === turnRole) {
      turns[turns.length - 1].content += "\n" + content;
    } else {
      turns.push({ role: turnRole, content });
    }
  }
  return turns;
}

async function fetchWithTimeout(url, options, timeoutMs = 90000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function readApiError(res) {
  try {
    const data = await res.json();
    const msg =
      data?.error?.message ||
      data?.error?.status ||
      data?.message ||
      JSON.stringify(data).slice(0, 240);
    return `${res.status} ${msg}`;
  } catch {
    return `${res.status} ${res.statusText}`;
  }
}

async function callAI(provider, cfg, context, role) {
  const system = AI_SYSTEM[provider];
  const turns = buildChatTurns(context);

  if (provider === "openai") {
    const messages = [{ role: "system", content: system }];
    for (const t of turns) {
      messages.push({ role: t.role, content: t.content });
    }
    const res = await fetchWithTimeout("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model || AI_DEFAULTS.openai.model,
        messages,
      }),
    });
    if (!res.ok) throw new Error(await readApiError(res));
    const data = await res.json();
    return (data?.choices?.[0]?.message?.content || "").trim();
  }

  if (provider === "anthropic") {
    // Anthropic은 user/assistant 교대를 요구하므로 연속 동일 역할을 합치고 user로 시작하도록 정리
    let msgs = turns.map((t) => ({ role: t.role === "assistant" ? "assistant" : "user", content: t.content }));
    if (msgs.length === 0 || msgs[0].role !== "user") {
      msgs.unshift({ role: "user", content: "(대화 시작)" });
    }
    const merged = [];
    for (const m of msgs) {
      if (merged.length && merged[merged.length - 1].role === m.role) {
        merged[merged.length - 1].content += "\n" + m.content;
      } else {
        merged.push({ ...m });
      }
    }
    const res = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": cfg.apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({
        model: cfg.model || AI_DEFAULTS.anthropic.model,
        max_tokens: 1024,
        system,
        messages: merged,
      }),
    });
    if (!res.ok) throw new Error(await readApiError(res));
    const data = await res.json();
    return (data?.content || []).map((c) => c.text || "").join("").trim();
  }

  if (provider === "gemini") {
    const primaryModel = cfg.model || AI_DEFAULTS.gemini.model;
    const candidates = [...new Set([primaryModel, "gemini-2.5-flash", "gemini-2.0-flash"])];
    const merged = [];
    for (const t of turns) {
      const roleName = t.role === "assistant" ? "model" : "user";
      if (merged.length && merged[merged.length - 1].role === roleName) {
        merged[merged.length - 1].parts[0].text += "\n" + t.content;
      } else {
        merged.push({ role: roleName, parts: [{ text: t.content }] });
      }
    }
    if (merged.length === 0 || merged[0].role !== "user") {
      merged.unshift({ role: "user", parts: [{ text: "(대화 시작)" }] });
    }
    let lastErr = null;
    for (const model of candidates) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const res = await fetchWithTimeout(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: system }] },
          contents: merged,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        return (data?.candidates?.[0]?.content?.parts || [])
          .map((p) => p.text || "")
          .join("")
          .trim();
      }
      const errText = await readApiError(res);
      lastErr = new Error(errText);
      // 404(모델 없음)일 때만 다음 후보 모델로 재시도
      if (res.status !== 404) throw lastErr;
    }
    throw lastErr || new Error("Gemini 응답을 가져오지 못했습니다.");
  }

  throw new Error(`지원하지 않는 AI 제공자: ${provider}`);
}

// ────────────────────────────────────────────────
// AI 키 설정 모달
// ────────────────────────────────────────────────
const PROVIDER_INPUTS = {
  openai: { key: "#key-openai", model: "#model-openai" },
  anthropic: { key: "#key-anthropic", model: "#model-anthropic" },
  gemini: { key: "#key-gemini", model: "#model-gemini" },
};

function updateKeyStatuses(settings) {
  for (const provider of Object.keys(PROVIDER_INPUTS)) {
    const badge = document.querySelector(`.key-status[data-status="${provider}"]`);
    if (!badge) continue;
    const saved = !!(settings[provider]?.apiKey);
    badge.textContent = saved ? "저장됨" : "미설정";
    badge.classList.toggle("saved", saved);
  }
}

function openSettings() {
  const s = getAISettings();
  for (const [provider, sel] of Object.entries(PROVIDER_INPUTS)) {
    const keyInput = $(sel.key);
    const modelInput = $(sel.model);
    keyInput.value = s[provider].apiKey;
    modelInput.value = s[provider].model || AI_DEFAULTS[provider].model;
  }
  updateKeyStatuses(s);
  el.modal.classList.remove("hidden");
  $(PROVIDER_INPUTS.openai.key).focus();
}

function closeSettings() {
  el.modal.classList.add("hidden");
}

function saveSettings() {
  const next = {};
  for (const [provider, sel] of Object.entries(PROVIDER_INPUTS)) {
    const apiKey = $(sel.key).value.trim();
    const model = $(sel.model).value.trim() || AI_DEFAULTS[provider].model;
    next[provider] = { apiKey, model };
  }
  localStorage.setItem(LS_AI, JSON.stringify(next));
  updateKeyStatuses(next);
  closeSettings();
  const count = Object.values(next).filter((v) => v.apiKey).length;
  showToast(count > 0 ? `🔑 AI 키 ${count}개를 이 브라우저에 저장했습니다.` : "저장했습니다. (등록된 키 없음)");
}

function clearSettings() {
  localStorage.removeItem(LS_AI);
  for (const [provider, sel] of Object.entries(PROVIDER_INPUTS)) {
    $(sel.key).value = "";
    $(sel.model).value = AI_DEFAULTS[provider].model;
  }
  updateKeyStatuses(getAISettings());
  showToast("이 브라우저에 저장된 AI 키를 모두 삭제했습니다.");
}

el.openSettingsBtn.addEventListener("click", openSettings);
el.closeSettingsBtn.addEventListener("click", closeSettings);
el.cancelSettingsBtn.addEventListener("click", closeSettings);
el.saveSettingsBtn.addEventListener("click", saveSettings);
el.clearSettingsBtn.addEventListener("click", clearSettings);
el.modal.addEventListener("click", (e) => {
  if (e.target === el.modal) closeSettings();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !el.modal.classList.contains("hidden")) closeSettings();
});

// ────────────────────────────────────────────────
// 토스트
// ────────────────────────────────────────────────
let toastTimer = null;
function showToast(message, ms = 3600) {
  el.toast.textContent = message;
  el.toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.add("hidden"), ms);
}

// ────────────────────────────────────────────────
// 초기화
// ────────────────────────────────────────────────
function init() {
  if (location.hash && CHANNELS.some((c) => "#" + c.id === location.hash)) {
    state.channel = location.hash.slice(1);
  }
  renderChannelTabs();
  renderRolePicker();
  el.input.placeholder = `${ROLES[state.myRole].name}(으)로 메시지 입력… (Enter 전송 · Shift+Enter 줄바꿈)`;
  subscribeChannel();
}

window.addEventListener("hashchange", () => {
  const id = location.hash.slice(1);
  if (CHANNELS.some((c) => c.id === id) && id !== state.channel) switchChannel(id);
});

init();
