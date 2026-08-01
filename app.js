'use strict';

/* ============================================================
   TEACHER SETTINGS — edit these values before deployment.
   ============================================================ */
const SITE_CONFIG = Object.freeze({
  courseTitle: 'CSDC101 · Fundamentals of Programming',
  activityTitle: 'Nickelodeon Coding Kickoff',
  institution: 'Ateneo de Naga University',
  issuerName: 'Ian Peter L. Lastimosa',
  requiredWins: 1,
  maxProofSizeMB: 12,
  completionStorageKey: 'csdc101-coding-kickoff-completion-v1'
});

const $ = (selector) => document.querySelector(selector);

const elements = {
  courseLabel: $('#courseLabel'),
  footerCourse: $('#footerCourse'),
  footerIssuer: $('#footerIssuer'),
  gameFrame: $('#gameFrame'),
  gameFrameWrap: $('#gameFrameWrap'),
  gameStatus: $('#gameStatus'),
  reloadGame: $('#reloadGame'),
  fullscreenGame: $('#fullscreenGame'),
  completionBanner: $('#completionBanner'),
  completionTitle: $('#completionTitle'),
  completionMessage: $('#completionMessage'),
  certificateForm: $('#certificateForm'),
  studentName: $('#studentName'),
  studentSection: $('#studentSection'),
  proofImage: $('#proofImage'),
  proofPreview: $('#proofPreview'),
  proofPreviewImage: $('#proofPreviewImage'),
  proofFileName: $('#proofFileName'),
  proofFileDetails: $('#proofFileDetails'),
  removeProof: $('#removeProof'),
  attestation: $('#attestation'),
  generateCertificate: $('#generateCertificate'),
  formHint: $('#formHint'),
  recordsSection: $('#recordsSection'),
  certificateCanvas: $('#certificateCanvas'),
  receiptCanvas: $('#receiptCanvas'),
  certificatePreview: $('#certificatePreview'),
  receiptPreview: $('#receiptPreview'),
  downloadCertificate: $('#downloadCertificate'),
  downloadReceipt: $('#downloadReceipt'),
  resetActivity: $('#resetActivity'),
  toast: $('#toast'),
  steps: [...document.querySelectorAll('.step')]
};

const state = {
  bridgeConnected: false,
  bridgeTimer: null,
  wins: 0,
  completedAt: null,
  proofFile: null,
  proofImageElement: null,
  proofObjectUrl: null,
  recordId: null,
  generatedName: '',
  generatedSection: ''
};

function initialize() {
  elements.courseLabel.textContent = SITE_CONFIG.courseTitle;
  elements.footerCourse.textContent = SITE_CONFIG.courseTitle;
  elements.footerIssuer.textContent = SITE_CONFIG.issuerName;

  restoreCompletion();
  bindEvents();
  updateCompletionUI();
  updateFormState();
  startBridgePolling();
}

