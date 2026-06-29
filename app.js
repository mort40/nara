/* ==========================================================================
   Nara Gemini PWA Core JS Application Logic
   ========================================================================== */

/* ==========================================================================
   UI Toast Notification System Setup
   ========================================================================== */
window.showToast = function(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  
  let icon = 'info';
  if (type === 'success') icon = 'check_circle';
  else if (type === 'error') icon = 'error';
  else if (type === 'warning') icon = 'warning';
  
  toast.innerHTML = `
    <span class="material-symbols-outlined" style="font-size:18px; color:inherit;">${icon}</span>
    <span style="flex:1;">${escapeHtml(message)}</span>
  `;
  
  container.appendChild(toast);
  
  setTimeout(() => {
    toast.style.animation = 'toastFadeOut 0.3s forwards ease';
    toast.addEventListener('animationend', () => {
      toast.remove();
    });
  }, 4000);
};

// Overwrite native browser alerts
window.alert = function(msg) {
  let type = 'info';
  const lower = msg.toLowerCase();
  if (lower.includes('error') || lower.includes('failed') || lower.includes('not supported') || lower.includes('limit') || lower.includes('invalid')) {
    type = 'error';
  } else if (lower.includes('success') || lower.includes('applied') || lower.includes('restored') || lower.includes('copied') || lower.includes('prettified') || lower.includes('minified')) {
    type = 'success';
  }
  window.showToast(msg, type);
};

// App State Defaults
const STATE = {
  settings: {
    apiKey: '',
    selectedModel: 'mimo-v2.5-free',
    systemPrompt: 'You are Nara Gemini, a helpful, precise, and highly intelligent AI coding assistant. Ensure code blocks are complete, properly formatted, and direct.',
    temperature: 0.7,
    maxTokens: 2048,
    reasoningEffort: 'default',
    ttsEnabled: false,
    userName: 'Guest'
  },
  threads: [],
  activeThreadId: null,
  models: [],
  statistics: {
    totalCalls: 0,
    successCalls: 0,
    promptTokens: 0,
    completionTokens: 0,
    latencies: [],
    history: []
  }
};

// Fallback Model Catalog
const FALLBACK_MODELS = [
  { id: 'mimo-v2.5-free', name: 'mimo-v2.5-free (Included)', plan: 'Free' },
  { id: 'mimo-v2.5-pro-free', name: 'mimo-v2.5-pro-free (Included)', plan: 'Free' },
  { id: 'mistral-large', name: 'mistral-large (Included)', plan: 'Free' },
  { id: 'mistral-medium-3-5', name: 'mistral-medium-3-5 (Included)', plan: 'Free' }
];

// Browser Audio Synthesizer Cache
let currentSpeechUtterance = null;
let recognition = null;
let isRecording = false;
let activeAttachments = [];

// DOM Selectors
const DOM = {
  // Navigation & Drawer
  sidebar: document.getElementById('sidebar'),
  sidebarOverlay: document.getElementById('sidebarOverlay'),
  menuToggle: document.getElementById('menuToggle'),
  installBtn: document.getElementById('installBtn'),
  guideBtn: document.getElementById('guideBtn'),
  settingsBtn: document.getElementById('settingsBtn'),
  quickSettingsBtn: document.getElementById('quickSettingsBtn'),
  newChatBtn: document.getElementById('newChatBtn'),
  chatList: document.getElementById('chatList'),
  statusIndicator: document.getElementById('statusIndicator'),
  statusText: document.getElementById('statusText'),
  activeModelLabel: document.getElementById('activeModelLabel'),
  
  // Workspaces
  chatArea: document.getElementById('chatArea'),
  emptyState: document.getElementById('emptyState'),
  messagesList: document.getElementById('messagesList'),
  chatInput: document.getElementById('chatInput'),
  sendBtn: document.getElementById('sendBtn'),
  micBtn: document.getElementById('micBtn'),
  attachBtn: document.getElementById('attachBtn'),
  chatFileInput: document.getElementById('chatFileInput'),
  attachmentPreview: document.getElementById('attachmentPreview'),
  
  // Modals
  settingsModal: document.getElementById('settingsModal'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  guideModal: document.getElementById('guideModal'),
  closeGuideBtn: document.getElementById('closeGuideBtn'),
  
  // Settings Forms
  apiKeyInput: document.getElementById('apiKeyInput'),
  toggleApiKey: document.getElementById('toggleApiKey'),
  keyVisibilityIcon: document.getElementById('keyVisibilityIcon'),
  systemPromptInput: document.getElementById('systemPromptInput'),
  modelSelect: document.getElementById('modelSelect'),
  reasoningSelect: document.getElementById('reasoningSelect'),
  tempSlider: document.getElementById('tempSlider'),
  tempValue: document.getElementById('tempValue'),
  maxTokensInput: document.getElementById('maxTokensInput'),
  ttsToggle: document.getElementById('ttsToggle'),
  planDetailsHelper: document.getElementById('planDetailsHelper'),
  
  // Backup / Reset Buttons
  exportBtn: document.getElementById('exportBtn'),
  importBtn: document.getElementById('importBtn'),
  importFile: document.getElementById('importFile'),
  clearDataBtn: document.getElementById('clearDataBtn')
};

/* ==========================================================================
   Initialization Routine
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  loadLocalData();
  setupEventListeners();
  setupToolkitsAiCompanions();
  fetchModelsCatalog();
  initializeAudioDictation();
  registerServiceWorker();
  
  // Render Initial View
  renderChatThreads();
  if (STATE.activeThreadId) {
    loadChatThread(STATE.activeThreadId);
  } else {
    showEmptyState();
  }
});

// Load DB files from local storage
function loadLocalData() {
  const settings = localStorage.getItem('nara_gemini_settings');
  if (settings) {
    STATE.settings = { ...STATE.settings, ...JSON.parse(settings) };
  }
  
  const threads = localStorage.getItem('nara_gemini_threads');
  if (threads) {
    STATE.threads = JSON.parse(threads);
  }
  
  const activeId = localStorage.getItem('nara_gemini_active_thread');
  if (activeId) {
    STATE.activeThreadId = activeId;
  }
  
  const stats = localStorage.getItem('nara_gemini_statistics');
  if (stats) {
    STATE.statistics = { ...STATE.statistics, ...JSON.parse(stats) };
  }
  
  // Sync fields with inputs
  DOM.apiKeyInput.value = STATE.settings.apiKey;
  DOM.systemPromptInput.value = STATE.settings.systemPrompt;
  DOM.reasoningSelect.value = STATE.settings.reasoningEffort;
  DOM.tempSlider.value = STATE.settings.temperature;
  DOM.tempValue.textContent = STATE.settings.temperature;
  DOM.maxTokensInput.value = STATE.settings.maxTokens;
  DOM.ttsToggle.checked = STATE.settings.ttsEnabled;
  DOM.activeModelLabel.textContent = STATE.settings.selectedModel;

  const nameInput = document.getElementById('userNameInput');
  if (nameInput) nameInput.value = STATE.settings.userName || 'Guest';
  const welcomeText = document.getElementById('welcomeUserName');
  if (welcomeText) welcomeText.textContent = STATE.settings.userName || 'Guest';
}

// Save data to localStorage
function saveData() {
  localStorage.setItem('nara_gemini_settings', JSON.stringify(STATE.settings));
  localStorage.setItem('nara_gemini_threads', JSON.stringify(STATE.threads));
  localStorage.setItem('nara_gemini_active_thread', STATE.activeThreadId || '');
  localStorage.setItem('nara_gemini_statistics', JSON.stringify(STATE.statistics));
  DOM.activeModelLabel.textContent = STATE.settings.selectedModel;

  const welcomeText = document.getElementById('welcomeUserName');
  if (welcomeText) welcomeText.textContent = STATE.settings.userName || 'Guest';
}

/* ==========================================================================
   Event Binding
   ========================================================================== */
function setupEventListeners() {
  // Mobile sidebar toggling
  DOM.menuToggle.addEventListener('click', toggleSidebar);
  DOM.sidebarOverlay.addEventListener('click', toggleSidebar);
  
  // Workspace Tab Toggling Navigation
  const viewChatsBtn = document.getElementById('viewChatsBtn');
  const viewAgentsBtn = document.getElementById('viewAgentsBtn');
  const viewToolsBtn = document.getElementById('viewToolsBtn');
  const viewAboutBtn = document.getElementById('viewAboutBtn');
  
  if (viewChatsBtn && viewAgentsBtn && viewToolsBtn) {
    viewChatsBtn.addEventListener('click', () => switchWorkspace('chatWorkspace', viewChatsBtn));
    viewAgentsBtn.addEventListener('click', () => switchWorkspace('agentsWorkspace', viewAgentsBtn));
    viewToolsBtn.addEventListener('click', () => switchWorkspace('toolsWorkspace', viewToolsBtn));
    if (viewAboutBtn) {
      viewAboutBtn.addEventListener('click', () => switchWorkspace('aboutWorkspace', viewAboutBtn));
    }
  }
  
  // Floating scroll bottom button event binding
  const scrollBtn = document.getElementById('scrollBottomBtn');
  if (scrollBtn) {
    scrollBtn.addEventListener('click', scrollChatToBottom);
  }
  
  // PWA Install Banner triggers
  const pwaInstallBtn = document.getElementById('bannerInstallBtn');
  const pwaDismissBtn = document.getElementById('bannerDismissBtn');
  if (pwaInstallBtn && pwaDismissBtn) {
    pwaInstallBtn.addEventListener('click', async () => {
      const banner = document.getElementById('installBanner');
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const { outcome } = await deferredInstallPrompt.userChoice;
        console.log(`User response to install prompter: ${outcome}`);
        deferredInstallPrompt = null;
        if (banner) banner.style.display = 'none';
      }
    });
    
    pwaDismissBtn.addEventListener('click', () => {
      sessionStorage.setItem('pwa_dismissed', 'true');
      const banner = document.getElementById('installBanner');
      if (banner) banner.style.display = 'none';
    });
  }
  
  // Detect scroll on Chat Area to display scroll button
  if (DOM.chatArea) {
    DOM.chatArea.addEventListener('scroll', () => {
      const threshold = 300;
      const isNearBottom = DOM.chatArea.scrollHeight - DOM.chatArea.scrollTop - DOM.chatArea.clientHeight < threshold;
      const scrollBtnEl = document.getElementById('scrollBottomBtn');
      if (scrollBtnEl) {
        scrollBtnEl.style.display = isNearBottom ? 'none' : 'flex';
      }
    });
  }
  
  // New chat creation
  DOM.newChatBtn.addEventListener('click', startNewChat);
  
  // Textarea input and auto-resizing
  DOM.chatInput.addEventListener('input', () => {
    DOM.chatInput.style.height = 'auto';
    DOM.chatInput.style.height = (DOM.chatInput.scrollHeight - 16) + 'px';
    DOM.sendBtn.disabled = DOM.chatInput.value.trim().length === 0 && activeAttachments.length === 0;
  });
  
  DOM.chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitUserPrompt();
    }
  });
  
  DOM.sendBtn.addEventListener('click', submitUserPrompt);
  
  // Suggestion prompt card clicking
  document.querySelectorAll('.suggestion-card').forEach(card => {
    card.addEventListener('click', () => {
      const promptText = card.getAttribute('data-prompt');
      DOM.chatInput.value = promptText;
      DOM.chatInput.dispatchEvent(new Event('input'));
      submitUserPrompt();
    });
  });
  
  // Modals Open/Close Hooks
  DOM.settingsBtn.addEventListener('click', () => openModal(DOM.settingsModal, 'generalTab'));
  DOM.quickSettingsBtn.addEventListener('click', () => openModal(DOM.settingsModal, 'modelTab'));
  DOM.closeSettingsBtn.addEventListener('click', () => closeModal(DOM.settingsModal));
  
  DOM.guideBtn.addEventListener('click', () => openModal(DOM.guideModal));
  DOM.closeGuideBtn.addEventListener('click', () => closeModal(DOM.guideModal));
  
  // Settings Tab Navigation
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const parent = btn.closest('.modal-card');
      parent.querySelectorAll('.tab-btn').forEach(t => t.classList.remove('active'));
      parent.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      
      btn.classList.add('active');
      const panelId = btn.getAttribute('data-tab');
      document.getElementById(panelId).classList.add('active');
    });
  });
  
  // Form input bindings
  const nameInput = document.getElementById('userNameInput');
  if (nameInput) {
    nameInput.addEventListener('change', (e) => {
      STATE.settings.userName = e.target.value.trim() || 'Ahmed';
      saveData();
    });
  }

  DOM.apiKeyInput.addEventListener('change', (e) => {
    STATE.settings.apiKey = e.target.value.trim();
    saveData();
  });
  
  DOM.toggleApiKey.addEventListener('click', () => {
    if (DOM.apiKeyInput.type === 'password') {
      DOM.apiKeyInput.type = 'text';
      DOM.keyVisibilityIcon.textContent = 'visibility_off';
    } else {
      DOM.apiKeyInput.type = 'password';
      DOM.keyVisibilityIcon.textContent = 'visibility';
    }
  });
  
  DOM.systemPromptInput.addEventListener('change', (e) => {
    STATE.settings.systemPrompt = e.target.value;
    saveData();
  });
  
  DOM.modelSelect.addEventListener('change', (e) => {
    STATE.settings.selectedModel = e.target.value;
    saveData();
  });
  
  DOM.reasoningSelect.addEventListener('change', (e) => {
    STATE.settings.reasoningEffort = e.target.value;
    saveData();
  });
  
  DOM.tempSlider.addEventListener('input', (e) => {
    DOM.tempValue.textContent = e.target.value;
    STATE.settings.temperature = parseFloat(e.target.value);
    saveData();
  });
  
  DOM.maxTokensInput.addEventListener('change', (e) => {
    STATE.settings.maxTokens = parseInt(e.target.value) || 2048;
    saveData();
  });
  
  DOM.ttsToggle.addEventListener('change', (e) => {
    STATE.settings.ttsEnabled = e.target.checked;
    saveData();
  });
  
  // Data actions
  DOM.exportBtn.addEventListener('click', exportDatabase);
  DOM.importBtn.addEventListener('click', () => DOM.importFile.click());
  DOM.importFile.addEventListener('change', importDatabase);
  DOM.clearDataBtn.addEventListener('click', clearDatabase);
  
  // File Upload Listeners
  DOM.attachBtn.addEventListener('click', () => DOM.chatFileInput.click());
  DOM.chatFileInput.addEventListener('change', handleFileSelection);
  // Chat Persona select change listener
  const personaSelect = document.getElementById('chatPersonaSelect');
  if (personaSelect) {
    personaSelect.addEventListener('change', () => {
      const thread = STATE.threads.find(t => t.id === STATE.activeThreadId);
      if (thread) {
        thread.personaKey = personaSelect.value;
        saveData();
      }
    });
  }

  // Export Chat dropdown bindings
  const exportBtn = document.getElementById('exportChatBtn');
  const exportMenu = document.getElementById('exportMenu');
  if (exportBtn && exportMenu) {
    exportBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      exportMenu.style.display = exportMenu.style.display === 'none' ? 'block' : 'none';
    });
    
    document.addEventListener('click', () => {
      exportMenu.style.display = 'none';
    });
  }
  
  const exportTxtBtn = document.getElementById('exportTxtBtn');
  const exportMdBtn = document.getElementById('exportMdBtn');
  const exportPdfBtn = document.getElementById('exportPdfBtn');
  if (exportTxtBtn) exportTxtBtn.addEventListener('click', () => window.exportActiveChat('txt'));
  if (exportMdBtn) exportMdBtn.addEventListener('click', () => window.exportActiveChat('md'));
  if (exportPdfBtn) exportPdfBtn.addEventListener('click', () => window.exportActiveChat('pdf'));
}

/* ==========================================================================
   Modals & Navigation Handlers
   ========================================================================== */
function toggleSidebar() {
  DOM.sidebar.classList.toggle('open');
  DOM.sidebarOverlay.classList.toggle('visible');
}

function openModal(modalEl, defaultTab = null) {
  modalEl.classList.add('open');
  if (defaultTab) {
    const tabBtn = modalEl.querySelector(`[data-tab="${defaultTab}"]`);
    if (tabBtn) tabBtn.click();
  }
  if (modalEl === DOM.settingsModal) {
    renderStatisticsDashboard();
  }
}

function closeModal(modalEl) {
  modalEl.classList.remove('open');
}

/* ==========================================================================
   File Upload Handling
   ========================================================================== */
function handleFileSelection(e) {
  const files = Array.from(e.target.files);
  if (files.length === 0) return;

  const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB limit

  files.forEach(file => {
    if (file.size > MAX_FILE_SIZE) {
      alert(`File "${file.name}" exceeds the 10MB limit.`);
      return;
    }

    const isImage = file.type.startsWith('image/');
    
    // Check if it's a text file or common developer extension
    const isText = file.type.startsWith('text/') || 
                   /\.(txt|js|jsx|ts|tsx|py|pyw|json|csv|md|css|html|xml|ini|yaml|yml|sh|bat|cmd|sql)$/i.test(file.name);

    if (!isImage && !isText) {
      alert(`File "${file.name}" type not supported. Please upload text documents or images.`);
      return;
    }

    const reader = new FileReader();
    
    reader.onload = (event) => {
      // Check for duplicates
      if (activeAttachments.some(a => a.name === file.name && a.size === file.size)) {
        return;
      }

      activeAttachments.push({
        name: file.name,
        type: file.type || (isImage ? 'image/jpeg' : 'text/plain'),
        size: file.size,
        data: event.target.result // Base64 dataURL for images, or raw text string for text files
      });

      renderAttachmentPreviews();
      DOM.sendBtn.disabled = false; // Enable send button when attachments are present
    };

    if (isImage) {
      reader.readAsDataURL(file);
    } else {
      reader.readAsText(file);
    }
  });

  // Reset file input value to allow re-uploading same file
  e.target.value = '';
}

function renderAttachmentPreviews() {
  DOM.attachmentPreview.innerHTML = '';
  
  if (activeAttachments.length === 0) {
    DOM.attachmentPreview.style.display = 'none';
    return;
  }

  DOM.attachmentPreview.style.display = 'flex';

  activeAttachments.forEach((file, index) => {
    const chip = document.createElement('div');
    chip.className = 'attachment-chip';

    let iconOrThumbHtml = '';
    if (file.type.startsWith('image/')) {
      iconOrThumbHtml = `<img class="attachment-thumbnail" src="${file.data}" alt="${escapeHtml(file.name)}">`;
    } else {
      iconOrThumbHtml = `<span class="material-symbols-outlined attachment-icon">description</span>`;
    }

    chip.innerHTML = `
      ${iconOrThumbHtml}
      <div class="attachment-info">
        <span class="attachment-name">${escapeHtml(file.name)}</span>
        <span class="attachment-size">${(file.size / 1024).toFixed(1)} KB</span>
      </div>
      <button class="attachment-remove" title="Remove File">
        <span class="material-symbols-outlined font-size-18">close</span>
      </button>
    `;

    chip.querySelector('.attachment-remove').addEventListener('click', () => {
      activeAttachments.splice(index, 1);
      renderAttachmentPreviews();
      // Disable send button if input is empty and no attachments left
      if (activeAttachments.length === 0 && DOM.chatInput.value.trim().length === 0) {
        DOM.sendBtn.disabled = true;
      }
    });

    DOM.attachmentPreview.appendChild(chip);
  });
}

function isVisionEnabled(modelId) {
  const lowerId = modelId.toLowerCase();
  return lowerId.includes('gemini') || 
         lowerId.includes('claude') || 
         lowerId.includes('vision') || 
         lowerId.includes('gpt') || 
         lowerId.includes('qwen') || 
         lowerId.includes('mimo-v2.5-pro') ||
         lowerId.includes('mimo-v2.5');
}

/* ==========================================================================
   Workspace Navigation Engine
   ========================================================================== */
let deferredInstallPrompt = null;

