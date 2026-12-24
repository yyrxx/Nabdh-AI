"use strict";
const API_URL = "https://nabdh-ai-backend.hdtvanlll.workers.dev/api/chat";
const STORE = "nabdh_conversations_v2", ACTIVE = "nabdh_active_conversation_v2";
const $ = id => document.getElementById(id);
const input = $("messageInput"), list = $("messages"), chat = $("chat"), sidebar = $("sidebar");
const DEFAULT_STATUS = $("status").textContent;
let conversations = load();
let current = conversations.find(c => c.id === read(ACTIVE)) || blank();
let controller = null;

function read(key) { try { return localStorage.getItem(key); } catch { return null; } }
function load() {
  try {
    const data = JSON.parse(read(STORE) || "[]");
    return Array.isArray(data) ? data.filter(c => c && Array.isArray(c.messages) && c.messages.length) : [];
  } catch { return []; }
}
function blank() {
  return { id: Date.now().toString(36) + Math.random().toString(36).slice(2), title: "محادثة جديدة", messages: [] };
}
function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify(conversations.slice(0, 30)));
    localStorage.setItem(ACTIVE, current.id);
  } catch { $("status").textContent = "تعذّر الحفظ، احذف محادثات قديمة."; }
}
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function copyButton(text) {
  const b = el("button", "copy", "نسخ");
  b.type = "button";
  b.onclick = async () => {
    try { await navigator.clipboard.writeText(text); b.textContent = "انتسخ"; }
    catch { b.textContent = "ما انتسخ"; }
    setTimeout(() => (b.textContent = "نسخ"), 1500);
  };
  return b;
}
// textContent فقط، حتى ما يصير حقن HTML
function fill(node, text, role) {
  node.textContent = "";
  if (role === "user") { node.textContent = text; return; }
  text.split("```").forEach((part, i) => {
    if (i % 2) {
      const code = part.replace(/^[\w+#-]*\n/, "");
      node.append(el("pre", "", code), copyButton(code));
    } else if (part.trim()) node.append(el("span", "", part.trim()));
  });
  node.append(copyButton(text));
}
function add(role, text) {
  const node = el("div", "message " + role);
  fill(node, text, role);
  list.append(node);
  return node;
}
const toBottom = () => (chat.scrollTop = chat.scrollHeight);
function render() {
  list.textContent = "";
  current.messages.forEach(m => add(m.role, m.content));
  $("welcome").hidden = current.messages.length > 0;
  renderHistory();
  toBottom();
}
function renderHistory() {
  const box = $("historyList"), q = $("search").value.trim().toLowerCase();
  box.textContent = "";
  conversations.filter(c => String(c.title).toLowerCase().includes(q)).forEach(c => {
    const row = el("div", "item" + (c.id === current.id ? " active" : ""));
    const open = el("button", "open", c.title), del = el("button", "del", "حذف");
    open.onclick = () => { if (controller) return; current = c; save(); render(); menu(false); };
    del.onclick = () => {
      if (controller || !confirm("تحذف هاي المحادثة؟")) return;
      conversations = conversations.filter(x => x !== c);
      if (current === c) current = blank();
      save(); render();
    };
    row.append(open, del);
    box.append(row);
  });
  if (!box.children.length) box.textContent = q ? "ماكو نتائج" : "محادثاتك تظهر هنا";
}
function menu(open) {
  sidebar.classList.toggle("open", open);
  $("backdrop").hidden = !open;
  $("menuBtn").setAttribute("aria-expanded", open);
}
function resize() {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight + 2, 160) + "px";
}
function setBusy(on) {
  document.body.classList.toggle("busy", on);
  $("sendBtn").textContent = on ? "إيقاف" : "إرسال";
}
async function send() {
  const content = input.value.trim();
  if (!content || controller) return;
  const conversation = current;
  const message = { role: "user", content };
  conversation.messages.push(message);
  $("welcome").hidden = true;
  $("status").textContent = DEFAULT_STATUS;
  list.querySelectorAll(".error").forEach(n => n.remove());
  const userNode = add("user", content);
  const reply = el("div", "message assistant", "لحظة…");
  list.append(reply);
  input.value = ""; resize(); toBottom();

  controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 120000);
  setBusy(true);
  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: conversation.messages.slice(-20).map(({ role, content }) => ({ role, content })) }),
      signal: controller.signal
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.reply !== "string") {
      throw new Error(typeof data.error === "string" ? data.error : "الخادم ما رجّع جواب.");
    }
    conversation.messages.push({ role: "assistant", content: data.reply });
    if (conversation.messages.length === 2) conversation.title = content.slice(0, 38);
    conversations = [conversation, ...conversations.filter(c => c !== conversation)];
    fill(reply, data.reply, "assistant");
    save(); renderHistory();
    reply.scrollIntoView({ block: "start" });
  } catch (error) {
    conversation.messages.pop();
    userNode.remove();
    input.value = content; resize();
    reply.className = "message error";
    reply.textContent = timedOut ? "طوّل الطلب. اضغط إرسال وجرّب مرة ثانية."
      : error.name === "AbortError" ? "وقّفت الطلب."
      : error instanceof TypeError ? "ماكو اتصال بالخادم. تأكد من الإنترنت."
      : error.message;
    toBottom();
  } finally {
    clearTimeout(timer);
    controller = null;
    setBusy(false);
  }
}

$("chatForm").onsubmit = e => { e.preventDefault(); controller ? controller.abort() : send(); };
input.oninput = resize;
input.onkeydown = e => {
  // بالموبايل Enter ينزل سطر
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(pointer: fine)").matches) {
    e.preventDefault(); send();
  }
};
$("newChatBtn").onclick = () => { if (controller) return; current = blank(); input.value = ""; resize(); render(); menu(false); input.focus(); };
$("menuBtn").onclick = () => menu(true);
$("backdrop").onclick = () => menu(false);
$("search").oninput = renderHistory;
document.addEventListener("keydown", e => { if (e.key === "Escape") menu(false); });
document.querySelectorAll(".suggestion").forEach(b => (b.onclick = () => { input.value = b.textContent; send(); }));
render();