function bindEvents() {
  elements.gameFrame.addEventListener('load', () => {
    state.bridgeConnected = false;
    setGameStatus('waiting', 'Game loaded. Connecting completion detector…');
    startBridgePolling();
  });

  elements.reloadGame.addEventListener('click', () => {
    elements.gameFrame.src = `game/index.html?restart=${Date.now()}`;
    setGameStatus('waiting', 'Restarting the game…');
  });

  elements.fullscreenGame.addEventListener('click', async () => {
    try {
      if (!document.fullscreenElement) {
        await elements.gameFrameWrap.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      showToast('Full-screen mode is not available in this browser.');
    }
  });

  [elements.studentName, elements.studentSection, elements.attestation].forEach((element) => {
    element.addEventListener('input', updateFormState);
    element.addEventListener('change', updateFormState);
  });

  elements.proofImage.addEventListener('change', handleProofSelection);
  elements.removeProof.addEventListener('click', clearProof);
  elements.certificateForm.addEventListener('submit', generateRecords);
  elements.downloadCertificate.addEventListener('click', () => {
    downloadCanvas(elements.certificateCanvas, `${safeFilename(state.generatedName)}-certificate.png`);
  });
  elements.downloadReceipt.addEventListener('click', () => {
    downloadCanvas(elements.receiptCanvas, `${safeFilename(state.generatedName)}-proof-receipt.png`);
  });
  elements.resetActivity.addEventListener('click', resetActivity);
}

function startBridgePolling() {
  window.clearInterval(state.bridgeTimer);
  let attempts = 0;

  state.bridgeTimer = window.setInterval(() => {
    attempts += 1;
    try {
      const gameWindow = elements.gameFrame.contentWindow;
      const sdk = gameWindow && gameWindow.nick_sdk;
      if (sdk && typeof sdk.setGameEventHandler === 'function') {
        sdk.setGameEventHandler(handleGameEvent);
        state.bridgeConnected = true;
        window.clearInterval(state.bridgeTimer);
        setGameStatus('ready', 'Completion detector connected. Play the game normally.');
      }
    } catch (error) {
      // Access can briefly fail while the frame is navigating. Polling continues.
    }

    if (attempts >= 80 && !state.bridgeConnected) {
      window.clearInterval(state.bridgeTimer);
      setGameStatus('error', 'The game opened, but automatic completion detection could not connect. Restart the game and try again.');
    }
  }, 500);
}

function handleGameEvent(event) {
  if (!event || typeof event !== 'object') return;

  const eventName = String(event.eventName || '');
  const eventValue = String(event.params ?? '').toLowerCase();

  if (eventName === 'onLoadingEnd') {
    setGameStatus('ready', 'Game ready. Complete a successful round to unlock the certificate.');
  }

  if (eventName === 'onGameOver' && eventValue === 'win') {
    state.wins += 1;
    if (state.wins >= SITE_CONFIG.requiredWins && !state.completedAt) {
      state.completedAt = new Date();
      persistCompletion();
      updateCompletionUI();
      updateFormState();
      showToast('Successful round detected. Your certificate form is now unlocked.');
      elements.studentName.focus({ preventScroll: true });
      elements.completionBanner.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (state.completedAt) {
      showToast('Another successful round was detected.');
    }
  }

  if (eventName === 'onGameOver' && eventValue === 'lose') {
    setGameStatus('ready', 'Round finished. Try again and complete the goal to unlock your certificate.');
  }
}

function persistCompletion() {
  const payload = {
    wins: state.wins,
    completedAt: state.completedAt ? state.completedAt.toISOString() : null
  };
  try {
    window.sessionStorage.setItem(SITE_CONFIG.completionStorageKey, JSON.stringify(payload));
  } catch (error) {
    // Storage may be unavailable in privacy-restricted or embedded contexts.
  }
}

function restoreCompletion() {
  try {
    const raw = window.sessionStorage.getItem(SITE_CONFIG.completionStorageKey);
    if (!raw) return;
    const payload = JSON.parse(raw);
    state.wins = Number(payload.wins) || 0;
    state.completedAt = payload.completedAt ? new Date(payload.completedAt) : null;
  } catch (error) {
    try { window.sessionStorage.removeItem(SITE_CONFIG.completionStorageKey); } catch (storageError) {}
  }
}

function resetActivity() {
  try { window.sessionStorage.removeItem(SITE_CONFIG.completionStorageKey); } catch (error) {}
  state.wins = 0;
  state.completedAt = null;
  state.recordId = null;
  elements.recordsSection.hidden = true;
  clearProof();
  elements.certificateForm.reset();
  updateCompletionUI();
  updateFormState();
  showToast('The local completion record has been reset.');
}

function updateCompletionUI() {
  const completed = Boolean(state.completedAt);
  elements.completionBanner.classList.toggle('completion-banner--locked', !completed);
  elements.completionBanner.classList.toggle('completion-banner--unlocked', completed);
  elements.completionBanner.querySelector('.completion-banner__icon').textContent = completed ? '✓' : '⌁';

  if (completed) {
    elements.completionTitle.textContent = 'Successful round detected';
    elements.completionMessage.textContent = `Completed ${formatDateTime(state.completedAt)}. Add your details and proof image below.`;
  } else {
    elements.completionTitle.textContent = 'Certificate locked';
    elements.completionMessage.textContent = `Complete ${SITE_CONFIG.requiredWins} successful game round${SITE_CONFIG.requiredWins === 1 ? '' : 's'} to continue.`;
  }

  updateSteps();
}

function updateSteps() {
  const completed = Boolean(state.completedAt);
  const proofReady = Boolean(state.proofFile);
  const recordsReady = !elements.recordsSection.hidden;

  elements.steps.forEach((step) => step.classList.remove('step--active', 'step--done'));

  const [playStep, proofStep, certificateStep] = elements.steps;
  if (!completed) {
    playStep.classList.add('step--active');
  } else {
    playStep.classList.add('step--done');
    if (!proofReady) proofStep.classList.add('step--active');
    else proofStep.classList.add('step--done');

    if (recordsReady) certificateStep.classList.add('step--done');
    else if (proofReady) certificateStep.classList.add('step--active');
  }
}

async function handleProofSelection(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) {
    clearProof();
    return;
  }

  const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);
  const maxBytes = SITE_CONFIG.maxProofSizeMB * 1024 * 1024;

  if (!allowedTypes.has(file.type)) {
    clearProof();
    showToast('Please choose a PNG, JPG, or WebP image.');
    return;
  }

  if (file.size > maxBytes) {
    clearProof();
    showToast(`The proof image must be ${SITE_CONFIG.maxProofSizeMB} MB or smaller.`);
    return;
  }

  try {
    const image = await loadImageFile(file);
    clearProofObjectUrl();
    state.proofFile = file;
    state.proofImageElement = image.element;
    state.proofObjectUrl = image.url;

    elements.proofPreviewImage.src = image.url;
    elements.proofFileName.textContent = file.name;
    elements.proofFileDetails.textContent = `${formatFileSize(file.size)} · ${image.element.naturalWidth} × ${image.element.naturalHeight}px`;
    elements.proofPreview.hidden = false;
    updateFormState();
    updateSteps();
  } catch (error) {
    clearProof();
    showToast('That image could not be read. Please choose another file.');
  }
}