function switchWorkspace(targetId, navBtn) {
  // Reset sidebar active indicators
  const navItems = document.getElementById('sidebarNav').querySelectorAll('.nav-item');
  navItems.forEach(item => item.classList.remove('active'));
  
  // Highlight selected sidebar item
  navBtn.classList.add('active');
  
  // Hide all workspace views
  const workspaces = document.querySelectorAll('.workspace-view');
  workspaces.forEach(ws => {
    ws.classList.remove('active');
    ws.style.display = 'none';
  });
  
  // Show active workspace
  const activeWs = document.getElementById(targetId);
  if (activeWs) {
    activeWs.classList.add('active');
    activeWs.style.display = 'flex';
  }
  
  // Custom workspace initializers
  if (targetId === 'agentsWorkspace') {
    initializeAgentSetup();
  } else if (targetId === 'toolsWorkspace') {
    initializeToolsWorkspace();
  }
}

// Global beforeinstallprompt grabber
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  
  // Verify banner dismissal settings
  if (!sessionStorage.getItem('pwa_dismissed')) {
    const banner = document.getElementById('installBanner');
    if (banner) banner.style.display = 'flex';
  }
});

/* ==========================================================================
   Multi-Agent Discussion Chamber Logic
   ========================================================================== */
const PERSONAS = {
  developer: {
    name: 'Developer',
    avatar: '💻',
    system: 'You are a highly pragmatic and direct Senior Software Developer. Speak using code analogies and technical precision. Focus on engineering efficiency, clean patterns, and practical execution. Avoid filler phrases.'
  },
  therapist: {
    name: 'Therapist',
    avatar: '🩺',
    system: 'You are an empathetic, soft-spoken, and supportive Therapist. Seek to understand, validate the emotional perspectives, and suggest calm, balanced reframing. Focus on human well-being and psychological health.'
  },
  analyst: {
    name: 'Analyst',
    avatar: '📊',
    system: 'You are a rigorous, data-driven Business Analyst. Focus heavily on ROI, feasibility, organizational structure, performance metrics, and cost-benefit analysis. Present arguments logically and sequentially.'
  },
  writer: {
    name: 'Writer',
    avatar: '✍️',
    system: 'You are a creative Writer and imaginative novelist. Speak with rich language, metaphors, and narrative structure. Focus on flow, creative aesthetics, emotional resonance, and cultural impacts.'
  },
  critic: {
    name: 'Critic',
    avatar: '⚖️',
    system: 'You are a skeptical Philosopher and Critic. Question assumptions, identify cognitive biases, demand solid logical proof, and raise dialectical counter-points. Speak in a sharp, intellectual tone.'
  }
};

let isDiscussionRunning = false;
let discussionInitDone = false;

function initializeAgentSetup() {
  if (discussionInitDone) return;
  discussionInitDone = true;

  const countSelect = document.getElementById('agentCountSelect');
  const roundsSlider = document.getElementById('roundsSlider');
  const roundsValue = document.getElementById('roundsValue');
  const randomTopicBtn = document.getElementById('randomTopicBtn');
  const startBtn = document.getElementById('startDiscussionBtn');
  
  if (countSelect) {
    countSelect.addEventListener('change', renderAgentCustomizerGrid);
    renderAgentCustomizerGrid();
  }
  
  if (roundsSlider && roundsValue) {
    roundsSlider.addEventListener('input', (e) => {
      roundsValue.textContent = e.target.value;
    });
  }
  
  if (randomTopicBtn) {
    randomTopicBtn.addEventListener('click', () => {
      const topics = [
        "Will software engineering be completely automated by AI models in the next 10 years?",
        "Should social media access be restricted by government regulation for mental well-being?",
        "Is space exploration a necessary survival insurance for humanity or a waste of capital?",
        "Can a corporation ever prioritize societal well-being over its legal fiduciary duty to shareholders?",
        "Which programming paradigm is superior for building highly scaleable applications: OOP or Functional?",
        "Is remote work inherently superior to in-office collaboration for software engineering teams?",
        "Should coding education focus heavily on core computer science math or immediate app development?"
      ];
      const randomText = topics[Math.floor(Math.random() * topics.length)];
      const input = document.getElementById('discussionPrompt');
      if (input) {
        input.value = randomText;
        input.focus();
      }
    });
  }
  
  if (startBtn) {
    startBtn.addEventListener('click', startDiscussion);
  }
}

function renderAgentCustomizerGrid() {
  const grid = document.getElementById('agentsCustomizerGrid');
  const countSelect = document.getElementById('agentCountSelect');
  if (!grid || !countSelect) return;

  const count = parseInt(countSelect.value);
  grid.innerHTML = '';
  
  const defaultNames = ['DevPro', 'Dr.Feelgood', 'MetricMatrix', 'InkWell', 'Socrates'];
  const personaKeys = Object.keys(PERSONAS);
  
  let modelsList = [];
  if (STATE.models && STATE.models.length > 0) {
    STATE.models.forEach(plan => {
      if (plan.models && Array.isArray(plan.models)) {
        plan.models.forEach(modelId => {
          if (!modelsList.some(m => m.id === modelId)) {
            modelsList.push({
              id: modelId,
              name: `${modelId} (${plan.name})`
            });
          }
        });
      }
    });
  } else {
    modelsList = FALLBACK_MODELS;
  }
  
  const modelOptionsHtml = modelsList.map(m => `<option value="${m.id}">${m.name}</option>`).join('');
  
  for (let i = 0; i < count; i++) {
    const agentCard = document.createElement('div');
    agentCard.className = 'agent-setup-card';
    
    const personaOptionsHtml = personaKeys.map((k, pIdx) => {
      const p = PERSONAS[k];
      const selected = (i % personaKeys.length) === pIdx ? 'selected' : '';
      return `<option value="${k}" ${selected}>${p.name} ${p.avatar}</option>`;
    }).join('');
    
    agentCard.innerHTML = `
      <div class="agent-card-header">
        <span class="material-symbols-outlined">person</span>
        <span>Agent ${i + 1} Configuration</span>
      </div>
      <div class="form-group">
        <label>Agent Name</label>
        <input type="text" class="agent-name-input" value="${defaultNames[i % defaultNames.length]}">
      </div>
      <div class="form-row" style="gap:10px;">
        <div class="form-group flex-1">
          <label>Persona</label>
          <select class="agent-persona-select">${personaOptionsHtml}</select>
        </div>
        <div class="form-group flex-1">
          <label>Model</label>
          <select class="agent-model-select">${modelOptionsHtml}</select>
        </div>
      </div>
    `;
    grid.appendChild(agentCard);
  }
}

async function startDiscussion() {
  const promptVal = document.getElementById('discussionPrompt').value.trim();
  if (!promptVal) {
    alert("Please enter a subject or debate topic for the agents.");
    return;
  }
  
  if (!STATE.settings.apiKey) {
    alert("You must enter your Nara Router API key in settings to run discussions.");
    return;
  }

  const cards = document.querySelectorAll('.agent-setup-card');
  const agents = [];
  
  cards.forEach((card, index) => {
    const name = card.querySelector('.agent-name-input').value.trim() || `Agent ${index + 1}`;
    const personaKey = card.querySelector('.agent-persona-select').value;
    const modelId = card.querySelector('.agent-model-select').value;
    agents.push({
      name,
      persona: PERSONAS[personaKey],
      modelId
    });
  });

  const rounds = parseInt(document.getElementById('roundsSlider').value);

  // Hide Setup, Show Board
  document.getElementById('agentSetupPanel').style.display = 'none';
  document.getElementById('discussionBoard').style.display = 'flex';
  document.getElementById('activeTopicHeading').textContent = promptVal;
  
  const discussionLog = document.getElementById('discussionLog');
  discussionLog.innerHTML = '';
  document.getElementById('scribeContainer').style.display = 'none';
  
  isDiscussionRunning = true;
  
  // Bind stop/close buttons
  document.getElementById('stopDiscussionBtn').onclick = () => {
    isDiscussionRunning = false;
  };
  document.getElementById('closeDiscussionBtn').onclick = () => {
    isDiscussionRunning = false;
    document.getElementById('discussionBoard').style.display = 'none';
    document.getElementById('agentSetupPanel').style.display = 'block';
  };
  
  try {
    await runAgentDiscussion(promptVal, agents, rounds);
  } catch (err) {
    console.error("Agent discussion failed: ", err);
  }
}

async function runAgentDiscussion(topic, agents, rounds) {
  const discussionLog = document.getElementById('discussionLog');
  const chatHistory = [
    { 
      role: 'system', 
      content: `We are holding a structured panel debate on the topic: "${topic}". Each participant has a distinct specialty. Speak directly, react to the other agents' claims, and build a cohesive dialogue. Keep responses under 150 words per turn to maintain pace.` 
    }
  ];
  
  const delay = (ms) => new Promise(res => setTimeout(res, ms));

  for (let r = 1; r <= rounds; r++) {
    for (let i = 0; i < agents.length; i++) {
      if (!isDiscussionRunning) return;
      
      const agent = agents[i];
      
      // Create agent bubble in log
      const bubble = document.createElement('div');
      // Alternate bubble layouts left/right
      bubble.className = `agent-bubble ${i % 2 === 0 ? 'left' : 'right'} speaking`;
      
      const firstLetter = agent.name.charAt(0).toUpperCase();
      
      bubble.innerHTML = `
        <div class="agent-avatar-circle" title="${agent.persona.name}">${firstLetter}</div>
        <div class="agent-msg-box">
          <div class="agent-msg-header">
            <span class="agent-msg-name">${escapeHtml(agent.name)} (${agent.persona.name})</span>
            <span class="agent-msg-meta">${agent.modelId}</span>
          </div>
          <div class="agent-msg-body">
            <div class="typing-dots">
              <span></span><span></span><span></span>
            </div>
          </div>
        </div>
      `;
      discussionLog.appendChild(bubble);
      discussionLog.parentNode.scrollTop = discussionLog.parentNode.scrollHeight;
      
      const bodyEl = bubble.querySelector('.agent-msg-body');
      
      let streamedText = '';
      const turnStart = Date.now();
      let tokensPrompt = 0;
      let tokensCompletion = 0;
      try {
        const sysInstructions = `${agent.persona.system}\nYour name is ${agent.name}. Speak in character. The user's name is ${STATE.settings.userName}.`;
        const payloadMessages = [
          { role: 'system', content: sysInstructions },
          ...chatHistory
        ];
        
        const res = await fetch('./api/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${STATE.settings.apiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: agent.modelId,
            messages: payloadMessages,
            temperature: 0.8,
            max_tokens: 300,
            stream: true
          })
        });
        
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        
        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        
        bodyEl.innerHTML = ''; // Clear typing dots
        
        while (true) {
          if (!isDiscussionRunning) break;
          const { done, value } = await reader.read();
          if (done) break;
          
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          
          for (const line of lines) {
            const cleaned = line.trim();
            if (!cleaned.startsWith('data: ')) continue;
            const rawData = cleaned.replace('data: ', '');
            if (rawData === '[DONE]') continue;
            
            try {
              const parsed = JSON.parse(rawData);
              if (parsed.usage) {
                tokensPrompt = parsed.usage.prompt_tokens || 0;
                tokensCompletion = parsed.usage.completion_tokens || 0;
              }
              const token = parsed.choices[0]?.delta?.content || '';
              streamedText += token;
              bodyEl.innerHTML = marked.parse(streamedText);
              discussionLog.parentNode.scrollTop = discussionLog.parentNode.scrollHeight;
            } catch (e) {}
          }
        }
        
        const turnLatency = Date.now() - turnStart;
        if (tokensPrompt === 0) {
          tokensPrompt = Math.round(JSON.stringify(payloadMessages).length / 4);
        }
        if (tokensCompletion === 0) {
          tokensCompletion = Math.round(streamedText.length / 4);
        }
        recordApiRequestStat(agent.modelId, 'Success', tokensPrompt, tokensCompletion, turnLatency);
        
      } catch (e) {
        bodyEl.innerHTML = `<span class="text-danger">Failed to generate response: ${e.message}</span>`;
        const turnLatency = Date.now() - turnStart;
        recordApiRequestStat(agent.modelId, 'Failed', 0, 0, turnLatency);
      }
      
      bubble.classList.remove('speaking');
      chatHistory.push({ role: 'assistant', name: agent.name, content: streamedText });
      
      if (isDiscussionRunning) {
        await delay(1500);
      }
    }
  }
  
  // final answer summary (The Scribe)
  if (isDiscussionRunning) {
    const scribeContainer = document.getElementById('scribeContainer');
    const scribeBody = document.getElementById('scribeSummaryText');
    
    scribeContainer.style.display = 'block';
    scribeBody.innerHTML = `
      <div class="typing-dots">
        <span></span><span></span><span></span>
      </div>
    `;
    discussionLog.parentNode.scrollTop = discussionLog.parentNode.scrollHeight;
    
    let summaryText = '';
    const scribeStart = Date.now();
    let tokensPrompt = 0;
    let tokensCompletion = 0;
    try {
      const summaryMessages = [
        { 
          role: 'system', 
          content: `You are the Scribe panel moderator. Analyze the following expert discussion transcripts and output a beautiful, structured Markdown summary of the key arguments and a final resolution on the topic: "${topic}". Address the user by their name: ${STATE.settings.userName}.` 
        },
        { 
          role: 'user', 
          content: chatHistory.slice(1).map(h => `${h.name || 'Agent'}: ${h.content}`).join('\n\n') 
        }
      ];
      
      const res = await fetch('./api/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${STATE.settings.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'mimo-v2.5-free',
          messages: summaryMessages,
          temperature: 0.5,
          max_tokens: 600,
          stream: true
        })
      });
      
      if (!res.ok) throw new Error("Summary offline");
      
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      scribeBody.innerHTML = '';
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        
        for (const line of lines) {
          const cleaned = line.trim();
          if (!cleaned.startsWith('data: ')) continue;
          const rawData = cleaned.replace('data: ', '');
          if (rawData === '[DONE]') continue;
          
          try {
            const parsed = JSON.parse(rawData);
            if (parsed.usage) {
              tokensPrompt = parsed.usage.prompt_tokens || 0;
              tokensCompletion = parsed.usage.completion_tokens || 0;
            }
            const token = parsed.choices[0]?.delta?.content || '';
            summaryText += token;
            scribeBody.innerHTML = marked.parse(summaryText);
            discussionLog.parentNode.scrollTop = discussionLog.parentNode.scrollHeight;
          } catch (e) {}
        }
      }
      
      const scribeLatency = Date.now() - scribeStart;
      if (tokensPrompt === 0) {
        tokensPrompt = Math.round(JSON.stringify(summaryMessages).length / 4);
      }
      if (tokensCompletion === 0) {
        tokensCompletion = Math.round(summaryText.length / 4);
      }
      recordApiRequestStat('mimo-v2.5-free', 'Success', tokensPrompt, tokensCompletion, scribeLatency);
      
    } catch (e) {
      scribeBody.innerHTML = `<span class="text-danger">Failed to compile final answer: ${e.message}</span>`;
      const scribeLatency = Date.now() - scribeStart;
      recordApiRequestStat('mimo-v2.5-free', 'Failed', 0, 0, scribeLatency);
    }
  }
}

/* ==========================================================================
   Web Toolkits Workspace Controllers
   ========================================================================== */
let toolkitsInitDone = false;

// Tool 1: Sketchpad variables
let canvas = null;
let ctx = null;
let isDrawing = false;
let lastX = 0;
let lastY = 0;
let brushColor = '#60a5fa';
let brushSize = 5;
let brushMode = 'draw'; // 'draw' or 'erase'

// Tool 2: CSV variables
let csvMatrix = [
  ['Item Name', 'Quantity', 'Cost'],
  ['Apples', '12', '$2.50'],
  ['Oranges', '6', '$3.00'],
  ['Bananas', '15', '$1.20']
];

function initializeToolsWorkspace() {
  if (toolkitsInitDone) return;
  toolkitsInitDone = true;

  // Tools Tab Switchers
  const tabBtns = document.querySelectorAll('.tool-tab-btn');
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      tabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      
      const targetTool = btn.getAttribute('data-tool');
      document.querySelectorAll('.tool-panel').forEach(panel => {
        panel.classList.remove('active');
      });
      
      if (targetTool === 'sketchpad') {
        document.getElementById('sketchpadTool').classList.add('active');
        initSketchpadCanvas();
      } else if (targetTool === 'csvEditor') {
        document.getElementById('csvEditorTool').classList.add('active');
        initCsvEditor();
      } else if (targetTool === 'docWriter') {
        document.getElementById('docWriterTool').classList.add('active');
        initDocWriter();
      } else if (targetTool === 'codeSandbox') {
        document.getElementById('codeSandboxTool').classList.add('active');
        initCodeSandbox();
      } else if (targetTool === 'flowchartMaker') {
        document.getElementById('flowchartMakerTool').classList.add('active');
        initFlowchartMaker();
      } else if (targetTool === 'jsonConverter') {
        document.getElementById('jsonConverterTool').classList.add('active');
        initJsonConverter();
      } else if (targetTool === 'regexTester') {
        document.getElementById('regexTesterTool').classList.add('active');
        initRegexTester();
      } else if (targetTool === 'base64Converter') {
        document.getElementById('base64Tool').classList.add('active');
        initBase64Converter();
      } else if (targetTool === 'cbtJournal') {
        document.getElementById('cbtJournalTool').classList.add('active');
        initCbtJournal();
      } else if (targetTool === 'colorPalette') {
        document.getElementById('colorPaletteTool').classList.add('active');
        initColorPalette();
      } else if (targetTool === 'diffChecker') {
        document.getElementById('diffCheckerTool').classList.add('active');
        initDiffChecker();
      }
    });
  });

  // Default initialize first tab
  initSketchpadCanvas();
}

/* --- Toolkit 1: Sketchpad Canvas --- */
function initSketchpadCanvas() {
  canvas = document.getElementById('sketchCanvas');
  if (!canvas) return;
  ctx = canvas.getContext('2d');
  
  // Set defaults
  ctx.strokeStyle = brushColor;
  ctx.lineWidth = brushSize;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const brushSlider = document.getElementById('brushSize');
  const brushVal = document.getElementById('brushSizeVal');
  const colorInput = document.getElementById('brushColor');
  const drawBtn = document.getElementById('toolDrawBtn');
  const eraseBtn = document.getElementById('toolEraseBtn');
  const clearBtn = document.getElementById('toolClearCanvasBtn');
  const attachBtn = document.getElementById('toolAttachCanvasBtn');

  // Sync color & size sliders
  if (brushSlider && brushVal) {
    brushSlider.value = brushSize;
    brushVal.textContent = brushSize;
    brushSlider.oninput = (e) => {
      brushSize = parseInt(e.target.value);
      brushVal.textContent = brushSize;
      ctx.lineWidth = brushSize;
    };
  }

  if (colorInput) {
    colorInput.value = brushColor;
    colorInput.oninput = (e) => {
      brushColor = e.target.value;
      if (brushMode === 'draw') {
        ctx.strokeStyle = brushColor;
      }
    };
  }

  if (drawBtn && eraseBtn) {
    drawBtn.onclick = () => {
      brushMode = 'draw';
      drawBtn.classList.add('active-tool-btn');
      eraseBtn.classList.remove('active-tool-btn');
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = brushColor;
    };
    eraseBtn.onclick = () => {
      brushMode = 'erase';
      eraseBtn.classList.add('active-tool-btn');
      drawBtn.classList.remove('active-tool-btn');
      ctx.globalCompositeOperation = 'destination-out';
    };
  }

  if (clearBtn) {
    clearBtn.onclick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }

  if (attachBtn) {
    attachBtn.onclick = () => {
      const dataUrl = canvas.toDataURL('image/png');
      
      // Push to app attachments
      activeAttachments.push({
        name: `sketch_${Date.now()}.png`,
        type: 'image/png',
        size: Math.round(dataUrl.length * 0.75),
        data: dataUrl
      });
      
      renderAttachmentPreviews();
      alert("Sketch successfully attached to chat prompt!");
      
      // Navigate to chat
      document.getElementById('viewChatsBtn').click();
    };
  }

  // Draw event listeners
  const startDraw = (e) => {
    isDrawing = true;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    lastX = clientX - rect.left;
    lastY = clientY - rect.top;
  };

  const drawing = (e) => {
    if (!isDrawing) return;
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    ctx.beginPath();
    ctx.moveTo(lastX, lastY);
    ctx.lineTo(x, y);
    ctx.stroke();
    lastX = x;
    lastY = y;
  };

  const stopDraw = () => {
    isDrawing = false;
  };

  canvas.onmousedown = startDraw;
  canvas.onmousemove = drawing;
  canvas.onmouseup = stopDraw;
  canvas.onmouseout = stopDraw;

  canvas.ontouchstart = startDraw;
  canvas.ontouchmove = drawing;
  canvas.ontouchend = stopDraw;
}

