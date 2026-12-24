
"use strict";

/* =========================================================
   NABDH AI — Frontend Application
   Backend: Cloudflare Workers
   Model: NVIDIA Nemotron 3 Ultra 550B
   ========================================================= */

const API_URL =
  "https://nabdh-ai-backend.hdtvanlll.workers.dev/api/chat";

const STORAGE_KEYS = {
  conversations: "nabdh_conversations_v2",
  activeId: "nabdh_active_conversation_v2",
  apiUrl: "nabdh_backend_url",
  model: "nabdh_model_name"
};

const $ = (id) => document.getElementById(id);

const elements = {
  messages: $("messages"),
  input: $("messageInput"),
  welcome: $("welcome"),
  sendBtn: $("sendBtn"),
  chatForm: $("chatForm"),
  settingsModal: $("settingsModal"),
  historyList: $("historyList"),
  sidebar: $("sidebar"),
  modelLabel: $("modelLabel"),
  apiUrl: $("apiUrl"),
  modelName: $("modelName"),
  apiKey: $("apiKey"),
  saveStatus: $("saveStatus")
};

let conversations = loadConversations();
let activeConversationId =
  localStorage.getItem(STORAGE_KEYS.activeId) || null;

let activeConversation = null;
let busy = false;

const DEFAULT_MODEL = "NVIDIA Nemotron 3 Ultra 550B";
const MAX_HISTORY = 30;
const MAX_MESSAGES = 100;

/* =========================================================
   STORAGE
   ========================================================= */

function loadConversations() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORAGE_KEYS.conversations) || "[]"
    );

    if (!Array.isArray(saved)) return [];

    return saved
      .filter(c =>
        c &&
        typeof c.id === "string" &&
        Array.isArray(c.messages)
      )
      .slice(0, MAX_HISTORY);
  } catch (error) {
    console.error("Failed to load conversations:", error);
    return [];
  }
}

function saveConversations() {
  try {
    localStorage.setItem(
      STORAGE_KEYS.conversations,
      JSON.stringify(conversations.slice(0, MAX_HISTORY))
    );

    if (activeConversationId) {
      localStorage.setItem(
        STORAGE_KEYS.activeId,
        activeConversationId
      );
    } else {
      localStorage.removeItem(STORAGE_KEYS.activeId);
    }
  } catch (error) {
    console.error("Failed to save conversations:", error);
    showStatus("تعذّر حفظ المحادثات. قد تكون مساحة التخزين ممتلئة.");
  }
}

function getBackendUrl() {
  const saved = localStorage.getItem(STORAGE_KEYS.apiUrl);

  return (saved || API_URL).trim().replace(/\/+$/, "");
}

function getModelName() {
  return (
    localStorage.getItem(STORAGE_KEYS.model) ||
    DEFAULT_MODEL
  );
}

function createConversation() {
  return {
    id: createId(),
    title: "محادثة جديدة",
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function createId() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }

  return (
    Date.now().toString(36) +
    Math.random().toString(36).slice(2)
  );
}

function findConversation(id) {
  return conversations.find(c => c.id === id) || null;
}

function saveActiveConversation() {
  if (!activeConversation) return;

  activeConversation.updatedAt = Date.now();

  const index = conversations.findIndex(
    c => c.id === activeConversation.id
  );

  if (index === -1) {
    conversations.unshift(activeConversation);
  } else {
    conversations[index] = activeConversation;
  }

  conversations.sort((a, b) => b.updatedAt - a.updatedAt);

  conversations = conversations.slice(0, MAX_HISTORY);

  saveConversations();
  renderHistory();
}

/* =========================================================
   UI HELPERS
   ========================================================= */

function showStatus(message) {
  if (elements.saveStatus) {
    elements.saveStatus.textContent = message;
  }
}

function setBusy(state) {
  busy = state;

  if (elements.sendBtn) {
    elements.sendBtn.disabled = state;
  }

  if (elements.input) {
    elements.input.disabled = state;
  }

  document.body.classList.toggle("is-loading", state);
}