function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({ element: image, url });
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image load failed'));
    };
    image.src = url;
  });
}

function clearProof() {
  clearProofObjectUrl();
  state.proofFile = null;
  state.proofImageElement = null;
  elements.proofImage.value = '';
  elements.proofPreview.hidden = true;
  elements.proofPreviewImage.removeAttribute('src');
  updateFormState();
  updateSteps();
}

function clearProofObjectUrl() {
  if (state.proofObjectUrl) {
    URL.revokeObjectURL(state.proofObjectUrl);
    state.proofObjectUrl = null;
  }
}

function updateFormState() {
  const hasCompletion = Boolean(state.completedAt);
  const hasName = elements.studentName.value.trim().length >= 2;
  const hasSection = elements.studentSection.value.trim().length >= 2;
  const hasProof = Boolean(state.proofFile && state.proofImageElement);
  const attested = elements.attestation.checked;
  const ready = hasCompletion && hasName && hasSection && hasProof && attested;

  elements.generateCertificate.disabled = !ready;

  const missing = [];
  if (!hasCompletion) missing.push('successful game completion');
  if (!hasName) missing.push('full name');
  if (!hasSection) missing.push('section');
  if (!hasProof) missing.push('proof image');
  if (!attested) missing.push('confirmation checkbox');

  elements.formHint.textContent = ready
    ? 'Everything is ready. Generate your certificate and proof receipt.'
    : `Still needed: ${missing.join(', ')}.`;
}

function generateRecords(event) {
  event.preventDefault();
  updateFormState();

  if (elements.generateCertificate.disabled) {
    showToast('Please complete every required item first.');
    return;
  }

  state.generatedName = normalizeText(elements.studentName.value, 80);
  state.generatedSection = normalizeText(elements.studentSection.value, 40);
  state.recordId = createRecordId();

  drawCertificate();
  drawProofReceipt();

  elements.certificatePreview.src = elements.certificateCanvas.toDataURL('image/png');
  elements.receiptPreview.src = elements.receiptCanvas.toDataURL('image/png');
  elements.recordsSection.hidden = false;
  updateSteps();
  elements.recordsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  showToast('Your completion records are ready to download.');
}