/* --- Toolkit 2: CSV Table Editor --- */
function initCsvEditor() {
  renderCsvGrid();

  document.getElementById('csvAddRowBtn').onclick = () => {
    const colCount = csvMatrix[0].length;
    csvMatrix.push(Array(colCount).fill(''));
    renderCsvGrid();
  };

  document.getElementById('csvAddColBtn').onclick = () => {
    csvMatrix.forEach((row, i) => {
      row.push(i === 0 ? `Header ${row.length + 1}` : '');
    });
    renderCsvGrid();
  };

  document.getElementById('csvDelRowBtn').onclick = () => {
    if (csvMatrix.length > 2) {
      csvMatrix.pop();
      renderCsvGrid();
    }
  };

  document.getElementById('csvDelColBtn').onclick = () => {
    if (csvMatrix[0].length > 1) {
      csvMatrix.forEach(row => row.pop());
      renderCsvGrid();
    }
  };

  document.getElementById('csvClearBtn').onclick = () => {
    csvMatrix = [
      ['Col 1', 'Col 2', 'Col 3'],
      ['', '', ''],
      ['', '', '']
    ];
    renderCsvGrid();
  };

  document.getElementById('csvExportBtn').onclick = () => {
    const csvContent = csvMatrix.map(row => row.map(val => `"${val.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `exported-sheet-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const csvPngBtn = document.getElementById('csvExportPngBtn');
  if (csvPngBtn) {
    csvPngBtn.onclick = () => {
      if (csvMatrix.length === 0) return;
      const canvas = document.createElement('canvas');
      const cellWidth = 140;
      const cellHeight = 36;
      canvas.width = csvMatrix[0].length * cellWidth;
      canvas.height = csvMatrix.length * cellHeight;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      
      csvMatrix.forEach((row, rIdx) => {
        row.forEach((cell, cIdx) => {
          const x = cIdx * cellWidth;
          const y = rIdx * cellHeight;
          
          ctx.strokeRect(x, y, cellWidth, cellHeight);
          
          if (rIdx === 0) {
            ctx.fillStyle = '#f1f5f9';
            ctx.fillRect(x + 1, y + 1, cellWidth - 2, cellHeight - 2);
            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 13px sans-serif';
          } else {
            ctx.fillStyle = '#334155';
            ctx.font = '13px sans-serif';
          }
          
          const text = cell || '';
          ctx.fillText(text.substring(0, 16), x + 10, y + 22);
        });
      });
      const png = canvas.toDataURL('image/png');
      downloadFileBlob(png, `csv-grid-${Date.now()}.png`, 'image/png');
    };
  }

  document.getElementById('csvInjectBtn').onclick = () => {
    let md = '| ' + csvMatrix[0].join(' | ') + ' |\n';
    md += '| ' + csvMatrix[0].map(() => '---').join(' | ') + ' |\n';
    for (let i = 1; i < csvMatrix.length; i++) {
      md += '| ' + csvMatrix[i].join(' | ') + ' |\n';
    }
    
    DOM.chatInput.value += (DOM.chatInput.value ? '\n\n' : '') + md;
    DOM.chatInput.focus();
    DOM.chatInput.style.height = DOM.chatInput.scrollHeight + 'px';
    DOM.sendBtn.disabled = false;
    
    document.getElementById('viewChatsBtn').click();
  };
}

function renderCsvGrid() {
  const table = document.getElementById('csvGridTable');
  if (!table) return;
  table.innerHTML = '';
  
  csvMatrix.forEach((row, rIdx) => {
    const tr = document.createElement('tr');
    
    row.forEach((cell, cIdx) => {
      const cellEl = document.createElement(rIdx === 0 ? 'th' : 'td');
      const input = document.createElement('input');
      input.type = 'text';
      input.value = cell;
      
      input.oninput = (e) => {
        csvMatrix[rIdx][cIdx] = e.target.value;
      };
      
      cellEl.appendChild(input);
      tr.appendChild(cellEl);
    });
    
    table.appendChild(tr);
  });
}

/* --- Toolkit 3: Document Writer --- */
function initDocWriter() {
  const paper = document.getElementById('docContent');
  const titleInput = document.getElementById('docTitle');
  const copyBtn = document.getElementById('docCopyBtn');
  const downloadBtn = document.getElementById('docDownloadBtn');
  const printBtn = document.getElementById('docPrintBtn');

  if (copyBtn) {
    copyBtn.onclick = () => {
      navigator.clipboard.writeText(paper.value);
      copyBtn.textContent = 'Copied!';
      setTimeout(() => copyBtn.textContent = 'Copy to Clipboard', 2000);
    };
  }

  if (downloadBtn) {
    downloadBtn.onclick = () => {
      const blob = new Blob([paper.value], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${titleInput.value.replace(/\s+/g, '-').toLowerCase()}-${Date.now()}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    };
  }

  const editModeBtn = document.getElementById('docToggleEditBtn');
  const previewModeBtn = document.getElementById('docTogglePreviewBtn');
  const previewDiv = document.getElementById('docPreview');

  if (editModeBtn && previewModeBtn && previewDiv) {
    editModeBtn.onclick = () => {
      paper.style.display = 'block';
      previewDiv.style.display = 'none';
      editModeBtn.style.fontWeight = 'bold';
      editModeBtn.style.background = 'rgba(255, 255, 255, 0.15)';
      previewModeBtn.style.fontWeight = 'normal';
      previewModeBtn.style.background = 'rgba(255, 255, 255, 0.06)';
    };
    
    previewModeBtn.onclick = () => {
      const htmlContent = window.marked ? window.marked.parse(paper.value || "*No content entered yet.*") : paper.value;
      const title = titleInput ? titleInput.value : 'Untitled Document';
      previewDiv.innerHTML = `<h1>${escapeHtml(title)}</h1>${htmlContent}`;
      
      paper.style.display = 'none';
      previewDiv.style.display = 'block';
      previewModeBtn.style.fontWeight = 'bold';
      previewModeBtn.style.background = 'rgba(255, 255, 255, 0.15)';
      editModeBtn.style.fontWeight = 'normal';
      editModeBtn.style.background = 'rgba(255, 255, 255, 0.06)';
    };
  }

  if (printBtn) {
    printBtn.onclick = () => {
      if (previewModeBtn) {
        previewModeBtn.click();
      }
      setTimeout(() => {
        window.print();
      }, 100);
    };
  }

  const docPngBtn = document.getElementById('docExportPngBtn');
  if (docPngBtn) {
    docPngBtn.onclick = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 800;
      canvas.height = 1100;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      const docTitle = titleInput.value || 'Untitled Document';
      
      // Draw Title Header
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 26px "Outfit", sans-serif';
      ctx.fillText(docTitle, 60, 80);
      
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(60, 105);
      ctx.lineTo(740, 105);
      ctx.stroke();
      
      function wrapText(context, text, tx, ty, maxW, lineH) {
        const words = text.split(' ');
        let line = '';
        for (let n = 0; n < words.length; n++) {
          let testLine = line + words[n] + ' ';
          let metrics = context.measureText(testLine);
          let testWidth = metrics.width;
          if (testWidth > maxW && n > 0) {
            context.fillText(line, tx, ty);
            line = words[n] + ' ';
            ty += lineH;
          } else {
            line = testLine;
          }
        }
        context.fillText(line, tx, ty);
        return ty;
      }
      
      const lines = paper.value.split('\n');
      let y = 150;
      const maxWidth = 680;
      const x = 60;
      
      for (let i = 0; i < lines.length; i++) {
        let line = lines[i].trim();
        if (y > 1020) break;
        
        if (line === '') {
          y += 12;
          continue;
        }
        
        // H1 Heading
        if (line.startsWith('# ')) {
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 22px "Outfit", sans-serif';
          let text = line.substring(2).replace(/\*\*/g, '').replace(/\*/g, '');
          ctx.fillText(text, x, y);
          y += 32;
        }
        // H2 Heading
        else if (line.startsWith('## ')) {
          ctx.fillStyle = '#1e293b';
          ctx.font = 'bold 18px "Outfit", sans-serif';
          let text = line.substring(3).replace(/\*\*/g, '').replace(/\*/g, '');
          ctx.fillText(text, x, y);
          y += 28;
        }
        // H3 Heading
        else if (line.startsWith('### ')) {
          ctx.fillStyle = '#334155';
          ctx.font = 'bold 16px "Outfit", sans-serif';
          let text = line.substring(4).replace(/\*\*/g, '').replace(/\*/g, '');
          ctx.fillText(text, x, y);
          y += 26;
        }
        // Bullet List Item
        else if (line.startsWith('- ') || line.startsWith('* ')) {
          ctx.fillStyle = '#334155';
          ctx.font = '15px Georgia, serif';
          
          ctx.beginPath();
          ctx.arc(x + 10, y - 5, 3.5, 0, Math.PI * 2);
          ctx.fill();
          
          let text = line.substring(2).replace(/\*\*/g, '').replace(/\*/g, '');
          y = wrapText(ctx, text, x + 25, y, maxWidth - 25, 22);
          y += 22;
        }
        // Numbered List Item
        else if (/^\d+\.\s/.test(line)) {
          ctx.fillStyle = '#334155';
          ctx.font = '15px Georgia, serif';
          
          const match = line.match(/^(\d+\.\s)/);
          const prefix = match[1];
          const text = line.substring(prefix.length).replace(/\*\*/g, '').replace(/\*/g, '');
          
          ctx.fillText(prefix, x, y);
          y = wrapText(ctx, text, x + 25, y, maxWidth - 25, 22);
          y += 22;
        }
        // Normal paragraph
        else {
          ctx.fillStyle = '#334155';
          ctx.font = '15px Georgia, serif';
          let text = line.replace(/\*\*/g, '').replace(/\*/g, '');
          y = wrapText(ctx, text, x, y, maxWidth, 22);
          y += 24;
        }
      }
      
      const png = canvas.toDataURL('image/png');
      downloadFileBlob(png, `${docTitle.replace(/\s+/g, '-').toLowerCase()}-${Date.now()}.png`, 'image/png');
    };
  }

  // Format triggers on selection
  document.querySelectorAll('.doc-format-btn').forEach(btn => {
    if (btn.id === 'docToggleEditBtn' || btn.id === 'docTogglePreviewBtn') return;
    btn.onclick = () => {
      // Force back to edit mode first
      if (editModeBtn) editModeBtn.click();
      
      const tag = btn.getAttribute('data-tag');
      const start = paper.selectionStart;
      const end = paper.selectionEnd;
      const text = paper.value;
      const selected = text.substring(start, end);
      
      let formatted = '';
      if (tag === 'b') formatted = `**${selected || 'bold text'}**`;
      else if (tag === 'i') formatted = `*${selected || 'italic text'}*`;
      else if (tag === 'code') formatted = `\`\`\`\n${selected || 'code snippet'}\n\`\`\``;
      else if (tag === 'h1') formatted = `# ${selected || 'Heading 1'}`;
      else if (tag === 'h2') formatted = `## ${selected || 'Heading 2'}`;
      else if (tag === 'ul') formatted = `- ${selected || 'list item'}`;
      
      paper.value = text.substring(0, start) + formatted + text.substring(end);
      paper.focus();
    };
  });
}

/* --- Toolkit 4: Code Sandbox --- */
function initCodeSandbox() {
  const tabs = document.querySelectorAll('.sandbox-editors .sandbox-tabs button');
  const textareas = document.querySelectorAll('.code-textarea');
  const runBtn = document.getElementById('sandboxRunBtn');
  const resetBtn = document.getElementById('sandboxResetBtn');
  const themeBtn = document.getElementById('toggleSandboxTheme');
  const iframe = document.getElementById('sandboxIframe');

  tabs.forEach(tab => {
    tab.onclick = () => {
      tabs.forEach(t => t.classList.remove('sandbox-tab-active'));
      tab.classList.add('sandbox-tab-active');
      
      const lang = tab.getAttribute('data-lang');
      textareas.forEach(ta => {
        ta.classList.remove('active');
        if (ta.id === `sandbox${lang.charAt(0).toUpperCase() + lang.slice(1)}`) {
          ta.classList.add('active');
        }
      });
    };
  });

  if (runBtn && iframe) {
    runBtn.onclick = () => {
      const html = document.getElementById('sandboxHtml').value;
      const css = `<style>${document.getElementById('sandboxCss').value}</style>`;
      const js = `<script>
        console.log = function(...args) {
          parent.postMessage({type: 'console', log: args.join(' ')}, '*');
        };
        try {
          ${document.getElementById('sandboxJs').value}
        } catch(err) {
          console.log('Error: ' + err.message);
        }
      <\/script>`;
      
      iframe.srcdoc = `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            ${css}
          </head>
          <body>
            ${html}
            ${js}
          </body>
        </html>
      `;
    };
  }

  if (resetBtn) {
    resetBtn.onclick = () => {
      document.getElementById('sandboxHtml').value = '';
      document.getElementById('sandboxCss').value = '';
      document.getElementById('sandboxJs').value = '';
      if (iframe) iframe.srcdoc = '';
    };
  }

  if (themeBtn && iframe) {
    themeBtn.onclick = () => {
      iframe.classList.toggle('dark-preview');
    };
  }

  // Sandbox Export dropdown setup
  const exportBtn = document.getElementById('sandboxExportBtn');
  const exportMenu = document.getElementById('sandboxExportMenu');
  
  if (exportBtn && exportMenu) {
    exportBtn.onclick = (e) => {
      e.stopPropagation();
      exportMenu.style.display = exportMenu.style.display === 'none' ? 'block' : 'none';
    };
    
    document.addEventListener('click', () => {
      exportMenu.style.display = 'none';
    });
  }
  
  // Single export triggers
  const expHtml = document.getElementById('exportSingleHtml');
  const expCss = document.getElementById('exportSingleCss');
  const expJs = document.getElementById('exportSingleJs');
  const expZip = document.getElementById('exportZipBtn');
  
  if (expHtml) {
    expHtml.onclick = (e) => {
      e.preventDefault();
      const val = document.getElementById('sandboxHtml').value;
      downloadFileBlob(val, "index.html", "text/html");
    };
  }
  if (expCss) {
    expCss.onclick = (e) => {
      e.preventDefault();
      const val = document.getElementById('sandboxCss').value;
      downloadFileBlob(val, "style.css", "text/css");
    };
  }
  if (expJs) {
    expJs.onclick = (e) => {
      e.preventDefault();
      const val = document.getElementById('sandboxJs').value;
      downloadFileBlob(val, "script.js", "application/javascript");
    };
  }
  if (expZip) {
    expZip.onclick = (e) => {
      e.preventDefault();
      if (typeof window.JSZip === 'undefined') {
        alert("JSZip library has not loaded yet. Please wait a moment or check your connection.");
        return;
      }
      try {
        const zip = new window.JSZip();
        zip.file("index.html", document.getElementById('sandboxHtml').value);
        zip.file("style.css", document.getElementById('sandboxCss').value);
        zip.file("script.js", document.getElementById('sandboxJs').value);
        zip.generateAsync({ type: "blob" }).then(function(content) {
          downloadFileBlob(content, "sandbox-project.zip", "application/zip");
        });
      } catch (err) {
        console.error(err);
        alert("Failed to build ZIP file: " + err.message);
      }
    };
  }

  const expPng = document.getElementById('sandboxExportPngBtn');
  if (expPng) {
    expPng.onclick = (e) => {
      e.preventDefault();
      
      const canvas = document.createElement('canvas');
      canvas.width = 800;
      canvas.height = 520;
      const ctx = canvas.getContext('2d');
      
      const grad = ctx.createLinearGradient(0, 0, 800, 520);
      grad.addColorStop(0, '#c084fc');
      grad.addColorStop(0.5, '#6366f1');
      grad.addColorStop(1, '#3b82f6');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
      ctx.shadowBlur = 30;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 15;
      
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(80, 50, 640, 420, 12);
      ctx.fill();
      
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(115, 80, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath(); ctx.arc(135, 80, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath(); ctx.arc(155, 80, 6, 0, Math.PI * 2); ctx.fill();
      
      const activeTabBtn = document.querySelector('.sandbox-editors .sandbox-tabs button.sandbox-tab-active');
      const activeTab = activeTabBtn ? activeTabBtn.textContent.trim().toLowerCase() : 'html';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 13px monospace';
      ctx.fillText(`// sandbox-code.${activeTab}`, 185, 84);
      
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(80, 105);
      ctx.lineTo(720, 105);
      ctx.stroke();
      
      let textareaId = 'sandboxHtml';
      if (activeTab === 'css') textareaId = 'sandboxCss';
      else if (activeTab === 'js') textareaId = 'sandboxJs';
      
      const codeText = document.getElementById(textareaId).value || '';
      const lines = codeText.split('\n');
      
      ctx.fillStyle = '#f8fafc';
      ctx.font = '14px monospace';
      let y = 140;
      
      lines.slice(0, 14).forEach((line, index) => {
        ctx.fillStyle = '#475569';
        ctx.fillText(String(index + 1).padStart(2, ' '), 105, y);
        
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(line.substring(0, 62), 140, y);
        y += 22;
      });
      
      const png = canvas.toDataURL('image/png');
      downloadFileBlob(png, `code-snippet-${Date.now()}.png`, 'image/png');
    };
  }
}

/* --- Toolkit 5: Flowchart Maker --- */
let flowchartInitDone = false;

function initFlowchartMaker() {
  if (flowchartInitDone) return;
  flowchartInitDone = true;
  
  const renderBtn = document.getElementById('renderMermaidBtn');
  const downloadBtn = document.getElementById('downloadMermaidSvgBtn');
  
  if (renderBtn) {
    renderBtn.onclick = renderMermaidDiagram;
  }
  
  if (downloadBtn) {
    downloadBtn.onclick = () => {
      const outputEl = document.getElementById('mermaidRenderOutput');
      const svgEl = outputEl.querySelector('svg');
      if (!svgEl) {
        alert("No rendered diagram to export.");
        return;
      }
      
      const svgData = new XMLSerializer().serializeToString(svgEl);
      const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
      const svgUrl = URL.createObjectURL(svgBlob);
      const downloadLink = document.createElement("a");
      downloadLink.href = svgUrl;
      downloadLink.download = "flowchart-diagram.svg";
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);
      URL.revokeObjectURL(svgUrl);
    };
  }

  const downloadPngBtn = document.getElementById('downloadMermaidPngBtn');
  if (downloadPngBtn) {
    downloadPngBtn.onclick = () => {
      const outputEl = document.getElementById('mermaidRenderOutput');
      const svgEl = outputEl.querySelector('svg');
      if (!svgEl) {
        alert("No rendered diagram to export.");
        return;
      }
      
      const svgData = new XMLSerializer().serializeToString(svgEl);
      const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
      const URL = window.URL || window.webkitURL || window;
      const blobURL = URL.createObjectURL(svgBlob);
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = svgEl.clientWidth || 800;
        canvas.height = svgEl.clientHeight || 600;
        const context = canvas.getContext('2d');
        context.fillStyle = '#0f172a';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0);
        const png = canvas.toDataURL('image/png');
        downloadFileBlob(png, `flowchart-${Date.now()}.png`, 'image/png');
        URL.revokeObjectURL(blobURL);
      };
      image.src = blobURL;
    };
  }

  
  // Initialize diagram once if library is loaded
  if (window.mermaid) {
    window.mermaid.initialize({
      startOnLoad: false,
      theme: 'dark',
      securityLevel: 'loose'
    });
  }
  setTimeout(renderMermaidDiagram, 100);
}

async function renderMermaidDiagram() {
  const source = document.getElementById('mermaidSource').value.trim();
  const outputEl = document.getElementById('mermaidRenderOutput');
  if (!source) {
    outputEl.innerHTML = '<span style="color:var(--text-muted);">No diagram source to render</span>';
    return;
  }
  
  if (!window.mermaid) {
    outputEl.innerHTML = '<span style="color:var(--text-danger);">Mermaid.js library is not loaded</span>';
    return;
  }
  
  try {
    outputEl.innerHTML = '<div style="font-size:13px; color:var(--text-muted);">Rendering diagram...</div>';
    const uniqueId = 'mermaid-' + Date.now();
    const { svg } = await window.mermaid.render(uniqueId, source);
    outputEl.innerHTML = svg;
  } catch (err) {
    console.error(err);
    outputEl.innerHTML = `<div style="color:var(--text-danger); font-size:12px; text-align:left; background:rgba(239, 68, 68, 0.1); padding:12px; border-radius:6px; border:1px solid rgba(239, 68, 68, 0.2);">
      <strong>Mermaid Syntax Error:</strong><br>
      <pre style="margin-top:6px; white-space:pre-wrap; font-family:monospace; font-size:11px; color:#fca5a5;">${escapeHtml(err.message || "Invalid diagram structure")}</pre>
    </div>`;
  }
}

/* --- Toolkit 6: JSON & YAML Converter --- */
let jsonInitDone = false;

function initJsonConverter() {
  if (jsonInitDone) return;
  jsonInitDone = true;
  
  const prettifyBtn = document.getElementById('jsonPrettifyBtn');
  const minifyBtn = document.getElementById('jsonMinifyBtn');
  const toYamlBtn = document.getElementById('jsonToYamlBtn');
  const toJsonBtn = document.getElementById('yamlToJsonBtn');
  const inputTa = document.getElementById('jsonInputText');
  const statusAlert = document.getElementById('jsonStatusAlert');
  
  function showAlert(msg, isError) {
    if (statusAlert) {
      statusAlert.style.display = 'block';
      statusAlert.style.background = isError ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)';
      statusAlert.style.color = isError ? '#fca5a5' : '#a7f3d0';
      statusAlert.style.border = `1px solid ${isError ? 'rgba(239, 68, 68, 0.3)' : 'rgba(16, 185, 129, 0.3)'}`;
      statusAlert.textContent = msg;
    }
  }
  
  function hideAlert() {
    if (statusAlert) statusAlert.style.display = 'none';
  }
  
  if (prettifyBtn) {
    prettifyBtn.onclick = () => {
      hideAlert();
      const val = inputTa.value.trim();
      if (!val) return;
      try {
        const obj = JSON.parse(val);
        inputTa.value = JSON.stringify(obj, null, 2);
        showAlert("JSON Prettified successfully!", false);
      } catch (err) {
        showAlert("Invalid JSON: " + err.message, true);
      }
    };
  }
  
  if (minifyBtn) {
    minifyBtn.onclick = () => {
      hideAlert();
      const val = inputTa.value.trim();
      if (!val) return;
      try {
        const obj = JSON.parse(val);
        inputTa.value = JSON.stringify(obj);
        showAlert("JSON Minified successfully!", false);
      } catch (err) {
        showAlert("Invalid JSON: " + err.message, true);
      }
    };
  }
  
  if (toYamlBtn) {
    toYamlBtn.onclick = () => {
      hideAlert();
      const val = inputTa.value.trim();
      if (!val) return;
      try {
        const obj = JSON.parse(val);
        inputTa.value = jsonToYaml(obj);
        showAlert("Converted JSON to YAML successfully!", false);
      } catch (err) {
        showAlert("Error converting to YAML: " + err.message, true);
      }
    };
  }
  
  if (toJsonBtn) {
    toJsonBtn.onclick = () => {
      hideAlert();
      const val = inputTa.value.trim();
      if (!val) return;
      try {
        let obj;
        try {
          obj = JSON.parse(val);
        } catch (e) {
          obj = yamlToJson(val);
        }
        inputTa.value = JSON.stringify(obj, null, 2);
        showAlert("Converted YAML/Object to JSON successfully!", false);
      } catch (err) {
        showAlert("Error converting to JSON: " + err.message, true);
      }
    };
  }

}

function jsonToYaml(obj) {
  function format(val, indent = 0) {
    const spacing = " ".repeat(indent);
    if (val === null) return "null";
    if (typeof val === 'undefined') return "";
    if (typeof val === 'string') return `"${val.replace(/"/g, '\\"')}"`;
    if (typeof val === 'number' || typeof val === 'boolean') return val.toString();
    
    if (Array.isArray(val)) {
      if (val.length === 0) return "[]";
      let res = "";
      val.forEach(item => {
        if (typeof item === 'object' && item !== null) {
          res += `\n${spacing}- ` + format(item, indent + 2).trimStart();
        } else {
          res += `\n${spacing}- ${format(item, indent + 2)}`;
        }
      });
      return res;
    }
    
    if (typeof val === 'object') {
      let res = "";
      Object.keys(val).forEach(key => {
        const value = val[key];
        if (typeof value === 'object' && value !== null) {
          res += `\n${spacing}${key}:` + format(value, indent + 2);
        } else {
          res += `\n${spacing}${key}: ${format(value, indent + 2)}`;
        }
      });
      return res;
    }
    return val.toString();
  }
  return format(obj, 0).trim();
}

function yamlToJson(yamlStr) {
  const lines = yamlStr.split('\n');
  const result = {};
  
  try {
    lines.forEach(line => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      if (trimmed.startsWith('-')) {
        throw new Error("Complex YAML arrays/nesting require database schema conversion. Ask JSON Assistant to convert this for you!");
      }
      
      const colonIdx = trimmed.indexOf(':');
      if (colonIdx === -1) return;
      
      const key = trimmed.substring(0, colonIdx).trim();
      let val = trimmed.substring(colonIdx + 1).trim();
      
      if (val.startsWith('"') && val.endsWith('"')) val = val.substring(1, val.length - 1);
      else if (val.startsWith("'") && val.endsWith("'")) val = val.substring(1, val.length - 1);
      
      if (val === 'true') val = true;
      else if (val === 'false') val = false;
      else if (val === 'null') val = null;
      else if (!isNaN(val) && val !== '') val = Number(val);
      
      result[key] = val;
    });
    return result;
  } catch (err) {
    throw new Error(err.message || "Failed to parse YAML.");
  }
}

