import { generateAllMaps, imageDataToBlob } from './pbr.js';
import { createZip } from './zip.js';

const $ = (id) => document.getElementById(id);

const state = {
  file: null,
  image: null,
  maps: null,
  busy: false,
};

const MAP_KEYS = ['albedo', 'normal', 'roughness', 'ao', 'height', 'metallic'];
const MAP_NAMES = {
  albedo: 'albedo',
  normal: 'normal',
  roughness: 'roughness',
  ao: 'ao',
  height: 'height',
  metallic: 'metallic',
};

const els = {
  dropZone: $('dropZone'),
  fileInput: $('fileInput'),
  dropEmpty: $('dropEmpty'),
  dropPreview: $('dropPreview'),
  sourcePreview: $('sourcePreview'),
  fileName: $('fileName'),
  fileMeta: $('fileMeta'),
  changeImageBtn: $('changeImageBtn'),
  generateBtn: $('generateBtn'),
  downloadAllBtn: $('downloadAllBtn'),
  statusBadge: $('statusBadge'),
  outputHint: $('outputHint'),
  installBtn: $('installBtn'),
};

const controls = {
  normalStrength: { input: $('normalStrength'), out: $('normalStrengthVal'), fmt: (v) => Number(v).toFixed(1) },
  normalInvertY: { input: $('normalInvertY'), out: $('normalInvertYVal'), fmt: (v) => v ? 'On' : 'Off', bool: true },
  roughnessContrast: { input: $('roughnessContrast'), out: $('roughnessContrastVal'), fmt: (v) => Number(v).toFixed(2) },
  roughnessBias: { input: $('roughnessBias'), out: $('roughnessBiasVal'), fmt: (v) => String(Math.round(Number(v))) },
  roughnessInvert: { input: $('roughnessInvert'), out: $('roughnessInvertVal'), fmt: (v) => v ? 'On' : 'Off', bool: true },
  aoStrength: { input: $('aoStrength'), out: $('aoStrengthVal'), fmt: (v) => Number(v).toFixed(1) },
  heightContrast: { input: $('heightContrast'), out: $('heightContrastVal'), fmt: (v) => Number(v).toFixed(2) },
  metallicThreshold: { input: $('metallicThreshold'), out: $('metallicThresholdVal'), fmt: (v) => String(Math.round(Number(v))) },
};

function readSetting(key) {
  const c = controls[key];
  return c.bool ? c.input.checked : Number(c.input.value);
}

function getSettings() {
  return {
    normalStrength: readSetting('normalStrength'),
    normalInvertY: readSetting('normalInvertY'),
    roughnessContrast: readSetting('roughnessContrast'),
    roughnessBias: readSetting('roughnessBias'),
    roughnessInvert: readSetting('roughnessInvert'),
    aoStrength: readSetting('aoStrength'),
    heightContrast: readSetting('heightContrast'),
    metallicThreshold: readSetting('metallicThreshold'),
  };
}

function setStatus(text, mode = 'ready') {
  els.statusBadge.className = `status-badge ${mode === 'ready' ? '' : mode}`.trim();
  els.statusBadge.innerHTML = `<span class="status-dot"></span> ${text}`;
}

function syncControlOutputs() {
  for (const key of Object.keys(controls)) {
    const c = controls[key];
    const val = c.bool ? c.input.checked : c.input.value;
    c.out.textContent = c.fmt(val);
  }
}

function baseName() {
  if (!state.file?.name) return 'texture';
  return state.file.name.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_').slice(0, 64) || 'texture';
}

function drawImageDataToCanvas(canvas, imageData) {
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const ctx = canvas.getContext('2d');
  ctx.putImageData(imageData, 0, 0);
}

function renderMaps(maps) {
  for (const key of MAP_KEYS) {
    const canvas = document.getElementById(`canvas-${key}`);
    const card = canvas.closest('.map-card');
    drawImageDataToCanvas(canvas, maps[key]);
    card.classList.add('has-image');
    card.querySelector('.dl-btn').disabled = false;
  }
  els.downloadAllBtn.disabled = false;
  els.outputHint.textContent = `${state.image.naturalWidth} × ${state.image.naturalHeight} px · ${MAP_KEYS.length} mapas`;
}

function clearMaps() {
  state.maps = null;
  for (const key of MAP_KEYS) {
    const canvas = document.getElementById(`canvas-${key}`);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    canvas.width = canvas.height = 0;
    const card = canvas.closest('.map-card');
    card.classList.remove('has-image');
    card.querySelector('.dl-btn').disabled = true;
  }
  els.downloadAllBtn.disabled = true;
  els.outputHint.textContent = 'Sube una imagen para comenzar.';
}