function drawCertificate() {
  const canvas = elements.certificateCanvas;
  const context = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  const completedAt = state.completedAt || new Date();

  context.clearRect(0, 0, width, height);
  context.fillStyle = '#fffdf7';
  context.fillRect(0, 0, width, height);

  // Decorative field
  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, '#0f172a');
  gradient.addColorStop(0.58, '#1e3a8a');
  gradient.addColorStop(1, '#111827');
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, 176);

  context.fillStyle = '#ff7a1a';
  context.beginPath();
  context.arc(width - 125, 80, 145, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = 'rgba(255,255,255,0.14)';
  for (let x = 34; x < width; x += 52) {
    context.fillRect(x, 28, 2, 115);
  }

  // Borders
  context.strokeStyle = '#0f172a';
  context.lineWidth = 9;
  context.strokeRect(28, 28, width - 56, height - 56);
  context.strokeStyle = '#d5a84b';
  context.lineWidth = 3;
  context.strokeRect(46, 46, width - 92, height - 92);

  drawCenteredText(context, SITE_CONFIG.courseTitle.toUpperCase(), width / 2, 78, {
    font: '700 25px Arial', color: '#dbeafe', letterSpacing: 5
  });
  drawCenteredText(context, SITE_CONFIG.institution, width / 2, 122, {
    font: '600 22px Arial', color: '#ffffff'
  });

  drawCenteredText(context, 'CERTIFICATE', width / 2, 278, {
    font: '800 62px Arial', color: '#0f172a', letterSpacing: 8
  });
  drawCenteredText(context, 'OF COMPLETION', width / 2, 330, {
    font: '700 26px Arial', color: '#b45309', letterSpacing: 6
  });

  drawCenteredText(context, 'This certifies that', width / 2, 430, {
    font: 'italic 31px Georgia', color: '#475569'
  });

  drawFittedCenteredText(context, state.generatedName, width / 2, 552, 1400, {
    preferredSize: 86, minSize: 48, fontFamily: 'Georgia', weight: '700', color: '#111827'
  });

  context.strokeStyle = '#d5a84b';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(285, 588);
  context.lineTo(width - 285, 588);
  context.stroke();

  drawCenteredText(context, 'has successfully completed the interactive game activity', width / 2, 662, {
    font: '29px Arial', color: '#475569'
  });
  drawFittedCenteredText(context, SITE_CONFIG.activityTitle, width / 2, 742, 1320, {
    preferredSize: 52, minSize: 34, fontFamily: 'Arial', weight: '800', color: '#1d4ed8'
  });

  drawCenteredText(context, `Section: ${state.generatedSection}`, width / 2, 814, {
    font: '700 28px Arial', color: '#334155'
  });

  // Metadata and signature areas
  context.strokeStyle = '#94a3b8';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(190, 1036);
  context.lineTo(620, 1036);
  context.moveTo(width - 620, 1036);
  context.lineTo(width - 190, 1036);
  context.stroke();

  drawCenteredText(context, formatLongDate(completedAt), 405, 1008, {
    font: '700 26px Arial', color: '#111827'
  });
  drawCenteredText(context, 'Date completed', 405, 1076, {
    font: '22px Arial', color: '#64748b'
  });

  drawCenteredText(context, SITE_CONFIG.issuerName, width - 405, 1008, {
    font: '700 26px Arial', color: '#111827'
  });
  drawCenteredText(context, 'Instructor', width - 405, 1076, {
    font: '22px Arial', color: '#64748b'
  });

  context.fillStyle = '#f1f5f9';
  roundedRect(context, 610, 1116, 580, 66, 18);
  context.fill();
  drawCenteredText(context, `Record ID: ${state.recordId}`, width / 2, 1158, {
    font: '700 22px "Courier New"', color: '#334155'
  });

  drawCenteredText(context, 'Generated after a successful in-game completion event and learner-supplied proof.', width / 2, 1220, {
    font: '18px Arial', color: '#64748b'
  });
}

function drawProofReceipt() {
  const canvas = elements.receiptCanvas;
  const context = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  const completedAt = state.completedAt || new Date();

  context.clearRect(0, 0, width, height);
  context.fillStyle = '#f8fafc';
  context.fillRect(0, 0, width, height);

  context.fillStyle = '#111827';
  context.fillRect(0, 0, width, 170);
  context.fillStyle = '#2563eb';
  context.fillRect(0, 165, width, 7);

  drawCenteredText(context, 'PROOF OF COMPLETION RECEIPT', width / 2, 78, {
    font: '800 43px Arial', color: '#ffffff', letterSpacing: 3
  });
  drawCenteredText(context, SITE_CONFIG.activityTitle, width / 2, 127, {
    font: '24px Arial', color: '#bfdbfe'
  });

  // Student data card
  context.fillStyle = '#ffffff';
  roundedRect(context, 70, 218, width - 140, 190, 22);
  context.fill();
  context.strokeStyle = '#dfe4ec';
  context.lineWidth = 2;
  context.stroke();

  drawLabelValue(context, 'Learner', state.generatedName, 110, 272, 620);
  drawLabelValue(context, 'Section', state.generatedSection, 830, 272, 610);
  drawLabelValue(context, 'Completed', formatDateTime(completedAt), 110, 347, 620);
  drawLabelValue(context, 'Record ID', state.recordId, 830, 347, 610, 'Courier New');

  // Proof image panel
  context.fillStyle = '#ffffff';
  roundedRect(context, 70, 448, width - 140, 610, 22);
  context.fill();
  context.strokeStyle = '#dfe4ec';
  context.stroke();

  context.fillStyle = '#334155';
  context.font = '800 24px Arial';
  context.fillText('Learner-supplied screenshot or photo', 104, 497);

  const box = { x: 105, y: 530, width: width - 210, height: 480 };
  context.fillStyle = '#e5e7eb';
  roundedRect(context, box.x, box.y, box.width, box.height, 14);
  context.fill();
  drawImageContain(context, state.proofImageElement, box.x, box.y, box.width, box.height, 14);

  drawCenteredText(context, `Source file: ${truncateMiddle(state.proofFile.name, 100)}`, width / 2, 1092, {
    font: '20px Arial', color: '#475569'
  });
  drawCenteredText(context, 'This receipt was generated locally. Submit it together with the certificate through the assigned class channel.', width / 2, 1140, {
    font: '19px Arial', color: '#64748b'
  });
}