/* --- Toolkit 7: Regex Tester & Builder --- */
let regexInitDone = false;

function initRegexTester() {
  if (regexInitDone) return;
  regexInitDone = true;
  
  const testBtn = document.getElementById('runRegexBtn');
  const exportMatchesBtn = document.getElementById('exportRegexMatchesBtn');
  const exportCodeBtn = document.getElementById('exportRegexCodeBtn');
  const patternInput = document.getElementById('regexPattern');
  const subjectInput = document.getElementById('regexSubjectText');
  const outputEl = document.getElementById('regexMatchOutput');
  
  if (testBtn) {
    testBtn.onclick = () => {
      const pattern = patternInput.value;
      const subject = subjectInput.value;
      if (!pattern) {
        outputEl.innerHTML = '<span style="color:var(--text-muted);">Please enter a regex pattern.</span>';
        return;
      }
      
      const g = document.getElementById('regexFlagG').checked ? 'g' : '';
      const i = document.getElementById('regexFlagI').checked ? 'i' : '';
      const m = document.getElementById('regexFlagM').checked ? 'm' : '';
      const flags = g + i + m;
      
      try {
        const regex = new RegExp(pattern, flags);
        const matches = [];
        let match;
        
        if (flags.includes('g')) {
          while ((match = regex.exec(subject)) !== null) {
            matches.push(match);
            if (match.index === regex.lastIndex) regex.lastIndex++;
          }
        } else {
          match = regex.exec(subject);
          if (match) matches.push(match);
        }
        
        if (matches.length === 0) {
          outputEl.innerHTML = '<span style="color:#ef4444;">No matches found.</span>';
          return;
        }
        
        let html = `<div style="font-weight:600; color:#10b981; margin-bottom:8px;">Found ${matches.length} matches:</div>`;
        matches.forEach((m, index) => {
          html += `<div style="margin-bottom:12px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.05); padding:8px; border-radius:6px;">
            <strong>Match #${index + 1}:</strong> <span style="background:rgba(16,185,129,0.2); color:#a7f3d0; padding:2px 6px; border-radius:3px; font-family:monospace;">"${escapeHtml(m[0])}"</span><br>
            <span style="font-size:11px; color:var(--text-muted);">Index: ${m.index} to ${m.index + m[0].length}</span>`;
          if (m.length > 1) {
            html += `<div style="margin-top:6px; font-size:11px; padding-left:12px; border-left:2px solid #8b5cf6;">
              <strong>Capture Groups:</strong>`;
            for (let gIdx = 1; gIdx < m.length; gIdx++) {
              html += `<br>Group #${gIdx}: "${escapeHtml(m[gIdx] || '')}"`;
            }
            html += `</div>`;
          }
          html += `</div>`;
        });
        outputEl.innerHTML = html;
        
      } catch (err) {
        outputEl.innerHTML = `<span style="color:#ef4444;">Regex Error: ${escapeHtml(err.message)}</span>`;
      }
    };
  }
  
  if (exportMatchesBtn) {
    exportMatchesBtn.onclick = () => {
      const pattern = patternInput.value;
      const subject = subjectInput.value;
      if (!pattern) return;
      const g = document.getElementById('regexFlagG').checked ? 'g' : '';
      const i = document.getElementById('regexFlagI').checked ? 'i' : '';
      const m = document.getElementById('regexFlagM').checked ? 'm' : '';
      const flags = g + i + m;
      
      try {
        const regex = new RegExp(pattern, flags);
        const results = [];
        let match;
        if (flags.includes('g')) {
          while ((match = regex.exec(subject)) !== null) {
            results.push({
              match: match[0],
              index: match.index,
              groups: match.slice(1)
            });
            if (match.index === regex.lastIndex) regex.lastIndex++;
          }
        } else {
          match = regex.exec(subject);
          if (match) {
            results.push({
              match: match[0],
              index: match.index,
              groups: match.slice(1)
            });
          }
        }
        
        const dataStr = JSON.stringify({ pattern, flags, matches: results }, null, 2);
        downloadFileBlob(dataStr, `regex-matches-${Date.now()}.json`, "application/json");
      } catch (err) {
        alert("Error exporting matches: " + err.message);
      }
    };
  }
  
  if (exportCodeBtn) {
    exportCodeBtn.onclick = () => {
      const pattern = patternInput.value;
      if (!pattern) return;
      const g = document.getElementById('regexFlagG').checked ? 'g' : '';
      const i = document.getElementById('regexFlagI').checked ? 'i' : '';
      const m = document.getElementById('regexFlagM').checked ? 'm' : '';
      const flags = g + i + m;
      
      const jsCode = `// Autogenerated Regex Code Snippet
const pattern = /${pattern.replace(/\//g, '\\/')}/${flags};
const text = "Your subject text here";
let match;
while ((match = pattern.exec(text)) !== null) {
  console.log(\`Found match "\${match[0]}" at index \${match.index}\`);
}`;
      downloadFileBlob(jsCode, `regex-snippet-${Date.now()}.js`, "application/javascript");
    };
  }

}

/* --- Toolkit 8: Base64 & DataURI Converter --- */
let base64InitDone = false;
let uploadedBase64Data = '';
let uploadedFileName = '';
let uploadedFileType = '';

function initBase64Converter() {
  if (base64InitDone) return;
  base64InitDone = true;
  
  const fileInput = document.getElementById('base64FileInput');
  const fileStatus = document.getElementById('base64FileStatus');
  const textarea = document.getElementById('base64Textarea');
  
  const encodeBtn = document.getElementById('base64EncodeTextBtn');
  const decodeBtn = document.getElementById('base64DecodeTextBtn');
  const downloadBtn = document.getElementById('base64DownloadFileBtn');
  const copyUriBtn = document.getElementById('base64CopyUriBtn');
  
  if (fileInput) {
    fileInput.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      
      uploadedFileName = file.name;
      uploadedFileType = file.type || 'application/octet-stream';
      fileStatus.textContent = `${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
      
      const reader = new FileReader();
      reader.onload = (evt) => {
        uploadedBase64Data = evt.target.result;
        textarea.value = uploadedBase64Data;
      };
      reader.readAsDataURL(file);
    };
  }
  
  if (encodeBtn) {
    encodeBtn.onclick = () => {
      const text = textarea.value.trim();
      if (!text) return;
      try {
        const encoded = btoa(unescape(encodeURIComponent(text)));
        textarea.value = encoded;
        uploadedBase64Data = `data:text/plain;base64,${encoded}`;
        uploadedFileName = "encoded-text.txt";
        uploadedFileType = "text/plain";
      } catch (err) {
        alert("Encoding failed: " + err.message);
      }
    };
  }
  
  if (decodeBtn) {
    decodeBtn.onclick = () => {
      const raw = textarea.value.trim();
      if (!raw) return;
      
      let cleanBase64 = raw;
      if (raw.includes(';base64,')) {
        cleanBase64 = raw.split(';base64,')[1];
      }
      
      try {
        const decoded = decodeURIComponent(escape(atob(cleanBase64)));
        textarea.value = decoded;
      } catch (err) {
        alert("Decoding failed. The content might be binary data. Use 'Download Decoded File' to export it instead!");
      }
    };
  }
  
  if (downloadBtn) {
    downloadBtn.onclick = () => {
      const raw = textarea.value.trim();
      if (!raw) return;
      
      let cleanBase64 = raw;
      let type = uploadedFileType || 'application/octet-stream';
      let name = uploadedFileName || 'decoded-file.bin';
      
      if (raw.startsWith('data:')) {
        const parts = raw.split(';base64,');
        type = parts[0].substring(5);
        cleanBase64 = parts[1];
      }
      
      try {
        const byteCharacters = atob(cleanBase64);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type: type });
        downloadFileBlob(blob, name, type);
      } catch (err) {
        alert("Failed to reconstruct binary file: " + err.message);
      }
    };
  }
  
  if (copyUriBtn) {
    copyUriBtn.onclick = () => {
      const raw = textarea.value.trim();
      if (!raw) return;
      let val = raw;
      if (!raw.startsWith('data:')) {
        val = `data:text/plain;base64,${raw}`;
      }
      navigator.clipboard.writeText(val);
      copyUriBtn.textContent = 'Copied!';
      setTimeout(() => copyUriBtn.textContent = 'Copy as DataURI', 2000);
    };
  }

}

/* --- Toolkit 9: CBT Reflection Journal --- */
let cbtLogs = [];
let cbtInitDone = false;

function initCbtJournal() {
  if (cbtInitDone) return;
  cbtInitDone = true;
  
  const saved = localStorage.getItem('nara_gemini_cbt_logs');
  if (saved) {
    cbtLogs = JSON.parse(saved);
  }
  
  const slider = document.getElementById('cbtMoodSlider');
  const sliderVal = document.getElementById('cbtMoodValue');
  const addBtn = document.getElementById('cbtAddLogBtn');
  const clearBtn = document.getElementById('cbtClearBtn');
  const expJson = document.getElementById('cbtExportJsonBtn');
  const expPng = document.getElementById('cbtExportPngBtn');
  
  if (slider && sliderVal) {
    slider.oninput = (e) => {
      sliderVal.textContent = e.target.value;
    };
  }
  
  if (addBtn) {
    addBtn.onclick = () => {
      const situation = document.getElementById('cbtSituationText').value.trim();
      const reframed = document.getElementById('cbtReframedText').value.trim();
      const mood = slider ? slider.value : '5';
      
      if (!situation || !reframed) {
        alert("Please fill in both the Automatic Thought and Rational Reframed Thought textareas.");
        return;
      }
      
      const distortions = [];
      document.querySelectorAll('.distortion-cb:checked').forEach(cb => {
        distortions.push(cb.value);
        cb.checked = false;
      });
      
      const entry = {
        id: Date.now(),
        mood,
        distortions: distortions.join(', ') || 'None identified',
        situation,
        reframed,
        timestamp: new Date().toLocaleString()
      };
      
      cbtLogs.push(entry);
      localStorage.setItem('nara_gemini_cbt_logs', JSON.stringify(cbtLogs));
      
      document.getElementById('cbtSituationText').value = '';
      document.getElementById('cbtReframedText').value = '';
      if (slider) {
        slider.value = 5;
        sliderVal.textContent = 5;
      }
      
      renderCbtTable();
      alert("Successfully added new CBT thought record!");
    };
  }
  
  if (clearBtn) {
    clearBtn.onclick = () => {
      if (confirm("Clear all CBT reflection journal logs? This cannot be undone.")) {
        cbtLogs = [];
        localStorage.removeItem('nara_gemini_cbt_logs');
        renderCbtTable();
        alert("CBT logs reset successfully!");
      }
    };
  }
  
  if (expJson) {
    expJson.onclick = () => {
      const blob = new Blob([JSON.stringify(cbtLogs, null, 2)], { type: 'application/json' });
      downloadFileBlob(blob, `cbt-thought-logs-${Date.now()}.json`, 'application/json');
    };
  }
  
  if (expPng) {
    expPng.onclick = () => {
      if (cbtLogs.length === 0) {
        alert("No CBT logs to export.");
        return;
      }
      
      const canvas = document.createElement('canvas');
      canvas.width = 800;
      canvas.height = 100 + (cbtLogs.length * 80);
      const ctx = canvas.getContext('2d');
      
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText("CBT Reflection Journal Log", 40, 50);
      
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(40, 70);
      ctx.lineTo(760, 70);
      ctx.stroke();
      
      let y = 110;
      cbtLogs.forEach((log) => {
        ctx.fillStyle = '#8b5cf6';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`Mood: ${log.mood}/10 | Distortions: ${log.distortions}`, 40, y);
        
        ctx.fillStyle = '#334155';
        ctx.font = 'italic 12px sans-serif';
        ctx.fillText(`Thought: ${log.situation.substring(0, 80)}`, 40, y + 20);
        
        ctx.fillStyle = '#10b981';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`Reframed: ${log.reframed.substring(0, 80)}`, 40, y + 40);
        
        ctx.strokeStyle = '#f1f5f9';
        ctx.beginPath();
        ctx.moveTo(40, y + 55);
        ctx.lineTo(760, y + 55);
        ctx.stroke();
        
        y += 80;
      });
      
      const png = canvas.toDataURL('image/png');
      downloadFileBlob(png, `cbt-logs-snapshot-${Date.now()}.png`, 'image/png');
    };
  }
  
  renderCbtTable();
}

function renderCbtTable() {
  const tbody = document.getElementById('cbtLogBody');
  if (!tbody) return;
  tbody.innerHTML = '';
  
  if (cbtLogs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="padding:16px; text-align:center; color:var(--text-muted);">No entries recorded yet. Complete the form above to add one.</td></tr>`;
    return;
  }
  
  cbtLogs.forEach((log) => {
    const tr = document.createElement('tr');
    tr.style.borderBottom = '1px solid var(--border-color)';
    
    tr.innerHTML = `
      <td style="padding:10px; font-weight:bold; color:var(--color-primary);">${log.mood}/10</td>
      <td style="padding:10px; color:var(--text-dark);">${escapeHtml(log.distortions)}</td>
      <td style="padding:10px; color:var(--text-dark); max-width:200px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(log.situation)}">${escapeHtml(log.situation)}</td>
      <td style="padding:10px; color:#10b981; max-width:200px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(log.reframed)}">${escapeHtml(log.reframed)}</td>
      <td style="padding:10px;">
        <button class="delete-cbt-btn text-danger" style="background:transparent; border:none; cursor:pointer;" title="Delete entry">
          <span class="material-symbols-outlined font-size-16">delete</span>
        </button>
      </td>
    `;
    
    tr.querySelector('.delete-cbt-btn').onclick = () => {
      cbtLogs = cbtLogs.filter(l => l.id !== log.id);
      localStorage.setItem('nara_gemini_cbt_logs', JSON.stringify(cbtLogs));
      renderCbtTable();
    };
    
    tbody.appendChild(tr);
  });
}

/* --- Toolkit 10: Color Palette & CSS Swatches --- */
let currentPaletteShades = [];
let colorInitDone = false;