async function loadFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    setStatus('Archivo no válido', 'error');
    return;
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.decoding = 'async';
  try {
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('No se pudo cargar la imagen'));
      img.src = url;
    });
  } catch (err) {
    URL.revokeObjectURL(url);
    setStatus(err.message, 'error');
    return;
  }

  state.file = file;
  state.image = img;
  clearMaps();
  els.sourcePreview.src = url;
  els.fileName.textContent = file.name;
  els.fileMeta.textContent = `${img.naturalWidth} × ${img.naturalHeight} · ${(file.size / 1024).toFixed(1)} KB`;
  els.dropEmpty.hidden = true;
  els.dropPreview.hidden = false;
  els.generateBtn.disabled = false;
  setStatus('Imagen cargada', 'ready');
}

async function generate() {
  if (!state.image || state.busy) return;
  state.busy = true;
  els.generateBtn.disabled = true;
  setStatus('Generando mapas…', 'busy');
  // Let UI paint
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const t0 = performance.now();
  try {
    const settings = getSettings();
    const maps = generateAllMaps(state.image, settings);
    state.maps = maps;
    renderMaps(maps);
    const ms = Math.round(performance.now() - t0);
    setStatus(`Listo en ${ms} ms`, 'ready');
  } catch (err) {
    console.error(err);
    setStatus('Error al generar', 'error');
  } finally {
    state.busy = false;
    els.generateBtn.disabled = !state.image;
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadMap(key) {
  if (!state.maps?.[key]) return;
  const blob = await imageDataToBlob(state.maps[key]);
  downloadBlob(blob, `${baseName()}_${MAP_NAMES[key]}.png`);
}

async function downloadAll() {
  if (!state.maps || state.busy) return;
  state.busy = true;
  els.downloadAllBtn.disabled = true;
  setStatus('Empaquetando ZIP…', 'busy');
  try {
    const files = [];
    for (const key of MAP_KEYS) {
      const blob = await imageDataToBlob(state.maps[key]);
      files.push({ name: `${baseName()}_${MAP_NAMES[key]}.png`, blob });
    }
    const zip = await createZip(files);
    downloadBlob(zip, `${baseName()}_pbr_maps.zip`);
    setStatus('ZIP descargado', 'ready');
  } catch (err) {
    console.error(err);
    setStatus('Error al crear ZIP', 'error');
  } finally {
    state.busy = false;
    els.downloadAllBtn.disabled = !state.maps;
  }
}

function bindEvents() {
  els.dropZone.addEventListener('click', (e) => {
    if (e.target.closest('#changeImageBtn')) return;
    els.fileInput.click();
  });
  els.dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.fileInput.click(); }
  });
  els.changeImageBtn.addEventListener('click', (e) => { e.stopPropagation(); els.fileInput.click(); });
  els.fileInput.addEventListener('change', () => {
    const file = els.fileInput.files?.[0];
    if (file) loadFile(file);
    els.fileInput.value = '';
  });

  els.dropZone.addEventListener('dragover', (e) => { e.preventDefault(); els.dropZone.classList.add('dragover'); });
  els.dropZone.addEventListener('dragleave', () => els.dropZone.classList.remove('dragover'));
  els.dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    els.dropZone.classList.remove('dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) loadFile(file);
  });

  els.generateBtn.addEventListener('click', generate);
  els.downloadAllBtn.addEventListener('click', downloadAll);

  document.querySelectorAll('.dl-btn').forEach((btn) => {
    btn.addEventListener('click', () => downloadMap(btn.dataset.download));
  });

  for (const c of Object.values(controls)) {
    const evt = c.bool ? 'change' : 'input';
    c.input.addEventListener(evt, syncControlOutputs);
  }
}

// PWA install prompt
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  els.installBtn.hidden = false;
});
els.installBtn.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice.catch(() => {});
  deferredPrompt = null;
  els.installBtn.hidden = true;
});
window.addEventListener('appinstalled', () => { els.installBtn.hidden = true; deferredPrompt = null; });

async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('./sw.js', { scope: './' });
  } catch (err) {
    console.warn('SW registration failed', err);
  }
}

function init() {
  syncControlOutputs();
  bindEvents();
  clearMaps();
  registerSW();
}

init();