function drawLabelValue(context, label, value, x, y, maxWidth, fontFamily = 'Arial') {
  context.fillStyle = '#64748b';
  context.font = '700 18px Arial';
  context.fillText(label.toUpperCase(), x, y);
  context.fillStyle = '#111827';
  fitSingleLine(context, value, x, y + 34, maxWidth, 29, 20, `700`, fontFamily);
}

function drawCenteredText(context, text, x, y, options = {}) {
  const { font = '24px Arial', color = '#111827', letterSpacing = 0 } = options;
  context.save();
  context.font = font;
  context.fillStyle = color;
  context.textAlign = 'center';
  context.textBaseline = 'middle';

  if (!letterSpacing) {
    context.fillText(text, x, y);
  } else {
    const characters = [...text];
    const widths = characters.map((character) => context.measureText(character).width);
    const total = widths.reduce((sum, value) => sum + value, 0) + letterSpacing * Math.max(0, characters.length - 1);
    let cursor = x - total / 2;
    characters.forEach((character, index) => {
      context.fillText(character, cursor + widths[index] / 2, y);
      cursor += widths[index] + letterSpacing;
    });
  }
  context.restore();
}

function drawFittedCenteredText(context, text, x, y, maxWidth, options) {
  let size = options.preferredSize;
  while (size > options.minSize) {
    context.font = `${options.weight} ${size}px ${options.fontFamily}`;
    if (context.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  drawCenteredText(context, text, x, y, {
    font: `${options.weight} ${size}px ${options.fontFamily}`,
    color: options.color
  });
}

function fitSingleLine(context, text, x, y, maxWidth, preferredSize, minSize, weight, fontFamily) {
  let size = preferredSize;
  while (size > minSize) {
    context.font = `${weight} ${size}px "${fontFamily}"`;
    if (context.measureText(text).width <= maxWidth) break;
    size -= 1;
  }
  context.fillText(text, x, y, maxWidth);
}

function roundedRect(context, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

function drawImageContain(context, image, x, y, width, height, radius) {
  if (!image) return;
  const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
  const drawWidth = image.naturalWidth * scale;
  const drawHeight = image.naturalHeight * scale;
  const drawX = x + (width - drawWidth) / 2;
  const drawY = y + (height - drawHeight) / 2;

  context.save();
  roundedRect(context, x, y, width, height, radius);
  context.clip();
  context.fillStyle = '#0f172a';
  context.fillRect(x, y, width, height);
  context.drawImage(image, drawX, drawY, drawWidth, drawHeight);
  context.restore();
}

function downloadCanvas(canvas, filename) {
  canvas.toBlob((blob) => {
    if (!blob) {
      showToast('The image could not be created. Please try again.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}

function createRecordId() {
  const date = new Date();
  const stamp = [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('');
  const random = window.crypto && typeof window.crypto.getRandomValues === 'function'
    ? [...window.crypto.getRandomValues(new Uint8Array(4))].map((value) => value.toString(16).padStart(2, '0')).join('').toUpperCase()
    : Math.random().toString(36).slice(2, 10).toUpperCase();
  return `CK-${stamp}-${random}`;
}

function normalizeText(value, maxLength) {
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function safeFilename(value) {
  const clean = normalizeText(value, 60)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return clean || 'student';
}

function setGameStatus(kind, message) {
  const dot = elements.gameStatus.querySelector('.status-dot');
  dot.className = `status-dot status-dot--${kind}`;
  elements.gameStatus.querySelector('span:last-child').textContent = message;
}

function formatDateTime(date) {
  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(date);
}

function formatLongDate(date) {
  return new Intl.DateTimeFormat('en-PH', {
    year: 'numeric', month: 'long', day: 'numeric'
  }).format(date);
}

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function truncateMiddle(value, maxLength) {
  if (value.length <= maxLength) return value;
  const side = Math.floor((maxLength - 3) / 2);
  return `${value.slice(0, side)}...${value.slice(-side)}`;
}

function pad(value) {
  return String(value).padStart(2, '0');
}

let toastTimer = null;
function showToast(message) {
  window.clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.hidden = false;
  toastTimer = window.setTimeout(() => {
    elements.toast.hidden = true;
  }, 4200);
}

document.addEventListener('DOMContentLoaded', initialize);