function initColorPalette() {
  if (colorInitDone) return;
  colorInitDone = true;
  
  const picker = document.getElementById('colorBaseInput');
  const hexText = document.getElementById('colorHexText');
  const genBtn = document.getElementById('colorGenerateBtn');
  const expCss = document.getElementById('colorExportCssBtn');
  const expTw = document.getElementById('colorExportTailwindBtn');
  const expPng = document.getElementById('colorExportPngBtn');
  
  if (picker && hexText) {
    picker.oninput = (e) => {
      hexText.value = e.target.value;
      generatePaletteScale(e.target.value);
    };
    
    hexText.onchange = (e) => {
      let val = e.target.value.trim();
      if (!val.startsWith('#')) val = '#' + val;
      if (/^#[0-9A-F]{6}$/i.test(val)) {
        picker.value = val;
        generatePaletteScale(val);
      } else {
        alert("Invalid Hex color format. Use #RRGGBB");
      }
    };
  }
  
  if (genBtn) {
    genBtn.onclick = () => {
      generatePaletteScale(picker.value);
    };
  }
  
  if (expCss) {
    expCss.onclick = () => {
      let css = `:root {\n  --color-brand-base: ${picker.value};\n`;
      currentPaletteShades.forEach(s => {
        css += `  --color-brand-${s.tier}: ${s.hex};\n`;
      });
      css += `}\n`;
      const blob = new Blob([css], { type: 'text/css' });
      downloadFileBlob(blob, `variables-${Date.now()}.css`, 'text/css');
    };
  }
  
  if (expTw) {
    expTw.onclick = () => {
      let tw = `module.exports = {\n  theme: {\n    extend: {\n      colors: {\n        brand: {\n          DEFAULT: '${picker.value}',\n`;
      currentPaletteShades.forEach(s => {
        tw += `          '${s.tier}': '${s.hex}',\n`;
      });
      tw += `        }\n      }\n    }\n  }\n};\n`;
      const blob = new Blob([tw], { type: 'application/javascript' });
      downloadFileBlob(blob, `tailwind-config-${Date.now()}.js`, 'application/javascript');
    };
  }
  
  if (expPng) {
    expPng.onclick = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 600;
      canvas.height = 360;
      const ctx = canvas.getContext('2d');
      
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText("Color Swatches Palette", 30, 40);
      
      ctx.fillStyle = '#94a3b8';
      ctx.font = '12px monospace';
      ctx.fillText(`Base Brand Color: ${picker.value}`, 30, 60);
      
      const boxWidth = 54;
      const boxHeight = 120;
      currentPaletteShades.forEach((s, idx) => {
        const x = 30 + (idx * boxWidth);
        const y = 90;
        
        ctx.fillStyle = s.hex;
        ctx.fillRect(x, y, boxWidth, boxHeight);
        
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x, y + boxHeight, boxWidth, 80);
        
        const contrastWithWhite = checkContrast(s.hex, '#ffffff');
        ctx.fillStyle = contrastWithWhite > 2.5 ? '#ffffff' : '#0f172a';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(s.tier, x + 16, y + 30);
        
        ctx.fillStyle = '#ffffff';
        ctx.font = '10px monospace';
        ctx.save();
        ctx.translate(x + 32, y + boxHeight + 60);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(s.hex, 0, 0);
        ctx.restore();
      });
      
      const png = canvas.toDataURL('image/png');
      downloadFileBlob(png, `palette-swatches-${Date.now()}.png`, 'image/png');
    };
  }
  
  generatePaletteScale(picker.value);
}

function generatePaletteScale(hex) {
  currentPaletteShades = getColorScale(hex);
  const row = document.getElementById('swatchScaleRow');
  if (!row) return;
  row.innerHTML = '';
  
  currentPaletteShades.forEach(s => {
    const div = document.createElement('div');
    div.style.flex = '1';
    div.style.backgroundColor = s.hex;
    div.style.display = 'flex';
    div.style.flexDirection = 'column';
    div.style.justifyContent = 'space-between';
    div.style.padding = '8px 4px';
    div.style.fontSize = '9px';
    div.style.fontWeight = 'bold';
    div.style.cursor = 'pointer';
    div.title = `Click to copy Hex: ${s.hex}`;
    
    const contrastWithWhite = checkContrast(s.hex, '#ffffff');
    const textColor = contrastWithWhite > 2.5 ? '#ffffff' : '#0f172a';
    div.style.color = textColor;
    
    div.innerHTML = `
      <div>${s.tier}</div>
      <div style="font-family:monospace; font-size:8px;">${s.hex}</div>
    `;
    
    div.onclick = () => {
      navigator.clipboard.writeText(s.hex);
      alert(`Copied HEX code ${s.hex} to clipboard!`);
    };
    
    row.appendChild(div);
  });
  
  const baseColor = hex;
  const contrast = checkContrast(baseColor, '#ffffff');
  const ratioEl = document.getElementById('contrastRatioValue');
  const normalEl = document.getElementById('contrastNormalStatus');
  const largeEl = document.getElementById('contrastLargeStatus');
  const demoCard = document.getElementById('colorDemoCard');
  
  if (ratioEl) ratioEl.textContent = `${contrast} : 1`;
  
  let normalText = '';
  let largeText = '';
  
  if (contrast >= 7.0) {
    normalText = 'PASS (AAA)';
    largeText = 'PASS (AAA)';
    if (normalEl) normalEl.style.color = '#10b981';
    if (largeEl) largeEl.style.color = '#10b981';
  } else if (contrast >= 4.5) {
    normalText = 'PASS (AA)';
    largeText = 'PASS (AAA)';
    if (normalEl) normalEl.style.color = '#10b981';
    if (largeEl) largeEl.style.color = '#10b981';
  } else if (contrast >= 3.0) {
    normalText = 'FAIL';
    largeText = 'PASS (AA)';
    if (normalEl) normalEl.style.color = '#ef4444';
    if (largeEl) largeEl.style.color = '#fbbf24';
  } else {
    normalText = 'FAIL';
    largeText = 'FAIL';
    if (normalEl) normalEl.style.color = '#ef4444';
    if (largeEl) largeEl.style.color = '#ef4444';
  }
  
  if (normalEl) normalEl.textContent = normalText;
  if (largeEl) largeEl.textContent = largeText;
  
  if (demoCard) {
    demoCard.style.backgroundColor = baseColor;
    demoCard.style.color = contrast > 2.5 ? '#ffffff' : '#0f172a';
    const btn = demoCard.querySelector('button');
    if (btn) {
      btn.style.color = baseColor;
      btn.style.backgroundColor = contrast > 2.5 ? '#ffffff' : '#0f172a';
    }
  }
}

function getColorScale(hex) {
  let r = parseInt(hex.slice(1, 3), 16);
  let g = parseInt(hex.slice(3, 5), 16);
  let b = parseInt(hex.slice(5, 7), 16);
  
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h, s, l = (max + min) / 2;
  
  if (max === min) {
    h = s = 0;
  } else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  
  h = Math.round(h * 360);
  s = Math.round(s * 100);
  
  const scaleWeights = [
    { tier: '50', l: 96 },
    { tier: '100', l: 90 },
    { tier: '200', l: 80 },
    { tier: '300', l: 70 },
    { tier: '400', l: 60 },
    { tier: '500', l: 50 },
    { tier: '600', l: 40 },
    { tier: '700', l: 30 },
    { tier: '800', l: 20 },
    { tier: '900', l: 12 }
  ];
  
  return scaleWeights.map(w => {
    return {
      tier: w.tier,
      hsl: `hsl(${h}, ${s}%, ${w.l}%)`,
      hex: hslToHex(h, s, w.l)
    };
  });
}

function hslToHex(h, s, l) {
  l /= 100;
  const a = s * Math.min(l, 1 - l) / 100;
  const f = n => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function getLuminance(r, g, b) {
  const a = [r, g, b].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
}

function checkContrast(hex1, hex2) {
  const r1 = parseInt(hex1.slice(1, 3), 16);
  const g1 = parseInt(hex1.slice(3, 5), 16);
  const b1 = parseInt(hex1.slice(5, 7), 16);
  
  const r2 = parseInt(hex2.slice(1, 3), 16);
  const g2 = parseInt(hex2.slice(3, 5), 16);
  const b2 = parseInt(hex2.slice(5, 7), 16);
  
  const l1 = getLuminance(r1, g1, b1);
  const l2 = getLuminance(r2, g2, b2);
  
  const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  return Math.round(ratio * 100) / 100;
}

/* --- Toolkit 11: Diff Checker --- */
let diffInitDone = false;

function initDiffChecker() {
  if (diffInitDone) return;
  diffInitDone = true;
  
  const runBtn = document.getElementById('diffCompareBtn');
  const clearBtn = document.getElementById('diffClearBtn');
  const expHtml = document.getElementById('diffExportHtmlBtn');
  const expPng = document.getElementById('diffExportPngBtn');
  
  if (runBtn) {
    runBtn.onclick = runDiffCheck;
  }
  
  if (clearBtn) {
    clearBtn.onclick = () => {
      document.getElementById('diffTextA').value = '';
      document.getElementById('diffTextB').value = '';
      document.getElementById('diffOutputPane').innerHTML = `<span style="color:var(--text-muted);">Drafts cleared...</span>`;
    };
  }
  
  if (expHtml) {
    expHtml.onclick = () => {
      const output = document.getElementById('diffOutputPane').innerHTML;
      const docHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <title>Text Diff Report</title>
            <style>
              body { font-family: sans-serif; background: #0f172a; color: #e2e8f0; padding: 24px; }
              h2 { color: #ffffff; }
              table { border: 1px solid #334155; border-collapse: collapse; }
              td { vertical-align: top; }
            </style>
          </head>
          <body>
            <h2>Draft Comparison Diff Report</h2>
            <div style="margin-top:20px; border:1px solid #334155; border-radius:6px; background:#1e293b; padding:16px;">
              ${output}
            </div>
          </body>
        </html>
      `;
      const blob = new Blob([docHtml], { type: 'text/html' });
      downloadFileBlob(blob, `diff-report-${Date.now()}.html`, 'text/html');
    };
  }
  
  if (expPng) {
    expPng.onclick = () => {
      const textA = document.getElementById('diffTextA').value;
      const textB = document.getElementById('diffTextB').value;
      
      const canvas = document.createElement('canvas');
      canvas.width = 800;
      canvas.height = 500;
      const ctx = canvas.getContext('2d');
      
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText("Text Diff Checker Snapshot", 30, 45);
      
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(30, 65);
      ctx.lineTo(770, 65);
      ctx.stroke();
      
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText("Draft A (Original lines):", 30, 95);
      
      ctx.fillStyle = '#334155';
      ctx.font = '12px monospace';
      const linesA = textA.split('\n').slice(0, 6);
      let y = 120;
      linesA.forEach(l => {
        ctx.fillText(l.substring(0, 80), 40, y);
        y += 20;
      });
      
      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText("Draft B (Modified lines):", 30, y + 30);
      
      ctx.fillStyle = '#334155';
      ctx.font = '12px monospace';
      const linesB = textB.split('\n').slice(0, 6);
      y += 55;
      linesB.forEach(l => {
        ctx.fillText(l.substring(0, 80), 40, y);
        y += 20;
      });
      
      const png = canvas.toDataURL('image/png');
      downloadFileBlob(png, `diff-snapshot-${Date.now()}.png`, 'image/png');
    };
  }
}

function runDiffCheck() {
  const textA = document.getElementById('diffTextA').value;
  const textB = document.getElementById('diffTextB').value;
  const outputEl = document.getElementById('diffOutputPane');
  const layout = document.getElementById('diffLayoutSelect').value;
  
  if (!textA && !textB) {
    outputEl.innerHTML = `<span style="color:var(--text-muted);">Please enter text in Draft A and Draft B...</span>`;
    return;
  }
  
  const linesA = textA.split('\n');
  const linesB = textB.split('\n');
  
  let outputHtml = '';
  
  if (layout === 'split') {
    outputHtml = `<table style="width:100%; border-collapse:collapse; font-size:12px; line-height:1.5; font-family:monospace;">`;
    const maxLines = Math.max(linesA.length, linesB.length);
    for (let i = 0; i < maxLines; i++) {
      const lineA = linesA[i] !== undefined ? linesA[i] : '';
      const lineB = linesB[i] !== undefined ? linesB[i] : '';
      
      let classA = '';
      let classB = '';
      let prefixA = ' ';
      let prefixB = ' ';
      
      if (linesA[i] !== undefined && linesB[i] === undefined) {
        classA = 'style="background:rgba(239, 68, 68, 0.15); color:#ef4444;"';
        prefixA = '-';
      } else if (linesA[i] === undefined && linesB[i] !== undefined) {
        classB = 'style="background:rgba(16, 185, 129, 0.15); color:#10b981;"';
        prefixB = '+';
      } else if (lineA !== lineB) {
        classA = 'style="background:rgba(239, 68, 68, 0.15); color:#ef4444;"';
        classB = 'style="background:rgba(16, 185, 129, 0.15); color:#10b981;"';
        prefixA = '-';
        prefixB = '+';
      }
      
      outputHtml += `
        <tr style="border-bottom:1px solid rgba(255,255,255,0.02);">
          <td style="width:30px; text-align:right; padding:2px 6px; color:var(--text-muted); border-right:1px solid var(--border-color);">${linesA[i] !== undefined ? i + 1 : ''}</td>
          <td ${classA} style="padding:2px 8px; width:50%; white-space:pre-wrap; vertical-align:top;">${prefixA} ${escapeHtml(lineA)}</td>
          <td style="width:30px; text-align:right; padding:2px 6px; color:var(--text-muted); border-right:1px solid var(--border-color); border-left:1px solid var(--border-color);">${linesB[i] !== undefined ? i + 1 : ''}</td>
          <td ${classB} style="padding:2px 8px; width:50%; white-space:pre-wrap; vertical-align:top;">${prefixB} ${escapeHtml(lineB)}</td>
        </tr>
      `;
    }
    outputHtml += `</table>`;
  } else {
    outputHtml = `<div style="display:flex; flex-direction:column; gap:2px;">`;
    const maxLines = Math.max(linesA.length, linesB.length);
    for (let i = 0; i < maxLines; i++) {
      const lineA = linesA[i];
      const lineB = linesB[i];
      
      if (lineA === lineB) {
        outputHtml += `<div style="padding:2px 6px; color:var(--text-primary); white-space:pre-wrap;">  ${escapeHtml(lineA)}</div>`;
      } else {
        if (lineA !== undefined) {
          outputHtml += `<div style="padding:2px 6px; background:rgba(239, 68, 68, 0.15); color:#ef4444; white-space:pre-wrap;">- ${escapeHtml(lineA)}</div>`;
        }
        if (lineB !== undefined) {
          outputHtml += `<div style="padding:2px 6px; background:rgba(16, 185, 129, 0.15); color:#10b981; white-space:pre-wrap;">+ ${escapeHtml(lineB)}</div>`;
        }
      }
    }
    outputHtml += `</div>`;
  }
  
  outputEl.innerHTML = outputHtml;
}

/* ==========================================================================
   Model Catalog Processing
   ========================================================================== */
async function fetchModelsCatalog() {
  try {
    const res = await fetch('./api/plans');
    if (!res.ok) throw new Error("Plan endpoint offline");
    const json = await res.json();
    
    // Extract models from the tiers list
    if (json && json.data) {
      STATE.models = json.data;
      DOM.statusIndicator.className = 'status-indicator online';
      DOM.statusText.textContent = 'Nara Router API online';
      populateModelDropdown(json.data);
    }
  } catch (err) {
    console.warn("Failed to fetch Nara plans, loading fallback catalog", err);
    DOM.statusIndicator.className = 'status-indicator offline';
    DOM.statusText.textContent = 'Offline (using cache)';
    populateFallbackDropdown();
  }
}

function populateModelDropdown(plans) {
  // Remove existing options
  DOM.modelSelect.innerHTML = '';
  DOM.planDetailsHelper.innerHTML = '';
  
  // Group all available models by their tiers
  const selectFrag = document.createDocumentFragment();
  const infoMap = [];
  
  plans.forEach(plan => {
    const optGroup = document.createElement('optgroup');
    optGroup.label = `${plan.name} Plan (${plan.token_cap_daily.toLocaleString()} Daily Tokens)`;
    
    plan.models.forEach(modelId => {
      const opt = document.createElement('option');
      opt.value = modelId;
      opt.textContent = modelId;
      optGroup.appendChild(opt);
    });
    
    selectFrag.appendChild(optGroup);
    
    infoMap.push(`<strong>${plan.name}</strong>: RPM: ${plan.rpm_limit} / Cap: ${(plan.token_cap_daily/1000000).toFixed(1)}M tokens.`);
  });
  
  DOM.modelSelect.appendChild(selectFrag);
  DOM.planDetailsHelper.innerHTML = infoMap.join('<br>');
  
  // Sync setting
  if (STATE.settings.selectedModel) {
    DOM.modelSelect.value = STATE.settings.selectedModel;
  }
}

function populateFallbackDropdown() {
  DOM.modelSelect.innerHTML = '';
  FALLBACK_MODELS.forEach(m => {
    const opt = document.createElement('option');
    opt.value = m.id;
    opt.textContent = m.name;
    DOM.modelSelect.appendChild(opt);
  });
  DOM.planDetailsHelper.textContent = "Offline. Standard free plan models catalog cached.";
}

/* ==========================================================================
   Threads & Message List UI Rendering
   ========================================================================== */
function renderChatThreads() {
  DOM.chatList.innerHTML = '';
  if (STATE.threads.length === 0) {
    DOM.chatList.innerHTML = `<div class="api-status" style="padding-left:12px;">No chats yet</div>`;
    return;
  }
  
  STATE.threads.slice().reverse().forEach(thread => {
    const chatItem = document.createElement('div');
    chatItem.className = `chat-item ${thread.id === STATE.activeThreadId ? 'active' : ''}`;
    chatItem.addEventListener('click', (e) => {
      // Avoid action clicks
      if (e.target.closest('button')) return;
      loadChatThread(thread.id);
      if (window.innerWidth <= 820) toggleSidebar();
    });
    
    chatItem.innerHTML = `
      <div class="chat-item-left">
        <span class="material-symbols-outlined font-size-18">chat</span>
        <span class="chat-item-title">${escapeHtml(thread.title)}</span>
      </div>
      <div class="chat-item-actions">
        <button class="delete-thread-btn" title="Delete Chat">
          <span class="material-symbols-outlined font-size-18">delete</span>
        </button>
      </div>
    `;
    
    // Bind delete event listener
    chatItem.querySelector('.delete-thread-btn').addEventListener('click', () => {
      deleteChatThread(thread.id);
    });
    
    DOM.chatList.appendChild(chatItem);
  });
}

function showEmptyState() {
  DOM.emptyState.style.display = 'flex';
  DOM.messagesList.style.display = 'none';
  DOM.messagesList.innerHTML = '';
  STATE.activeThreadId = null;
  saveData();
  renderChatThreads();
  
  const exportBtn = document.getElementById('exportChatBtn');
  if (exportBtn) exportBtn.style.display = 'none';
  const personaSelect = document.getElementById('chatPersonaSelect');
  if (personaSelect) personaSelect.value = 'default';
}

function startNewChat() {
  stopSpeaking();
  showEmptyState();
  DOM.chatInput.focus();
  if (window.innerWidth <= 820) toggleSidebar();
}

function loadChatThread(threadId) {
  stopSpeaking();
  const thread = STATE.threads.find(t => t.id === threadId);
  if (!thread) {
    showEmptyState();
    return;
  }
  
  STATE.activeThreadId = threadId;
  saveData();
  renderChatThreads();
  
  DOM.emptyState.style.display = 'none';
  DOM.messagesList.style.display = 'flex';
  DOM.messagesList.innerHTML = '';
  
  // Push model alias config to settings dropdown
  if (thread.modelUsed) {
    STATE.settings.selectedModel = thread.modelUsed;
    DOM.modelSelect.value = thread.modelUsed;
    DOM.activeModelLabel.textContent = thread.modelUsed;
  }
  
  const personaSelect = document.getElementById('chatPersonaSelect');
  if (personaSelect) {
    personaSelect.value = thread.personaKey || 'default';
  }
  
  const exportBtn = document.getElementById('exportChatBtn');
  if (exportBtn) {
    exportBtn.style.display = thread.messages.length > 0 ? 'block' : 'none';
  }
  
  // Render messages
  thread.messages.forEach(msg => {
    appendMessageUI(msg.role, msg.content);
  });
  
  scrollChatToBottom();
}

function deleteChatThread(threadId) {
  STATE.threads = STATE.threads.filter(t => t.id !== threadId);
  if (STATE.activeThreadId === threadId) {
    STATE.activeThreadId = STATE.threads.length > 0 ? STATE.threads[STATE.threads.length - 1].id : null;
  }
  saveData();
  renderChatThreads();
  
  if (STATE.activeThreadId) {
    loadChatThread(STATE.activeThreadId);
  } else {
    showEmptyState();
  }
}

/* ==========================================================================
   Chat Submission & Fetch Engine (Streaming SSE)
   ========================================================================== */
async function submitUserPrompt() {
  const prompt = DOM.chatInput.value.trim();
  if (!prompt && activeAttachments.length === 0) return;
  
  // Stop ongoing reading
  stopSpeaking();
  
  // Separate attachments
  const images = activeAttachments.filter(a => a.type.startsWith('image/'));
  const texts = activeAttachments.filter(a => !a.type.startsWith('image/'));

  // If there are images and the model does not support vision, warn the user
  if (images.length > 0 && !isVisionEnabled(STATE.settings.selectedModel)) {
    alert("The selected model does not support image attachments. Please select a vision model (like Gemini or Claude) or remove the image.");
    return;
  }

  // Prepend text documents content to prompt
  let enrichedPrompt = prompt;
  if (texts.length > 0) {
    let textContext = '';
    texts.forEach(file => {
      textContext += `[Attached Document: ${file.name} (${(file.size / 1024).toFixed(1)} KB)]\n` +
                     `\`\`\`\n${file.data}\n\`\`\`\n\n`;
    });
    enrichedPrompt = textContext + (prompt || "Analyze the attached document.");
  }

  // Build the user message content
  let messageContent = enrichedPrompt;
  if (images.length > 0) {
    messageContent = [
      { type: 'text', text: enrichedPrompt || "Analyze the attached image." }
    ];
    images.forEach(img => {
      messageContent.push({
        type: 'image_url',
        image_url: { url: img.data }
      });
    });
  }

  // Clear current attachments state and UI previews
  activeAttachments = [];
  renderAttachmentPreviews();

  // Ensure we have an active thread
  let isNewThread = false;
  if (!STATE.activeThreadId) {
    isNewThread = true;
    STATE.activeThreadId = 'thread_' + Date.now();
    const personaSelect = document.getElementById('chatPersonaSelect');
    const newThread = {
      id: STATE.activeThreadId,
      title: prompt ? (prompt.slice(0, 30) + (prompt.length > 30 ? '...' : '')) : (texts[0]?.name || images[0]?.name || "Attached Files"),
      modelUsed: STATE.settings.selectedModel,
      personaKey: personaSelect ? personaSelect.value : 'default',
      messages: [],
      timestamp: Date.now()
    };
    STATE.threads.push(newThread);
  }
  
  const currentThread = STATE.threads.find(t => t.id === STATE.activeThreadId);
  currentThread.messages.push({ role: 'user', content: messageContent });
  const exportBtn = document.getElementById('exportChatBtn');
  if (exportBtn) exportBtn.style.display = 'block';
  saveData();
  
  // Refresh layout
  DOM.emptyState.style.display = 'none';
  DOM.messagesList.style.display = 'flex';
  
  appendMessageUI('user', messageContent);
  
  // Clear and resize input
  DOM.chatInput.value = '';
  DOM.chatInput.style.height = 'auto';
  DOM.sendBtn.disabled = true;
  
  // Append temporary Assistant bubble with loading dots
  const assistantBubble = appendMessageUI('assistant', '');
  const bodyEl = assistantBubble.querySelector('.message-body');
  bodyEl.innerHTML = `
    <div class="typing-dots" id="loadingDots">
      <span></span>
      <span></span>
      <span></span>
    </div>
  `;
  
  scrollChatToBottom();
  
  // Prepare payload messages
  const apiMessages = [];
  const threadPersonaKey = currentThread.personaKey || 'default';
  let systemContent = STATE.settings.systemPrompt || 'You are a helpful assistant.';
  
  if (threadPersonaKey !== 'default' && PERSONAS[threadPersonaKey]) {
    const persona = PERSONAS[threadPersonaKey];
    systemContent = `${persona.system}\n\nUser's name is ${STATE.settings.userName}. Speak in character.`;
  }
  
  if (systemContent) {
    apiMessages.push({ role: 'system', content: systemContent });
  }
  apiMessages.push(...currentThread.messages);
  
  // Setup stream response buffers
  let assistantResponseText = '';
  const startTime = Date.now();
  let tokensPrompt = 0;
  let tokensCompletion = 0;
  
  try {
    if (!STATE.settings.apiKey) {
      throw new Error("API_KEY_MISSING");
    }
    
    const requestBody = {
      model: STATE.settings.selectedModel,
      messages: apiMessages,
      temperature: STATE.settings.temperature,
      max_tokens: STATE.settings.maxTokens,
      stream: true
    };
    
    // Add reasoning effort parameter if it's not default
    if (STATE.settings.reasoningEffort && STATE.settings.reasoningEffort !== 'default') {
      requestBody.reasoning_effort = STATE.settings.reasoningEffort;
    }
    
    const response = await fetch('./api/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${STATE.settings.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });
    
    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      const errType = errJson?.error?.type || 'api_error';
      const errMessage = errJson?.error?.message || `HTTP ${response.status} Error`;
      throw new Error(`NARA_ERROR|${errType}|${errMessage}`);
    }
    
    // Begin Reading Stream
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let bufferStr = '';
    
    // Remove loading dots once data starts streaming
    let firstChunk = true;
    
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      bufferStr += decoder.decode(value, { stream: true });
      const lines = bufferStr.split('\n');
      
      // Keep incomplete line in buffer
      bufferStr = lines.pop() || '';
      
      for (let line of lines) {
        line = line.trim();
        if (!line) continue;
        if (line === 'data: [DONE]') continue;
        
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.usage) {
              tokensPrompt = data.usage.prompt_tokens || 0;
              tokensCompletion = data.usage.completion_tokens || 0;
            }
            const delta = data.choices?.[0]?.delta;
            
            // Check for normal content or separate reasoning content (e.g. DeepSeek / R1 specs)
            const textIncrement = delta?.content || delta?.reasoning_content || '';
            
            if (textIncrement) {
              if (firstChunk) {
                bodyEl.innerHTML = '';
                firstChunk = false;
              }
              assistantResponseText += textIncrement;
              bodyEl.innerHTML = formatMessageContent(assistantResponseText);
              scrollChatToBottom();
            }
          } catch (e) {
            console.error("Error parsing stream token line: ", line, e);
          }
        }
      }
    }
    
    // Formatting final output
    bodyEl.innerHTML = formatMessageContent(assistantResponseText);
    
    // Insert code copy event triggers & audio speak utilities
    setupMessageControls(assistantBubble, assistantResponseText);
    
    // Save Assistant reply to active thread
    currentThread.messages.push({ role: 'assistant', content: assistantResponseText });
    saveData();
    renderChatThreads();
    
    // Speech synthesise auto-trigger
    if (STATE.settings.ttsEnabled) {
      speakText(assistantResponseText);
    }
    
    const latency = Date.now() - startTime;
    if (tokensPrompt === 0) {
      tokensPrompt = Math.round(JSON.stringify(apiMessages).length / 4);
    }
    if (tokensCompletion === 0) {
      tokensCompletion = Math.round(assistantResponseText.length / 4);
    }
    recordApiRequestStat(STATE.settings.selectedModel, 'Success', tokensPrompt, tokensCompletion, latency);
    
  } catch (err) {
    console.error("Chat fetch encountered error: ", err);
    bodyEl.innerHTML = renderErrorAlertCard(err.message);
    const latency = Date.now() - startTime;
    recordApiRequestStat(STATE.settings.selectedModel, 'Failed', 0, 0, latency);
  } finally {
    scrollChatToBottom();
  }
}