function scrollToBottom() {
  if (!elements.messages) return;

  elements.messages.scrollTop =
    elements.messages.scrollHeight;
}

function showWelcome(show) {
  if (!elements.welcome) return;

  elements.welcome.style.display = show ? "block" : "none";
}

function clearMessages() {
  if (!elements.messages) return;

  elements.messages.innerHTML = "";
}

function setModelLabel() {
  if (!elements.modelLabel) return;

  elements.modelLabel.textContent = getModelName();
}

function formatError(error) {
  const message = error?.message || "حدث خطأ غير معروف.";

  if (
    message.includes("Failed to fetch") ||
    message.includes("NetworkError")
  ) {
    return "تعذّر الوصول إلى الخادم. تحقق من اتصال الإنترنت وحاول مجدداً.";
  }

  if (message.includes("AbortError")) {
    return "استغرق الطلب وقتاً أطول من المتوقع. حاول مرة ثانية.";
  }

  return message;
}

/* =========================================================
   MESSAGE RENDERING
   ========================================================= */

function addMessage(role, content, options = {}) {
  if (!elements.messages) return null;

  showWelcome(false);

  const row = document.createElement("div");
  row.className = `message ${role}`;

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = role === "user" ? "أنت" : "✦";

  const bubble = document.createElement("div");
  bubble.className = "bubble";

  // textContent prevents HTML/script injection.
  bubble.textContent = content;

  if (options.error) {
    bubble.classList.add("message-error");
  }

  row.append(avatar, bubble);
  elements.messages.appendChild(row);

  scrollToBottom();

  return bubble;
}

function renderConversation(conversation) {
  clearMessages();

  activeConversation = conversation;
  activeConversationId = conversation.id;

  showWelcome(conversation.messages.length === 0);

  conversation.messages.forEach(message => {
    addMessage(message.role, message.content, {
      error: message.error === true
    });
  });

  saveConversations();
  renderHistory();

  if (window.innerWidth <= 760 && elements.sidebar) {
    elements.sidebar.classList.remove("open");
  }
}

/* =========================================================
   CONVERSATION HISTORY
   ========================================================= */

function renderHistory() {
  const list = elements.historyList;

  if (!list) return;

  list.innerHTML = "";

  if (!conversations.length) {
    const empty = document.createElement("div");
    empty.className = "empty-history";
    empty.textContent = "محادثاتك الجديدة راح تظهر هنا";
    list.appendChild(empty);
    return;
  }

  conversations.forEach(conversation => {
    const item = document.createElement("button");

    item.type = "button";
    item.className = "history-item";

    if (conversation.id === activeConversationId) {
      item.classList.add("active");
    }

    item.textContent =
      conversation.title || "محادثة جديدة";

    item.title = item.textContent;

    item.addEventListener("click", () => {
      if (busy) return;

      saveActiveConversation();
      renderConversation(conversation);
    });

    list.appendChild(item);
  });
}

function updateConversationTitle(conversation) {
  if (!conversation || conversation.messages.length === 0) {
    return;
  }

  const firstUserMessage = conversation.messages.find(
    message => message.role === "user"
  );

  if (!firstUserMessage) return;

  const title = firstUserMessage.content
    .replace(/\s+/g, " ")
    .trim();

  conversation.title =
    title.length > 38
      ? title.slice(0, 38) + "..."
      : title;
}

/* =========================================================
   NEW CHAT
   ========================================================= */

function newChat() {
  if (busy) return;

  saveActiveConversation();

  activeConversation = createConversation();
  activeConversationId = activeConversation.id;

  conversations.unshift(activeConversation);
  conversations = conversations.slice(0, MAX_HISTORY);

  saveConversations();

  clearMessages();
  showWelcome(true);
  renderHistory();

  if (elements.input) {
    elements.input.value = "";
    elements.input.style.height = "auto";
    elements.input.focus();
  }
}

