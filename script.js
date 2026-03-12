const messagesEl  = document.getElementById('messages');
const inputEl     = document.getElementById('userInput');
const apiKeyEl    = document.getElementById('apiKey');
const sendBtn     = document.getElementById('sendBtn');
const modelSelect = document.getElementById('modelSelect');

// Gemini conversation history
let history   = [];
let isLoading = false;

// ── Auto-resize textarea ──────────────────────────────────────────────────────
inputEl.addEventListener('input', () => {
  inputEl.style.height = 'auto';
  inputEl.style.height = Math.min(inputEl.scrollHeight, 150) + 'px';
});

// Enter = send, Shift+Enter = newline
inputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    if (!isLoading) sendMessage();
  }
});

// Highlight API key field when filled
apiKeyEl.addEventListener('input', () => {
  apiKeyEl.classList.toggle('valid', apiKeyEl.value.length > 20);
});

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Fill the textarea with a suggestion prompt */
function fillPrompt(text) {
  inputEl.value = text;
  inputEl.focus();
  inputEl.style.height = 'auto';
  inputEl.style.height = Math.min(inputEl.scrollHeight, 150) + 'px';
}

/** Remove the welcome screen on first message */
function hideWelcome() {
  const w = document.getElementById('welcome');
  if (w) w.remove();
}

/** Scroll messages to bottom */
function scrollBottom() {
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

/**
 * Basic markdown → HTML conversion
 * Handles: code blocks, inline code, bold, italic, line breaks, bullet lists
 */
function formatText(text) {
  return text
    .replace(/```(\w*)\n?([\s\S]*?)```/g, '<pre><code>$2</code></pre>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br>')
    .replace(/^- (.+)/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');
}

// ── DOM builders ──────────────────────────────────────────────────────────────

/**
 * Append a chat bubble.
 * @param {'user'|'ai'} role
 * @param {string} text  Markdown text
 * @returns {HTMLElement} The inner content div (for streaming updates)
 */
function addMessage(role, text) {
  hideWelcome();

  const wrapper = document.createElement('div');
  wrapper.className = `message ${role}`;

  const avatar = document.createElement('div');
  avatar.className = 'avatar';
  avatar.textContent = role === 'user' ? '👤' : '✦';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';

  const sender = document.createElement('div');
  sender.className = 'sender';
  sender.textContent = role === 'user' ? 'You' : 'Gemini';

  const content = document.createElement('div');
  content.className = 'content';
  content.innerHTML = formatText(text);

  bubble.appendChild(sender);
  bubble.appendChild(content);
  wrapper.appendChild(avatar);
  wrapper.appendChild(bubble);
  messagesEl.appendChild(wrapper);
  scrollBottom();

  return content;
}

/** Show the animated typing indicator */
function addTyping() {
  hideWelcome();

  const wrapper = document.createElement('div');
  wrapper.className = 'message ai';
  wrapper.id = 'typing-indicator';

  const avatar = document.createElement('div');
  avatar.className = 'avatar';
  avatar.textContent = '✦';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';

  const sender = document.createElement('div');
  sender.className = 'sender';
  sender.textContent = 'Gemini';

  const dots = document.createElement('div');
  dots.className = 'typing-dots';
  dots.innerHTML = '<span></span><span></span><span></span>';

  bubble.appendChild(sender);
  bubble.appendChild(dots);
  wrapper.appendChild(avatar);
  wrapper.appendChild(bubble);
  messagesEl.appendChild(wrapper);
  scrollBottom();
}

/** Remove the typing indicator */
function removeTyping() {
  const t = document.getElementById('typing-indicator');
  if (t) t.remove();
}

/** Show an inline error message */
function showError(msg) {
  const div = document.createElement('div');
  div.className = 'error-msg';
  div.textContent = '⚠ Error: ' + msg;
  messagesEl.appendChild(div);
  scrollBottom();
}

// ── Core send logic ───────────────────────────────────────────────────────────

async function sendMessage() {
  const key  = apiKeyEl.value.trim();
  const text = inputEl.value.trim();

  // Guard: API key required
  if (!key) {
    apiKeyEl.focus();
    apiKeyEl.style.borderColor = 'var(--accent2)';
    setTimeout(() => (apiKeyEl.style.borderColor = ''), 1500);
    return;
  }

  // Guard: non-empty message
  if (!text || isLoading) return;

  // Lock UI
  isLoading         = true;
  sendBtn.disabled  = true;
  inputEl.value     = '';
  inputEl.style.height = 'auto';

  // Show user message
  addMessage('user', text);

  // Add to Gemini history
  history.push({ role: 'user', parts: [{ text }] });

  // Show typing indicator
  addTyping();

  try {
    const model = modelSelect.value;
    const url   = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;

    const res = await fetch(url, {
      method : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body   : JSON.stringify({
        contents: history,
        generationConfig: {
          temperature    : 0.9,
          maxOutputTokens: 2048,
        },
      }),
    });

    const data = await res.json();

    // Surface API-level errors
    if (data.error) throw new Error(data.error.message);

    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text
                  ?? 'No response received.';

    removeTyping();
    addMessage('ai', reply);

    // Save assistant turn to history
    history.push({ role: 'model', parts: [{ text: reply }] });

  } catch (err) {
    removeTyping();
    showError(err.message);
    // Roll back the user turn so history stays consistent
    history.pop();
  }

  // Unlock UI
  isLoading        = false;
  sendBtn.disabled = false;
  inputEl.focus();
}