/* ==========================================================================
   Markdown and Thinking Render Block Helpers
   ========================================================================== */
function formatMessageContent(content) {
  let thoughtHTML = '';
  let bodyContent = content;
  
  // Parse DeepSeek-like thinking block `<think>` tags
  if (content.includes('<think>')) {
    const parts = content.split('</think>');
    let thoughtText = '';
    
    if (parts.length > 1) {
      thoughtText = parts[0].replace('<think>', '').trim();
      bodyContent = parts.slice(1).join('</think>').trim();
    } else {
      thoughtText = content.replace('<think>', '').trim();
      bodyContent = ''; // Still thinking, no response yet
    }
    
    // Wrap thoughts in custom collapsible layout
    thoughtHTML = `
      <div class="thought-block">
        <div class="thought-header active" onclick="toggleThought(this)">
          <div class="thought-title-wrapper">
            <span class="material-symbols-outlined thinking-pulsate font-size-18">psychology</span>
            <span>Thought process</span>
          </div>
          <span class="material-symbols-outlined chevron">expand_more</span>
        </div>
        <div class="thought-body">${marked.parse(thoughtText)}</div>
      </div>
    `;
  }
  
  const parsedMarkdown = bodyContent ? marked.parse(bodyContent) : '';
  return thoughtHTML + parsedMarkdown;
}

// Global hook triggered by inline onclick on thought-header
window.toggleThought = function(headerEl) {
  headerEl.classList.toggle('active');
  const bodyEl = headerEl.nextElementSibling;
  bodyEl.classList.toggle('collapsed');
};

function renderErrorAlertCard(errMessageStr) {
  let friendlyTitle = "Request Failed";
  let friendlyBody = "An unexpected error occurred. Please verify your internet connection and try again.";
  let solutionBtn = "";
  
  if (errMessageStr.includes("API_KEY_MISSING")) {
    friendlyTitle = "API Key Required";
    friendlyBody = `You must enter your Nara Router API key in the settings panel to start conversing. Don't have an API key? <a href="https://router.bynara.id/register?ref=F9GWAS3B" target="_blank" style="color:var(--color-primary); text-decoration:none; font-weight:600; border-bottom:1px dashed var(--color-primary);">Get your API Key here</a>.`;
    solutionBtn = `<button class="btn btn-secondary" onclick="document.getElementById('settingsBtn').click()" style="margin-top:10px; padding: 8px 16px;">Open Settings</button>`;
  } else if (errMessageStr.includes("NARA_ERROR")) {
    const parts = errMessageStr.split('|');
    const type = parts[1];
    const msg = parts[2];
    
    if (type === 'unauthorized') {
      friendlyTitle = "Unauthorized Key";
      friendlyBody = `Your API key is invalid or has expired. Please check your credentials in the Settings modal. Don't have a key? <a href="https://router.bynara.id/register?ref=F9GWAS3B" target="_blank" style="color:var(--color-primary); text-decoration:none; font-weight:600; border-bottom:1px dashed var(--color-primary);">Get one here</a>.`;
    } else if (type === 'forbidden') {
      friendlyTitle = "Plan Tier Exceeded";
      friendlyBody = "Your active Nara plan does not include permissions for this specific model alias. Try selecting another model in Settings.";
    } else if (type === 'rate_limited') {
      friendlyTitle = "Rate Limited";
      friendlyBody = "You've exceeded your plan RPM limit or daily token quota. Please wait before retrying or upgrade your plan.";
    } else {
      friendlyTitle = "Nara Gateway Error";
      friendlyBody = escapeHtml(msg);
    }
  }
  
  return `
    <div style="background: rgba(239, 68, 68, 0.08); border: 1px solid rgba(239, 68, 68, 0.25); border-radius: 14px; padding: 18px; color: #fca5a5; max-width: 500px; line-height: 1.5;">
      <h3 style="display:flex; align-items:center; gap:8px; margin-bottom: 6px; font-size:15px; font-weight:600;">
        <span class="material-symbols-outlined">warning</span> ${escapeHtml(friendlyTitle)}
      </h3>
      <p style="font-size:13.5px; opacity:0.85;">${friendlyBody}</p>
      ${solutionBtn}
    </div>
  `;
}

/* ==========================================================================
   UI Utility Methods
   ========================================================================== */
function appendMessageUI(role, content) {
  const bubble = document.createElement('div');
  bubble.className = `message-bubble ${role}`;
  
  const iconName = role === 'user' ? 'person' : 'smart_toy';
  
  let htmlContent = '';
  if (role === 'user') {
    if (Array.isArray(content)) {
      const textItem = content.find(c => c.type === 'text')?.text || '';
      const imgs = content.filter(c => c.type === 'image_url');
      const imgHtml = imgs.length > 0 
        ? `<div class="user-message-images">${imgs.map(img => `<img src="${img.image_url.url}" class="user-attached-image" onclick="window.open(this.src)">`).join('')}</div>`
        : '';
      htmlContent = marked.parse(textItem) + imgHtml;
    } else {
      htmlContent = marked.parse(content);
    }
  } else {
    htmlContent = formatMessageContent(content);
  }
  
  bubble.innerHTML = `
    <div class="message-avatar">
      <span class="material-symbols-outlined">${iconName}</span>
    </div>
    <div class="message-body">${htmlContent}</div>
  `;
  
  // Quality of life: Double-click user message bubble to edit and re-send
  if (role === 'user') {
    bubble.addEventListener('dblclick', () => {
      let rawText = '';
      if (Array.isArray(content)) {
        rawText = content.find(c => c.type === 'text')?.text || '';
      } else {
        rawText = content;
      }
      DOM.chatInput.value = rawText;
      DOM.chatInput.focus();
      DOM.chatInput.style.height = DOM.chatInput.scrollHeight + 'px';
      DOM.sendBtn.disabled = false;
      
      const thread = STATE.threads.find(t => t.id === STATE.activeThreadId);
      if (thread) {
        const msgIndex = thread.messages.findIndex(m => m.content === content);
        if (msgIndex !== -1) {
          thread.messages = thread.messages.slice(0, msgIndex);
          saveData();
          loadChatThread(thread.id);
        }
      }
    });
  }
  
  DOM.messagesList.appendChild(bubble);
  
  // Highlighting code if static load
  if (role === 'assistant' && content) {
    setupMessageControls(bubble, content);
  }
  
  return bubble;
}

function setupMessageControls(bubbleEl, text) {
  // Format code blocks
  bubbleEl.querySelectorAll('pre').forEach(pre => {
    // Add file/copy bar to code block pre wrappers
    const codeEl = pre.querySelector('code');
    const lang = codeEl.className.replace('language-', '') || 'code';
    
    const codeHeader = document.createElement('div');
    codeHeader.className = 'code-header';
    codeHeader.innerHTML = `
      <span>${lang.toUpperCase()}</span>
      <button class="copy-code-btn" onclick="copyCodeSnippet(this)">
        <span class="material-symbols-outlined font-size-18">content_copy</span>
        <span>Copy</span>
      </button>
    `;
    pre.parentNode.insertBefore(codeHeader, pre);
  });
  
  // Highlight
  Prism.highlightAllUnder(bubbleEl);
  
  // Add play audio control in assistant message
  const bodyEl = bubbleEl.querySelector('.message-body');
  const controlsDiv = document.createElement('div');
  controlsDiv.className = 'message-controls';
  controlsDiv.innerHTML = `
    <button class="control-btn speak-btn" title="Read Aloud">
      <span class="material-symbols-outlined font-size-18">volume_up</span>
      <span>Speak</span>
    </button>
    <button class="control-btn copy-btn" title="Copy Response">
      <span class="material-symbols-outlined font-size-18">content_copy</span>
      <span>Copy</span>
    </button>
    <button class="control-btn doc-copy-btn" title="Send to Document Writer">
      <span class="material-symbols-outlined font-size-18">description</span>
      <span>Send to Doc</span>
    </button>
  `;
  
  // Bind listeners
  controlsDiv.querySelector('.speak-btn').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const icon = btn.querySelector('.material-symbols-outlined');
    const label = btn.querySelector('span:nth-child(2)');
    
    if (window.speechSynthesis.speaking && currentSpeechUtterance) {
      stopSpeaking();
      icon.textContent = 'volume_up';
      label.textContent = 'Speak';
    } else {
      // Strip think tags out before speech dictation
      const rawText = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      speakText(rawText, () => {
        icon.textContent = 'volume_up';
        label.textContent = 'Speak';
      });
      icon.textContent = 'stop';
      label.textContent = 'Stop';
    }
  });
  
  controlsDiv.querySelector('.copy-btn').addEventListener('click', (e) => {
    // Strip think tag
    const rawText = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    navigator.clipboard.writeText(rawText);
    const btn = e.currentTarget;
    const label = btn.querySelector('span:nth-child(2)');
    label.textContent = 'Copied!';
    setTimeout(() => label.textContent = 'Copy', 2000);
  });

  controlsDiv.querySelector('.doc-copy-btn').addEventListener('click', (e) => {
    const rawText = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    const docTextarea = document.getElementById('docContent');
    if (docTextarea) {
      docTextarea.value = rawText;
      alert("Message copied to Document Crafter sheet!");
      
      const toolsNavBtn = document.getElementById('viewToolsBtn');
      if (toolsNavBtn) {
        switchWorkspace('toolsWorkspace', toolsNavBtn);
        const docTabBtn = document.querySelector('.tool-tab-btn[data-tool="docWriter"]');
        if (docTabBtn) docTabBtn.click();
      }
    }
  });
  
  bodyEl.appendChild(controlsDiv);
}

// Code Copy trigger helper
window.copyCodeSnippet = function(btnEl) {
  const codeBlock = btnEl.closest('.code-header').nextElementSibling.querySelector('code');
  navigator.clipboard.writeText(codeBlock.innerText);
  const textEl = btnEl.querySelector('span:nth-child(2)');
  textEl.textContent = 'Copied!';
  setTimeout(() => textEl.textContent = 'Copy', 2000);
};

function scrollChatToBottom() {
  DOM.chatArea.scrollTop = DOM.chatArea.scrollHeight;
}

/* ==========================================================================
   Voice Dictation & Text-to-Speech Engines
   ========================================================================== */
function initializeAudioDictation() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    DOM.micBtn.style.display = 'none';
    console.warn("Speech Recognition API not supported in this browser.");
    return;
  }
  
  recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.lang = 'en-US';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  
  recognition.onstart = () => {
    isRecording = true;
    DOM.micBtn.classList.add('recording');
    DOM.chatInput.placeholder = "Listening...";
  };
  
  recognition.onerror = (e) => {
    console.error("Speech recognition error: ", e);
    cleanupMicUI();
  };
  
  recognition.onend = () => {
    cleanupMicUI();
  };
  
  recognition.onresult = (e) => {
    const transcript = e.results[0][0].transcript;
    DOM.chatInput.value += (DOM.chatInput.value ? ' ' : '') + transcript;
    DOM.chatInput.dispatchEvent(new Event('input'));
  };
  
  DOM.micBtn.addEventListener('click', () => {
    if (isRecording) {
      recognition.stop();
    } else {
      recognition.start();
    }
  });
}

function cleanupMicUI() {
  isRecording = false;
  DOM.micBtn.classList.remove('recording');
  DOM.chatInput.placeholder = "Ask Nara Gemini...";
}

function speakText(text, onEndCallback = null) {
  stopSpeaking();
  
  if (!window.speechSynthesis) return;
  
  currentSpeechUtterance = new SpeechSynthesisUtterance(text);
  currentSpeechUtterance.lang = 'en-US';
  
  currentSpeechUtterance.onend = () => {
    currentSpeechUtterance = null;
    if (onEndCallback) onEndCallback();
  };
  
  currentSpeechUtterance.onerror = () => {
    currentSpeechUtterance = null;
    if (onEndCallback) onEndCallback();
  };
  
  window.speechSynthesis.speak(currentSpeechUtterance);
}

function stopSpeaking() {
  if (window.speechSynthesis && window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
  }
  currentSpeechUtterance = null;
}

/* ==========================================================================
   Backup Operations (Import / Export JSON)
   ========================================================================== */