/* =========================================================
   SETTINGS
   ========================================================= */

function openSettings() {
  const modal = elements.settingsModal;

  if (!modal) return;

  if (elements.apiUrl) {
    elements.apiUrl.value = getBackendUrl();
  }

  if (elements.modelName) {
    elements.modelName.value = getModelName();
  }

  // The NVIDIA API key must never be stored in the browser.
  if (elements.apiKey) {
    elements.apiKey.value = "";
    elements.apiKey.disabled = true;
    elements.apiKey.placeholder =
      "مفتاح NVIDIA محفوظ بأمان داخل Cloudflare";
  }

  showStatus("");
  modal.hidden = false;
}

function closeSettings() {
  if (elements.settingsModal) {
    elements.settingsModal.hidden = true;
  }
}

function saveSettings() {
  const backendUrl = elements.apiUrl?.value.trim();
  const modelName = elements.modelName?.value.trim();

  if (backendUrl) {
    try {
      const parsed = new URL(backendUrl);

      if (parsed.protocol !== "https:") {
        showStatus("يجب استخدام رابط HTTPS آمن.");
        return;
      }

      localStorage.setItem(
        STORAGE_KEYS.apiUrl,
        backendUrl.replace(/\/+$/, "")
      );
    } catch {
      showStatus("رابط الخادم غير صحيح.");
      return;
    }
  }

  if (modelName) {
    localStorage.setItem(STORAGE_KEYS.model, modelName);
  }

  // Never save an API key in localStorage.
  if (elements.apiKey) {
    elements.apiKey.value = "";
  }

  setModelLabel();
  showStatus("تم حفظ الإعدادات بنجاح.");

  setTimeout(closeSettings, 800);
}

function clearSettings() {
  localStorage.removeItem(STORAGE_KEYS.apiUrl);
  localStorage.removeItem(STORAGE_KEYS.model);

  if (elements.apiUrl) {
    elements.apiUrl.value = API_URL;
  }

  if (elements.modelName) {
    elements.modelName.value = DEFAULT_MODEL;
  }

  if (elements.apiKey) {
    elements.apiKey.value = "";
  }

  setModelLabel();
  showStatus("تمت إعادة الإعدادات الافتراضية.");
}

/* =========================================================
   BACKEND COMMUNICATION
   ========================================================= */

async function requestAI(messages) {
  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, 120000);

  try {
    const response = await fetch(getBackendUrl(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({
        messages: messages.map(message => ({
          role: message.role,
          content: message.content
        }))
      }),
      signal: controller.signal
    });

    const rawResponse = await response.text();

    let data = {};

    try {
      data = rawResponse ? JSON.parse(rawResponse) : {};
    } catch {
      throw new Error("الخادم أرسل استجابة غير مفهومة.");
    }

    if (!response.ok) {
      const errorMessage =
        data?.error?.message ||
        data?.error ||
        data?.message ||
        `خطأ من الخادم: HTTP ${response.status}`;

      throw new Error(
        typeof errorMessage === "string"
          ? errorMessage
          : JSON.stringify(errorMessage)
      );
    }

    const answer =
      data.reply ??
      data.answer ??
      data.content ??
      data.choices?.[0]?.message?.content;

    if (typeof answer !== "string" || !answer.trim()) {
      throw new Error("الخادم لم يرجع نص جواب صالح.");
    }

    return answer.trim();

  } finally {
    clearTimeout(timeout);
  }
}

/* =========================================================
   SEND MESSAGE
   ========================================================= */

