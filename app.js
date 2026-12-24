const $ = (id) => document.getElementById(id);
const messagesEl = $("messages");
const input = $("messageInput");
const welcome = $("welcome");
const sendBtn = $("sendBtn");
const modal = $("settingsModal");
let busy = false;
let conversations = [];
let activeConversation = [];

function loadSettings() {
  return {
    url: localStorage.getItem("nabdh_api_url") || "",
    model: localStorage.getItem("nabdh_model") || "",
    key: localStorage.getItem("nabdh_key") || ""
  };
}
function openSettings() {
  const s = loadSettings();
  $("apiUrl").value = s.url;
  $("modelName").value = s.model;
  $("apiKey").value = s.key;
  $("saveStatus").textContent = "";
  modal.hidden = false;
}
function closeSettings() { modal.hidden = true; }
function escapeHtml(str) {
  return str.replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function addMessage(role, text) {
  welcome.style.display = "none";
  const row = document.createElement("div");
  row.className = `message ${role}`;
  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = role === "user" ? "أنت" : "✦";
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = text;
  row.append(avatar, bubble);
  messagesEl.appendChild(row);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return bubble;
}
function renderHistory() {
  const list = $("historyList");
  list.innerHTML = "";
  if (!conversations.length) {
    list.innerHTML = '<div class="empty-history">محادثاتك الجديدة راح تظهر هنا</div>';
    return;
  }
  conversations.forEach((c, i) => {
    const item = document.createElement("div");
    item.className = "history-item";
    item.textContent = c.title;
    item.title = c.title;
    item.onclick = () => {
      activeConversation = c.messages.slice();
      messagesEl.innerHTML = "";
      welcome.style.display = "none";
      activeConversation.forEach(m => addMessage(m.role, m.content));
      if (window.innerWidth <= 760) $("sidebar").classList.remove("open");
    };
    list.appendChild(item);
  });
}
function newChat() {
  if (activeConversation.length) {
    conversations.unshift({title: activeConversation[0].content.slice(0, 34), messages: activeConversation.slice()});
    conversations = conversations.slice(0, 12);
    renderHistory();
  }
  activeConversation = [];
  messagesEl.innerHTML = "";
  welcome.style.display = "block";
  input.focus();
}
async function sendMessage(text) {
  const trimmed = text.trim();
  if (!trimmed || busy) return;
  const settings = loadSettings();
  if (!settings.url || !settings.model || !settings.key) {
    openSettings();
    $("saveStatus").textContent = "أدخل رابط API واسم النموذج والمفتاح أولاً.";
    return;
  }
  busy = true;
  sendBtn.disabled = true;
  input.value = "";
  input.style.height = "auto";
  activeConversation.push({role: "user", content: trimmed});
  addMessage("user", trimmed);
  const replyBubble = addMessage("assistant", "جاري التفكير...");
  try {
    const response = await fetch(settings.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${settings.key}`
      },
      body: JSON.stringify({
        model: settings.model,
        messages: activeConversation,
        temperature: 0.7,
        stream: false
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = data.error?.message || data.message || `HTTP ${response.status}`;
      throw new Error(detail);
    }
    const answer = data.choices?.[0]?.message?.content;
    if (!answer) throw new Error("استجابة المزوّد ما تحتوي نص جواب. تأكد من توافق API.");
    replyBubble.textContent = typeof answer === "string" ? answer : JSON.stringify(answer);
    activeConversation.push({role: "assistant", content: replyBubble.textContent});
  } catch (err) {
    replyBubble.textContent = `تعذّر الاتصال: ${err.message}\n\nتأكد من رابط API واسم النموذج والمفتاح، وأن المزوّد يسمح بطلبات المتصفح (CORS).`;
    replyBubble.style.borderColor = "#ff8e9b55";
  } finally {
    busy = false;
    sendBtn.disabled = false;
    input.focus();
  }
}
$("chatForm").addEventListener("submit", e => { e.preventDefault(); sendMessage(input.value); });
input.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("chatForm").requestSubmit(); }
});
input.addEventListener("input", () => { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 160) + "px"; });
$("newChatBtn").onclick = newChat;
$("settingsBtn").onclick = openSettings;
$("topSettingsBtn").onclick = openSettings;
$("closeSettings").onclick = closeSettings;
$("saveSettings").onclick = () => {
  localStorage.setItem("nabdh_api_url", $("apiUrl").value.trim());
  localStorage.setItem("nabdh_model", $("modelName").value.trim());
  localStorage.setItem("nabdh_key", $("apiKey").value.trim());
  $("modelLabel").textContent = $("modelName").value.trim() || "مساعد الذكاء الاصطناعي";
  $("saveStatus").textContent = "تم حفظ الإعدادات بهذا المتصفح.";
  setTimeout(closeSettings, 700);
};
$("clearSettings").onclick = () => {
  ["nabdh_api_url", "nabdh_model", "nabdh_key"].forEach(k => localStorage.removeItem(k));
  $("apiUrl").value = $("modelName").value = $("apiKey").value = "";
  $("modelLabel").textContent = "مساعد الذكاء الاصطناعي";
  $("saveStatus").textContent = "تم مسح الإعدادات.";
};
$("menuBtn").onclick = () => $("sidebar").classList.toggle("open");
document.querySelectorAll(".suggestion").forEach(btn => btn.addEventListener("click", () => {
  input.value = btn.dataset.prompt;
  sendMessage(input.value);
}));
modal.addEventListener("click", e => { if (e.target === modal) closeSettings(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeSettings(); });
const initial = loadSettings();
if (initial.model) $("modelLabel").textContent = initial.model;