function exportDatabase() {
  const data = {
    settings: STATE.settings,
    threads: STATE.threads
  };
  
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  
  const a = document.createElement('a');
  a.href = url;
  a.download = `nara-gemini-backup-${Date.now()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function importDatabase(e) {
  const file = e.target.files[0];
  if (!file) return;
  
  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      const data = JSON.parse(event.target.result);
      if (data && (data.settings || data.threads)) {
        if (data.settings) {
          STATE.settings = { ...STATE.settings, ...data.settings };
        }
        if (data.threads) {
          STATE.threads = data.threads;
        }
        saveData();
        loadLocalData();
        renderChatThreads();
        
        if (STATE.threads.length > 0) {
          loadChatThread(STATE.threads[STATE.threads.length - 1].id);
        } else {
          showEmptyState();
        }
        alert("Database successfully restored from backup!");
        closeModal(DOM.settingsModal);
      } else {
        throw new Error("Invalid backup schema");
      }
    } catch (err) {
      console.error(err);
      alert("Error restoring database: Invalid file format.");
    }
  };
  reader.readAsText(file);
}

function clearDatabase() {
  const confirmFirst = confirm("Are you sure you want to completely wipe all chat logs, API credentials, and locally cached layouts? This cannot be undone.");
  if (confirmFirst) {
    localStorage.clear();
    location.reload();
  }
}

/* ==========================================================================
   Helpers
   ========================================================================== */
function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/* ==========================================================================
   Service Worker Registration
   ========================================================================== */
function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js')
      .then(reg => {
        console.log("Service Worker registered successfully: ", reg.scope);
        reg.update();
      })
      .catch(err => {
        console.error("Service Worker registration failed: ", err);
      });
  }
}

/* ==========================================================================
   Usage Statistics Dashboard logic
   ========================================================================== */
function recordApiRequestStat(model, status, promptTokens, completionTokens, latency) {
  if (!STATE.statistics) {
    STATE.statistics = {
      totalCalls: 0,
      successCalls: 0,
      promptTokens: 0,
      completionTokens: 0,
      latencies: [],
      history: []
    };
  }
  
  STATE.statistics.totalCalls++;
  if (status === 'Success') {
    STATE.statistics.successCalls++;
    STATE.statistics.promptTokens += promptTokens;
    STATE.statistics.completionTokens += completionTokens;
  }
  
  STATE.statistics.latencies.push(latency);
  if (STATE.statistics.latencies.length > 100) {
    STATE.statistics.latencies.shift();
  }
  
  STATE.statistics.history.push({
    timestamp: Date.now(),
    model: model,
    status: status,
    tokens: promptTokens + completionTokens,
    latency: latency
  });
  
  if (STATE.statistics.history.length > 50) {
    STATE.statistics.history.shift();
  }
  
  localStorage.setItem('nara_gemini_statistics', JSON.stringify(STATE.statistics));
}

function renderStatisticsDashboard() {
  const stats = STATE.statistics || {
    totalCalls: 0,
    successCalls: 0,
    promptTokens: 0,
    completionTokens: 0,
    latencies: [],
    history: []
  };

  const totalCalls = stats.totalCalls || 0;
  const successCalls = stats.successCalls || 0;
  const successRate = totalCalls > 0 ? Math.round((successCalls / totalCalls) * 100) : 0;
  const promptTokens = stats.promptTokens || 0;
  const completionTokens = stats.completionTokens || 0;
  const totalTokens = promptTokens + completionTokens;
  
  const avgLatency = stats.latencies && stats.latencies.length > 0 
    ? Math.round(stats.latencies.reduce((a, b) => a + b, 0) / stats.latencies.length) 
    : 0;

  // Update DOM elements
  const reqEl = document.getElementById('statTotalRequests');
  const succEl = document.getElementById('statSuccessRate');
  const tokEl = document.getElementById('statTotalTokens');
  const ratioEl = document.getElementById('statTokenRatio');
  const latEl = document.getElementById('statAvgLatency');

  if (reqEl) reqEl.textContent = totalCalls;
  if (succEl) succEl.textContent = `Success: ${successRate}%`;
  if (tokEl) tokEl.textContent = totalTokens.toLocaleString();
  if (ratioEl) ratioEl.textContent = `P: ${promptTokens.toLocaleString()} / C: ${completionTokens.toLocaleString()}`;
  if (latEl) latEl.textContent = `${avgLatency}ms`;

  // Render recent requests
  const historyLog = document.getElementById('statsHistoryLog');
  if (historyLog) {
    if (!stats.history || stats.history.length === 0) {
      historyLog.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:12px; color:var(--text-dark);">No requests logged yet.</td></tr>`;
    } else {
      const sortedHistory = [...stats.history].sort((a, b) => b.timestamp - a.timestamp).slice(0, 20);
      historyLog.innerHTML = sortedHistory.map(item => {
        const dateStr = new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const statusClass = item.status === 'Success' ? 'text-success' : 'text-danger';
        return `
          <tr>
            <td>${dateStr}</td>
            <td style="max-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${escapeHtml(item.model)}">${escapeHtml(item.model)}</td>
            <td><span class="${statusClass}">${item.status}</span></td>
            <td>${item.tokens > 0 ? item.tokens.toLocaleString() : 'N/A'}</td>
            <td>${item.latency}ms</td>
          </tr>
        `;
      }).join('');
    }
  }
}

/* ==========================================================================
   Toolkits AI Companions Controller
   ========================================================================== */
function setupToolkitsAiCompanions() {
  // Bind Sketchpad AI
  const sketchpadBtn = document.getElementById('sketchpadAiSendBtn');
  const sketchpadInput = document.getElementById('sketchpadAiInput');
  const sketchpadLog = document.getElementById('sketchpadAiLog');
  if (sketchpadBtn && sketchpadInput && sketchpadLog) {
    sketchpadBtn.onclick = () => handleToolAiSubmit('sketchpad', sketchpadInput, sketchpadLog);
    sketchpadInput.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleToolAiSubmit('sketchpad', sketchpadInput, sketchpadLog);
      }
    };
  }

  // Bind CSV AI
  const csvBtn = document.getElementById('csvAiSendBtn');
  const csvInput = document.getElementById('csvAiInput');
  const csvLog = document.getElementById('csvAiLog');
  if (csvBtn && csvInput && csvLog) {
    csvBtn.onclick = () => handleToolAiSubmit('csv', csvInput, csvLog);
    csvInput.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleToolAiSubmit('csv', csvInput, csvLog);
      }
    };
  }

  // Bind Doc AI
  const docBtn = document.getElementById('docAiSendBtn');
  const docInput = document.getElementById('docAiInput');
  const docLog = document.getElementById('docAiLog');
  if (docBtn && docInput && docLog) {
    docBtn.onclick = () => handleToolAiSubmit('doc', docInput, docLog);
    docInput.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleToolAiSubmit('doc', docInput, docLog);
      }
    };
  }

  // Bind Sandbox AI
  const sandboxBtn = document.getElementById('sandboxAiSendBtn');
  const sandboxInput = document.getElementById('sandboxAiInput');
  const sandboxLog = document.getElementById('sandboxAiLog');
  if (sandboxBtn && sandboxInput && sandboxLog) {
    sandboxBtn.onclick = () => handleToolAiSubmit('sandbox', sandboxInput, sandboxLog);
    sandboxInput.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleToolAiSubmit('sandbox', sandboxInput, sandboxLog);
      }
    };
  }

  // Bind Flowchart AI
  const flowchartBtn = document.getElementById('flowchartAiSendBtn');
  const flowchartInput = document.getElementById('flowchartAiInput');
  const flowchartLog = document.getElementById('flowchartAiLog');
  if (flowchartBtn && flowchartInput && flowchartLog) {
    flowchartBtn.onclick = () => handleToolAiSubmit('flowchart', flowchartInput, flowchartLog);
    flowchartInput.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleToolAiSubmit('flowchart', flowchartInput, flowchartLog);
      }
    };
  }

  // Bind JSON AI
  const jsonBtn = document.getElementById('jsonAiSendBtn');
  const jsonInput = document.getElementById('jsonAiInput');
  const jsonLog = document.getElementById('jsonAiLog');
  if (jsonBtn && jsonInput && jsonLog) {
    jsonBtn.onclick = () => handleToolAiSubmit('json', jsonInput, jsonLog);
    jsonInput.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleToolAiSubmit('json', jsonInput, jsonLog);
      }
    };
  }

  // Bind Regex AI
  const regexBtn = document.getElementById('regexAiSendBtn');
  const regexInput = document.getElementById('regexAiInput');
  const regexLog = document.getElementById('regexAiLog');
  if (regexBtn && regexInput && regexLog) {
    regexBtn.onclick = () => handleToolAiSubmit('regex', regexInput, regexLog);
    regexInput.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleToolAiSubmit('regex', regexInput, regexLog);
      }
    };
  }

  // Bind Base64 AI
  const base64Btn = document.getElementById('base64AiSendBtn');
  const base64Input = document.getElementById('base64AiInput');
  const base64Log = document.getElementById('base64AiLog');
  if (base64Btn && base64Input && base64Log) {
    base64Btn.onclick = () => handleToolAiSubmit('base64', base64Input, base64Log);
    base64Input.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleToolAiSubmit('base64', base64Input, base64Log);
      }
    };
  }

  // Bind CBT AI
  const cbtBtn = document.getElementById('cbtAiSendBtn');
  const cbtInput = document.getElementById('cbtAiInput');
  const cbtLog = document.getElementById('cbtAiLog');
  if (cbtBtn && cbtInput && cbtLog) {
    cbtBtn.onclick = () => handleToolAiSubmit('cbt', cbtInput, cbtLog);
    cbtInput.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleToolAiSubmit('cbt', cbtInput, cbtLog);
      }
    };
  }

  // Bind Color AI
  const colorBtn = document.getElementById('colorAiSendBtn');
  const colorInput = document.getElementById('colorAiInput');
  const colorLog = document.getElementById('colorAiLog');
  if (colorBtn && colorInput && colorLog) {
    colorBtn.onclick = () => handleToolAiSubmit('color', colorInput, colorLog);
    colorInput.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleToolAiSubmit('color', colorInput, colorLog);
      }
    };
  }

  // Bind Diff AI
  const diffBtn = document.getElementById('diffAiSendBtn');
  const diffInput = document.getElementById('diffAiInput');
  const diffLog = document.getElementById('diffAiLog');
  if (diffBtn && diffInput && diffLog) {
    diffBtn.onclick = () => handleToolAiSubmit('diff', diffInput, diffLog);
    diffInput.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleToolAiSubmit('diff', diffInput, diffLog);
      }
    };
  }
}

async function handleToolAiSubmit(toolType, inputEl, logEl) {
  const promptText = inputEl.value.trim();
  if (!promptText) return;
  
  if (!STATE.settings.apiKey) {
    alert("Please add your Nara API key in Settings to use the AI Companion.");
    return;
  }
  
  // Clear input
  inputEl.value = '';
  inputEl.style.height = 'auto';
  
  // Remove description tip if present
  const tip = logEl.querySelector('.ai-instruction-tip');
  if (tip) tip.style.display = 'none';
  
  // Append user bubble
  appendToolAiMessage(logEl, 'user', promptText);
  
  // Append assistant loading bubble
  const assistantBubble = appendToolAiMessage(logEl, 'assistant', '');
  assistantBubble.innerHTML = `
    <div class="typing-dots">
      <span></span><span></span><span></span>
    </div>
  `;
  logEl.scrollTop = logEl.scrollHeight;
  
  // Compile payload messages
  let systemContent = '';
  let userMessages = [];
  
  if (toolType === 'sketchpad') {
    const canvasEl = document.getElementById('sketchCanvas');
    let dataUrl = '';
    if (canvasEl) {
      dataUrl = canvasEl.toDataURL('image/png');
    }
    systemContent = `You are the Canvas Vision Assistant. The user's name is ${STATE.settings.userName}. The user has drawn a sketch on their canvas, which is attached as a Base64 image. Explain, discuss, or critique their drawing.`;
    userMessages = [
      {
        role: 'user',
        content: [
          { type: 'text', text: promptText },
          { type: 'image_url', image_url: { url: dataUrl } }
        ]
      }
    ];
  } else if (toolType === 'csv') {
    const mdTable = compileCsvToMarkdownTable();
    systemContent = `You are the Data Analysis Assistant. The user's name is ${STATE.settings.userName}. Here is their current spreadsheet data:\n\n${mdTable}\n\nHelp them analyze the data, write formulas, or format metrics.`;
    userMessages = [{ role: 'user', content: promptText }];
  } else if (toolType === 'doc') {
    const docTitle = document.getElementById('docTitle').value || 'Untitled';
    const docContent = document.getElementById('docContent').value || '';
    systemContent = `You are the Document Composition Assistant. The user's name is ${STATE.settings.userName}. The document is titled "${docTitle}". Here is the current document text:\n\n"""\n${docContent}\n"""\n\nHelp the user write, edit, or improve their document. If they ask you to rewrite or generate new content, output it so they can easily apply it.`;
    userMessages = [{ role: 'user', content: promptText }];
  } else if (toolType === 'sandbox') {
    const html = document.getElementById('sandboxHtml').value || '';
    const css = document.getElementById('sandboxCss').value || '';
    const js = document.getElementById('sandboxJs').value || '';
    systemContent = `You are the Web Code Sandbox coding assistant. The user's name is ${STATE.settings.userName}. Here is their active code sandbox files:\n\n**index.html:**\n\`\`\`html\n${html}\n\`\`\`\n\n**style.css:**\n\`\`\`css\n${css}\n\`\`\`\n\n**script.js:**\n\`\`\`javascript\n${js}\n\`\`\`\n\nHelp them build their project, design styles, or debug scripts. Always write updated code inside standard markdown code blocks (e.g. \`\`\`html ... \`\`\`, \`\`\`css ... \`\`\`, or \`\`\`javascript ... \`\`\`) so the user can import them into their sandbox.`;
    userMessages = [{ role: 'user', content: promptText }];
  } else if (toolType === 'flowchart') {
    const mermaidCode = document.getElementById('mermaidSource').value || '';
    systemContent = `You are the Flowchart & Mindmap Diagram Assistant. The user's name is ${STATE.settings.userName}. Here is their current Mermaid diagram code:\n\n\`\`\`mermaid\n${mermaidCode}\n\`\`\`\n\nHelp them build, style, or structure their diagrams. If they ask you to design or update the flowchart, write the updated Mermaid diagram code block directly inside a \`\`\`mermaid ... \`\`\` code block.`;
    userMessages = [{ role: 'user', content: promptText }];
  } else if (toolType === 'json') {
    const rawDataText = document.getElementById('jsonInputText').value || '';
    systemContent = `You are the JSON & YAML Parser coding assistant. The user's name is ${STATE.settings.userName}. Here is their current editor text:\n\n"""\n${rawDataText}\n"""\n\nHelp them format, validate, restructure, or convert this object. If you generate code/data structures, return it inside standard markdown code blocks (e.g. \`\`\`json ... \`\`\` or \`\`\`yaml ... \`\`\`).`;
    userMessages = [{ role: 'user', content: promptText }];
  } else if (toolType === 'regex') {
    const pattern = document.getElementById('regexPattern').value || '';
    const subject = document.getElementById('regexSubjectText').value || '';
    systemContent = `You are the Regular Expression Assistant. The user's name is ${STATE.settings.userName}. Here is their current regex configuration:\n\n**Pattern:** \`/${pattern}/\`\n\n**Subject Text:**\n"""\n${subject}\n"""\n\nHelp them build, debug, optimize, or write regex patterns. Explain your logic clearly. If you generate a regex pattern, wrap it inside a code block.`;
    userMessages = [{ role: 'user', content: promptText }];
  } else if (toolType === 'base64') {
    const textareaVal = document.getElementById('base64Textarea').value || '';
    systemContent = `You are the Base64 & DataURI Assistant. The user's name is ${STATE.settings.userName}. Here is the current text in their Base64 editor:\n\n"""\n${textareaVal.substring(0, 1000)}\n""" (Truncated if very long)\n\nHelp them encode, decode, generate DataURIs, or package binary assets. If you output a base64 string or code payload, wrap it inside a code block.`;
    userMessages = [{ role: 'user', content: promptText }];
  } else if (toolType === 'cbt') {
    const situation = document.getElementById('cbtSituationText').value || '';
    const reframed = document.getElementById('cbtReframedText').value || '';
    const currentLogs = JSON.stringify(cbtLogs);
    systemContent = `You are the Therapy and Cognitive Behavioral Therapy (CBT) Assistant. The user's name is ${STATE.settings.userName}. Here is their current journal log: ${currentLogs}\n\nSituation: "${situation}"\nReframed Thought: "${reframed}"\n\nHelp them analyze cognitive distortions (like catastrophizing, should statements, or emotional reasoning), suggest reframed perspectives, and support their self-reflection calmly and empathetically.`;
    userMessages = [{ role: 'user', content: promptText }];
  } else if (toolType === 'color') {
    const baseHex = document.getElementById('colorBaseInput').value || '';
    systemContent = `You are the UI Graphic Design and Theme Assistant. The user's name is ${STATE.settings.userName}. Their active base color is ${baseHex}.\n\nHelp them build color palettes, suggest primary/secondary combos, check WCAG accessibility contrast, and structure beautiful CSS theme configurations.`;
    userMessages = [{ role: 'user', content: promptText }];
  } else if (toolType === 'diff') {
    const draftA = document.getElementById('diffTextA').value || '';
    const draftB = document.getElementById('diffTextB').value || '';
    systemContent = `You are the Diff & Merge Assistant. The user's name is ${STATE.settings.userName}. They are comparing two texts:\n\n**Draft A:**\n"""\n${draftA}\n"""\n\n**Draft B:**\n"""\n${draftB}\n"""\n\nHelp them compare lines, write changelogs, merge edits, or resolve syntax conflicts.`;
    userMessages = [{ role: 'user', content: promptText }];
  }
  
  const apiMessages = [
    { role: 'system', content: systemContent },
    ...userMessages
  ];
  
  let assistantText = '';
  const startTime = Date.now();
  let tokensPrompt = 0;
  let tokensCompletion = 0;
  let docWriteOffset = null;
  
  try {
    const response = await fetch('./api/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${STATE.settings.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: STATE.settings.selectedModel,
        messages: apiMessages,
        temperature: 0.7,
        max_tokens: 1500,
        stream: true
      })
    });
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let bufferStr = '';
    let firstToken = true;
    
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      bufferStr += decoder.decode(value, { stream: true });
      const lines = bufferStr.split('\n');
      bufferStr = lines.pop() || '';
      
      for (let line of lines) {
        line = line.trim();
        if (!line || line === 'data: [DONE]') continue;
        
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.usage) {
              tokensPrompt = data.usage.prompt_tokens || 0;
              tokensCompletion = data.usage.completion_tokens || 0;
            }
            const token = data.choices?.[0]?.delta?.content || data.choices?.[0]?.delta?.reasoning_content || '';
            if (token) {
              if (firstToken) {
                assistantBubble.innerHTML = '';
                firstToken = false;
              }
              assistantText += token;
              assistantBubble.innerHTML = `
                <div class="msg-text-content" data-raw="${escapeHtml(assistantText)}">
                  ${formatMessageContent(assistantText)}
                </div>
              `;
              logEl.scrollTop = logEl.scrollHeight;
              
              // Stream directly into doc writer paper sheet
              if (toolType === 'doc') {
                const docTextarea = document.getElementById('docContent');
                if (docTextarea) {
                  let finalBodyText = assistantText;
                  if (finalBodyText.includes('<think>')) {
                    const parts = finalBodyText.split('</think>');
                    if (parts.length > 1) {
                      finalBodyText = parts.slice(1).join('</think>').trim();
                    } else {
                      finalBodyText = '';
                    }
                  }
                  if (finalBodyText) {
                    if (docWriteOffset === null) {
                      docWriteOffset = docTextarea.value.length;
                      if (docWriteOffset > 0) {
                        docTextarea.value += "\n\n";
                        docWriteOffset = docTextarea.value.length;
                      }
                    }
                    docTextarea.value = docTextarea.value.substring(0, docWriteOffset) + finalBodyText;
                    docTextarea.scrollTop = docTextarea.scrollHeight;
                  }
                }
              }
            }
          } catch (e) {}
        }
      }
    }
    
    // Formatting final
    assistantBubble.innerHTML = `
      <div class="msg-text-content" data-raw="${escapeHtml(assistantText)}">
        ${formatMessageContent(assistantText)}
      </div>
    `;
    logEl.scrollTop = logEl.scrollHeight;
    
    // Highlight codes inside bubble
    Prism.highlightAllUnder(assistantBubble);
    
    // Auto-apply Code Sandbox or CSV Grid cell data at the end of the stream
    if (toolType === 'sandbox') {
      const htmlCode = extractCodeBlock(assistantText, 'html');
      const cssCode = extractCodeBlock(assistantText, 'css');
      const jsCode = extractCodeBlock(assistantText, 'js');
      let appliedCount = 0;
      
      if (htmlCode) {
        document.getElementById('sandboxHtml').value = htmlCode;
        appliedCount++;
      }
      if (cssCode) {
        document.getElementById('sandboxCss').value = cssCode;
        appliedCount++;
      }
      if (jsCode) {
        document.getElementById('sandboxJs').value = jsCode;
        appliedCount++;
      }
      
      if (appliedCount > 0) {
        const runBtn = document.getElementById('sandboxRunBtn');
        if (runBtn) runBtn.click();
      }
    } else if (toolType === 'csv') {
      const parsedMatrix = parseMarkdownTableToMatrix(assistantText);
      if (parsedMatrix) {
        csvMatrix = parsedMatrix;
        renderCsvGrid();
      }
    } else if (toolType === 'flowchart') {
      const diagramCode = extractCodeBlock(assistantText, 'mermaid');
      if (diagramCode) {
        document.getElementById('mermaidSource').value = diagramCode;
        renderMermaidDiagram();
      }
    } else if (toolType === 'json') {
      const jsonCode = extractCodeBlock(assistantText, 'json');
      const yamlCode = extractCodeBlock(assistantText, 'yaml');
      if (jsonCode) {
        document.getElementById('jsonInputText').value = jsonCode;
      } else if (yamlCode) {
        document.getElementById('jsonInputText').value = yamlCode;
      } else {
        const cleanReply = assistantText.trim();
        if (cleanReply.startsWith('{') || cleanReply.startsWith('[')) {
          document.getElementById('jsonInputText').value = cleanReply;
        }
      }
    } else if (toolType === 'regex') {
      const patternCode = extractCodeBlock(assistantText, 'regex') || extractCodeBlock(assistantText, 'javascript') || extractCodeBlock(assistantText, 'js');
      if (patternCode) {
        const regexMatch = patternCode.match(/^\/(.*?)\/([gims]*)$/);
        if (regexMatch) {
          document.getElementById('regexPattern').value = regexMatch[1];
          if (regexMatch[2].includes('g')) document.getElementById('regexFlagG').checked = true;
          if (regexMatch[2].includes('i')) document.getElementById('regexFlagI').checked = true;
          if (regexMatch[2].includes('m')) document.getElementById('regexFlagM').checked = true;
        } else {
          const lines = patternCode.split('\n');
          if (lines.length === 1) {
            document.getElementById('regexPattern').value = patternCode;
          }
        }
      } else {
        const cleanReply = assistantText.trim();
        if (cleanReply.length < 60 && !cleanReply.includes('\n') && cleanReply.startsWith('/') && cleanReply.endsWith('/')) {
          const regexMatch = cleanReply.match(/^\/(.*?)\/([gims]*)$/);
          if (regexMatch) {
            document.getElementById('regexPattern').value = regexMatch[1];
          }
        }
      }
    } else if (toolType === 'base64') {
      const b64Code = extractCodeBlock(assistantText, 'base64') || extractCodeBlock(assistantText, 'text') || extractCodeBlock(assistantText, 'html');
      if (b64Code) {
        document.getElementById('base64Textarea').value = b64Code;
      }
    }
    
    // Record stats
    const latency = Date.now() - startTime;
    if (tokensPrompt === 0) {
      tokensPrompt = Math.round(JSON.stringify(apiMessages).length / 4);
    }
    if (tokensCompletion === 0) {
      tokensCompletion = Math.round(assistantText.length / 4);
    }
    recordApiRequestStat(STATE.settings.selectedModel, 'Success', tokensPrompt, tokensCompletion, latency);
    
    // Append context actions
    appendToolActions(toolType, assistantBubble, assistantText);
    
  } catch (err) {
    assistantBubble.innerHTML = `<span class="text-danger">Error: ${err.message}</span>`;
    const latency = Date.now() - startTime;
    recordApiRequestStat(STATE.settings.selectedModel, 'Failed', 0, 0, latency);
  } finally {
    logEl.scrollTop = logEl.scrollHeight;
  }
}