async function sendMessage(text) {
  const content = String(text || "").trim();

  if (!content || busy) return;

  if (!activeConversation) {
    activeConversation = createConversation();
    activeConversationId = activeConversation.id;
  }

  if (activeConversation.messages.length >= MAX_MESSAGES) {
    showStatus("وصلت المحادثة للحد الأقصى من الرسائل. افتح محادثة جديدة.");
    return;
  }

  if (elements.input) {
    elements.input.value = "";
    elements.input.style.height = "auto";
  }

  const userMessage = {
    role: "user",
    content,
    timestamp: Date.now()
  };

  activeConversation.messages.push(userMessage);

  addMessage("user", content);

  updateConversationTitle(activeConversation);
  saveActiveConversation();

  setBusy(true);

  const replyBubble = addMessage(
    "assistant",
    "جاري التفكير..."
  );

  try {
    const answer = await requestAI(
      activeConversation.messages
    );

    if (replyBubble) {
      replyBubble.textContent = answer;
    }

    activeConversation.messages.push({
      role: "assistant",
      content: answer,
      timestamp: Date.now()
    });

    saveActiveConversation();

  } catch (error) {
    console.error("Nabdh AI request failed:", error);

    const errorMessage = formatError(error);

    if (replyBubble) {
      replyBubble.textContent =
        `تعذّر الحصول على الرد.\n\n${errorMessage}`;
      replyBubble.classList.add("message-error");
    }

    // Failed responses are not added to the conversation history.
    activeConversation.messages =
      activeConversation.messages.filter(
        message => message !== userMessage
      );

    saveActiveConversation();

  } finally {
    setBusy(false);

    if (elements.input) {
      elements.input.focus();
    }
  }
}

/* =========================================================
   INPUT EVENTS
   ========================================================= */

if (elements.chatForm) {
  elements.chatForm.addEventListener("submit", event => {
    event.preventDefault();

    if (!elements.input) return;

    sendMessage(elements.input.value);
  });
}

if (elements.input) {
  elements.input.addEventListener("keydown", event => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.isComposing
    ) {
      event.preventDefault();

      if (elements.chatForm?.requestSubmit) {
        elements.chatForm.requestSubmit();
      } else {
        sendMessage(elements.input.value);
      }
    }
  });

  elements.input.addEventListener("input", () => {
    elements.input.style.height = "auto";

    elements.input.style.height =
      Math.min(elements.input.scrollHeight, 160) + "px";
  });
}

/* =========================================================
   BUTTON EVENTS
   ========================================================= */

$("newChatBtn")?.addEventListener("click", newChat);

$("settingsBtn")?.addEventListener(
  "click",
  openSettings
);

$("topSettingsBtn")?.addEventListener(
  "click",
  openSettings
);

$("closeSettings")?.addEventListener(
  "click",
  closeSettings
);

$("saveSettings")?.addEventListener(
  "click",
  saveSettings
);

$("clearSettings")?.addEventListener(
  "click",
  clearSettings
);

$("menuBtn")?.addEventListener("click", () => {
  elements.sidebar?.classList.toggle("open");
});

/* =========================================================
   SUGGESTED PROMPTS
   ========================================================= */

document.querySelectorAll(".suggestion").forEach(button => {
  button.addEventListener("click", () => {
    if (busy) return;

    const prompt = button.dataset.prompt;

    if (!prompt || !elements.input) return;

    elements.input.value = prompt;
    sendMessage(prompt);
  });
});

/* =========================================================
   MODAL EVENTS
   ========================================================= */

if (elements.settingsModal) {
  elements.settingsModal.addEventListener("click", event => {
    if (event.target === elements.settingsModal) {
      closeSettings();
    }
  });
}

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeSettings();
  }
});

/* =========================================================
   INITIALIZATION
   ========================================================= */

function initializeApp() {
  setModelLabel();

  if (activeConversationId) {
    const savedConversation = findConversation(
      activeConversationId
    );

    if (savedConversation) {
      renderConversation(savedConversation);
    } else {
      activeConversation = createConversation();
      activeConversationId = activeConversation.id;
      showWelcome(true);
    }
  } else {
    activeConversation = createConversation();
    activeConversationId = activeConversation.id;
    showWelcome(true);
  }

  renderHistory();
  saveConversations();
}

initializeApp();