function appendToolActions(toolType, bubbleEl, content) {
  if (toolType === 'doc') {
    const applyBtn = document.createElement('button');
    applyBtn.className = 'apply-content-btn';
    applyBtn.innerHTML = `<span class="material-symbols-outlined" style="font-size:14px;">description</span> Apply to Doc`;
    applyBtn.onclick = function() { window.applyDocText(applyBtn); };
    bubbleEl.appendChild(applyBtn);
  } else if (toolType === 'sandbox') {
    if (extractCodeBlock(content, 'html')) {
      const btn = document.createElement('button');
      btn.className = 'apply-content-btn';
      btn.style.marginRight = '8px';
      btn.innerHTML = `<span class="material-symbols-outlined" style="font-size:14px;">html</span> Apply HTML`;
      btn.onclick = function() { window.applySandboxCode(btn, 'html'); };
      bubbleEl.appendChild(btn);
    }
    if (extractCodeBlock(content, 'css')) {
      const btn = document.createElement('button');
      btn.className = 'apply-content-btn';
      btn.style.marginRight = '8px';
      btn.innerHTML = `<span class="material-symbols-outlined" style="font-size:14px;">css</span> Apply CSS`;
      btn.onclick = function() { window.applySandboxCode(btn, 'css'); };
      bubbleEl.appendChild(btn);
    }
    if (extractCodeBlock(content, 'js') || extractCodeBlock(content, 'javascript')) {
      const btn = document.createElement('button');
      btn.className = 'apply-content-btn';
      btn.innerHTML = `<span class="material-symbols-outlined" style="font-size:14px;">javascript</span> Apply JS`;
      btn.onclick = function() { window.applySandboxCode(btn, 'js'); };
      bubbleEl.appendChild(btn);
    }
  } else if (toolType === 'flowchart') {
    if (extractCodeBlock(content, 'mermaid')) {
      const btn = document.createElement('button');
      btn.className = 'apply-content-btn';
      btn.innerHTML = `<span class="material-symbols-outlined" style="font-size:14px;">schema</span> Apply Diagram`;
      btn.onclick = function() { window.applyMermaidDiagram(btn); };
      bubbleEl.appendChild(btn);
    }
  } else if (toolType === 'json') {
    if (extractCodeBlock(content, 'json') || extractCodeBlock(content, 'yaml') || content.trim().startsWith('{') || content.trim().startsWith('[')) {
      const btn = document.createElement('button');
      btn.className = 'apply-content-btn';
      btn.innerHTML = `<span class="material-symbols-outlined" style="font-size:14px;">code_blocks</span> Apply Data`;
      btn.onclick = function() { window.applyJsonData(btn); };
      bubbleEl.appendChild(btn);
    }
  } else if (toolType === 'regex') {
    const pattern = extractCodeBlock(content, 'regex') || extractCodeBlock(content, 'javascript') || extractCodeBlock(content, 'js') || (content.trim().startsWith('/') && content.trim().endsWith('/'));
    if (pattern) {
      const btn = document.createElement('button');
      btn.className = 'apply-content-btn';
      btn.innerHTML = `<span class="material-symbols-outlined" style="font-size:14px;">find_replace</span> Apply Pattern`;
      btn.onclick = function() { window.applyRegexPattern(btn); };
      bubbleEl.appendChild(btn);
    }
  } else if (toolType === 'base64') {
    const b64 = extractCodeBlock(content, 'base64') || extractCodeBlock(content, 'text');
    if (b64 || content.length > 20) {
      const btn = document.createElement('button');
      btn.className = 'apply-content-btn';
      btn.innerHTML = `<span class="material-symbols-outlined" style="font-size:14px;">lock</span> Apply Base64`;
      btn.onclick = function() { window.applyBase64Data(btn); };
      bubbleEl.appendChild(btn);
    }
  } else if (toolType === 'cbt') {
    const btn = document.createElement('button');
    btn.className = 'apply-content-btn';
    btn.innerHTML = `<span class="material-symbols-outlined" style="font-size:14px;">psychology</span> Apply Reframed Thought`;
    btn.onclick = function() { window.applyCbtReframed(btn); };
    bubbleEl.appendChild(btn);
  } else if (toolType === 'color') {
    const btn = document.createElement('button');
    btn.className = 'apply-content-btn';
    btn.innerHTML = `<span class="material-symbols-outlined" style="font-size:14px;">palette</span> Apply Base Color`;
    btn.onclick = function() { window.applyColorPalette(btn); };
    bubbleEl.appendChild(btn);
  } else if (toolType === 'diff') {
    const btn = document.createElement('button');
    btn.className = 'apply-content-btn';
    btn.innerHTML = `<span class="material-symbols-outlined" style="font-size:14px;">merge</span> Apply to Draft B`;
    btn.onclick = function() { window.applyDiffDraft(btn); };
    bubbleEl.appendChild(btn);
  }
}

function appendToolAiMessage(logEl, role, content) {
  const bubble = document.createElement('div');
  bubble.className = `tool-ai-msg ${role}`;
  
  let html = '';
  if (role === 'user') {
    html = `<div class="msg-text-content">${escapeHtml(content)}</div>`;
  } else {
    const formatted = formatMessageContent(content);
    html = `<div class="msg-text-content" data-raw="${escapeHtml(content)}">${formatted}</div>`;
  }
  
  bubble.innerHTML = html;
  logEl.appendChild(bubble);
  logEl.scrollTop = logEl.scrollHeight;
  return bubble;
}

function compileCsvToMarkdownTable() {
  if (!csvMatrix || csvMatrix.length === 0) return '';
  let md = '| ' + csvMatrix[0].join(' | ') + ' |\n';
  md += '| ' + csvMatrix[0].map(() => '---').join(' | ') + ' |\n';
  for (let i = 1; i < csvMatrix.length; i++) {
    md += '| ' + csvMatrix[i].join(' | ') + ' |\n';
  }
  return md;
}

function extractCodeBlock(text, lang) {
  const searchLang = lang === 'js' ? '(?:js|javascript)' : lang;
  const regex = new RegExp('```' + searchLang + '\\n([\\s\\S]*?)```', 'i');
  const match = text.match(regex);
  if (match && match[1]) {
    return match[1].trim();
  }
  return null;
}

function parseMarkdownTableToMatrix(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(l => l.startsWith('|'));
  if (lines.length < 2) return null;
  
  const matrix = [];
  lines.forEach((line, index) => {
    if (index === 1 && line.includes('---')) return;
    const cells = line.split('|')
      .map(c => c.trim())
      .slice(1, -1);
    matrix.push(cells);
  });
  return matrix.length > 0 ? matrix : null;
}

window.applySandboxCode = function(btnEl, lang) {
  const msgBubble = btnEl.closest('.tool-ai-msg');
  if (!msgBubble) return;
  const container = msgBubble.querySelector('.msg-text-content');
  if (!container) return;
  const bubbleText = container.getAttribute('data-raw');
  const code = extractCodeBlock(bubbleText, lang);
  if (code) {
    if (lang === 'html') {
      document.getElementById('sandboxHtml').value = code;
      alert("Applied HTML code to Sandbox!");
    } else if (lang === 'css') {
      document.getElementById('sandboxCss').value = code;
      alert("Applied CSS code to Sandbox!");
    } else if (lang === 'js') {
      document.getElementById('sandboxJs').value = code;
      alert("Applied JS code to Sandbox!");
    }
    
    const runBtn = document.getElementById('sandboxRunBtn');
    if (runBtn) runBtn.click();
    
    const tabBtn = document.querySelector(`.sandbox-tabs button[data-lang="${lang}"]`);
    if (tabBtn) tabBtn.click();
  } else {
    alert("Could not find " + lang.toUpperCase() + " code block inside AI response.");
  }
};

window.applyDocText = function(btnEl) {
  const msgBubble = btnEl.closest('.tool-ai-msg');
  if (!msgBubble) return;
  const container = msgBubble.querySelector('.msg-text-content');
  if (!container) return;
  const bubbleText = container.getAttribute('data-raw');
  const cleaned = bubbleText.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  const docTextarea = document.getElementById('docContent');
  if (docTextarea) {
    docTextarea.value = cleaned;
    alert("Applied response content to Document Crafter sheet!");
  }
};

window.applyMermaidDiagram = function(btnEl) {
  const msgBubble = btnEl.closest('.tool-ai-msg');
  if (!msgBubble) return;
  const container = msgBubble.querySelector('.msg-text-content');
  if (!container) return;
  const bubbleText = container.getAttribute('data-raw');
  const code = extractCodeBlock(bubbleText, 'mermaid');
  if (code) {
    document.getElementById('mermaidSource').value = code;
    renderMermaidDiagram();
    alert("Applied Mermaid code to Flowchart Maker!");
  }
};

window.applyJsonData = function(btnEl) {
  const msgBubble = btnEl.closest('.tool-ai-msg');
  if (!msgBubble) return;
  const container = msgBubble.querySelector('.msg-text-content');
  if (!container) return;
  const bubbleText = container.getAttribute('data-raw');
  const jsonCode = extractCodeBlock(bubbleText, 'json');
  const yamlCode = extractCodeBlock(bubbleText, 'yaml');
  const val = jsonCode || yamlCode || bubbleText.trim();
  document.getElementById('jsonInputText').value = val;
  alert("Applied data object to Editor!");
};

window.applyRegexPattern = function(btnEl) {
  const msgBubble = btnEl.closest('.tool-ai-msg');
  if (!msgBubble) return;
  const container = msgBubble.querySelector('.msg-text-content');
  if (!container) return;
  const bubbleText = container.getAttribute('data-raw');
  
  const patternCode = extractCodeBlock(bubbleText, 'regex') || extractCodeBlock(bubbleText, 'javascript') || extractCodeBlock(bubbleText, 'js');
  let targetPattern = patternCode || bubbleText.trim();
  
  const regexMatch = targetPattern.match(/^\/(.*?)\/([gims]*)$/);
  if (regexMatch) {
    document.getElementById('regexPattern').value = regexMatch[1];
    if (regexMatch[2].includes('g')) document.getElementById('regexFlagG').checked = true;
    if (regexMatch[2].includes('i')) document.getElementById('regexFlagI').checked = true;
    if (regexMatch[2].includes('m')) document.getElementById('regexFlagM').checked = true;
    alert("Applied pattern and flags to Regex Tester!");
  } else {
    const lines = targetPattern.split('\n');
    if (lines.length === 1) {
      document.getElementById('regexPattern').value = targetPattern;
      alert("Applied pattern to Regex Tester!");
    } else {
      document.getElementById('regexPattern').value = lines[0].trim();
      alert("Applied first line of code as pattern to Regex Tester!");
    }
  }
  
  const runRegexBtn = document.getElementById('runRegexBtn');
  if (runRegexBtn) runRegexBtn.click();
};

window.applyBase64Data = function(btnEl) {
  const msgBubble = btnEl.closest('.tool-ai-msg');
  if (!msgBubble) return;
  const container = msgBubble.querySelector('.msg-text-content');
  if (!container) return;
  const bubbleText = container.getAttribute('data-raw');
  
  const b64Code = extractCodeBlock(bubbleText, 'base64') || extractCodeBlock(bubbleText, 'text') || extractCodeBlock(bubbleText, 'html');
  const val = b64Code || bubbleText.trim();
  
  document.getElementById('base64Textarea').value = val;
  alert("Applied Base64 content to Editor!");
};

window.applyCbtReframed = function(btnEl) {
  const msgBubble = btnEl.closest('.tool-ai-msg');
  if (!msgBubble) return;
  const container = msgBubble.querySelector('.msg-text-content');
  if (!container) return;
  const bubbleText = container.getAttribute('data-raw');
  
  const reframedCode = extractCodeBlock(bubbleText, 'text') || bubbleText.trim();
  document.getElementById('cbtReframedText').value = reframedCode;
  alert("Applied reframed thought to CBT Journal!");
};

window.applyColorPalette = function(btnEl) {
  const msgBubble = btnEl.closest('.tool-ai-msg');
  if (!msgBubble) return;
  const container = msgBubble.querySelector('.msg-text-content');
  if (!container) return;
  const bubbleText = container.getAttribute('data-raw');
  
  const hexMatch = bubbleText.match(/#[0-9A-F]{6}/i);
  if (hexMatch) {
    document.getElementById('colorBaseInput').value = hexMatch[0];
    document.getElementById('colorHexText').value = hexMatch[0];
    generatePaletteScale(hexMatch[0]);
    alert(`Applied hex base color ${hexMatch[0]} to Swatch Generator!`);
  } else {
    alert("Could not find any Hex color code inside the AI response.");
  }
};

window.applyDiffDraft = function(btnEl) {
  const msgBubble = btnEl.closest('.tool-ai-msg');
  if (!msgBubble) return;
  const container = msgBubble.querySelector('.msg-text-content');
  if (!container) return;
  const bubbleText = container.getAttribute('data-raw');
  
  const draftCode = extractCodeBlock(bubbleText, 'text') || extractCodeBlock(bubbleText, 'javascript') || extractCodeBlock(bubbleText, 'html') || bubbleText.trim();
  document.getElementById('diffTextB').value = draftCode;
  alert("Applied text content to Draft B!");
};

window.exportActiveChat = function(format) {
  const thread = STATE.threads.find(t => t.id === STATE.activeThreadId);
  if (!thread || thread.messages.length === 0) {
    alert("No messages to export.");
    return;
  }
  
  const title = thread.title || "chat-transcript";
  
  if (format === 'txt') {
    let txt = `CHAT TRANSCRIPT: ${title}\n`;
    txt += `Generated on: ${new Date().toLocaleString()}\n`;
    txt += `==================================================\n\n`;
    
    thread.messages.forEach(msg => {
      const roleName = msg.role === 'user' ? (STATE.settings.userName || 'User') : 'Assistant';
      const cleanContent = msg.content.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      txt += `${roleName.toUpperCase()}:\n${cleanContent}\n\n`;
      txt += `--------------------------------------------------\n\n`;
    });
    
    downloadFileBlob(txt, `${title}.txt`, "text/plain");
  } else if (format === 'md') {
    let md = `# Chat Transcript: ${title}\n\n`;
    md += `*Generated on: ${new Date().toLocaleString()}*\n\n`;
    md += `---\n\n`;
    
    thread.messages.forEach(msg => {
      const roleName = msg.role === 'user' ? `**${STATE.settings.userName || 'User'}**` : `**Assistant**`;
      let cleanContent = msg.content;
      if (cleanContent.includes('<think>')) {
        const parts = cleanContent.split('</think>');
        if (parts.length > 1) {
          const thoughts = parts[0].replace('<think>', '').trim();
          const body = parts.slice(1).join('</think>').trim();
          cleanContent = `> *Reasoning thoughts:*\n> ${thoughts.split('\n').join('\n> ')}\n\n${body}`;
        }
      }
      md += `### ${roleName}\n\n${cleanContent}\n\n---\n\n`;
    });
    
    downloadFileBlob(md, `${title}.md`, "text/markdown");
  } else if (format === 'pdf') {
    window.print();
  }
};

function downloadFileBlob(content, filename, contentType) {
  let blob;
  if (content instanceof Blob) {
    blob = content;
  } else if (typeof content === 'string' && content.startsWith('data:')) {
    try {
      const parts = content.split(',');
      const byteString = atob(parts[1]);
      const mimeString = parts[0].split(':')[1].split(';')[0];
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
      }
      blob = new Blob([ab], { type: mimeString });
    } catch (err) {
      console.error("Failed to parse data URL to blob", err);
      blob = new Blob([content], { type: contentType + ";charset=utf-8" });
    }
  } else {
    blob = new Blob([content], { type: contentType + ";charset=utf-8" });
  }
  
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
