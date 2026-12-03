import { generateAllMaps, imageDataToBlob } from './pbr.js';
import { createZip } from './zip.js';
import { icon } from './icons.js';
import { PBRViewer } from './viewer3d.js';

const $ = (id) => document.getElementById(id);

const MAPS = [
  { key: 'albedo', name: 'Albedo / Base Color', desc: 'Color base difuso' },
  { key: 'normal', name: 'Normal', desc: 'Tangent space normal map' },
  { key: 'roughness', name: 'Roughness', desc: 'Microsuperficie' },
  { key: 'ao', name: 'Ambient Occlusion', desc: 'Oclusión ambiental' },
  { key: 'height', name: 'Height / Displacement', desc: 'Relieve / desplazamiento' },
  { key: 'metallic', name: 'Metallic', desc: 'Máscara metálica' },
];

const state = {
  file: null,
  image: null,
  maps: null,
  busy: false,
  previewKey: null,
  viewer3D: null,
};

const els = {
  dropZone: $('dropZone'),
  fileInput: $('fileInput'),
  dropEmpty: $('dropEmpty'),
  dropPreview: $('dropPreview'),
  sourcePreview: $('sourcePreview'),
  fileName: $('fileName'),
  sourceMeta: $('sourceMeta'),
  changeImageBtn: $('changeImageBtn'),
  generateBtn: $('generateBtn'),
  downloadAllBtn: $('downloadAllBtn'),
  resetSettingsBtn: $('resetSettingsBtn'),
  statusBadge: $('statusBadge'),
  outputMeta: $('outputMeta'),
  installBtn: $('installBtn'),
  mapsGrid: $('mapsGrid'),
  open3DBtn: $('open3DBtn'),
  // preview modal
  previewModal: $('previewModal'),
  modalBackdrop: $('modalBackdrop'),
  previewTitle: $('previewTitle'),
  previewSub: $('previewSub'),
  previewCanvas: $('previewCanvas'),
  previewDownloadBtn: $('previewDownloadBtn'),
  previewCloseBtn: $('previewCloseBtn'),
  // 3d modal
  viewer3DModal: $('viewer3DModal'),
  viewer3DBackdrop: $('viewer3DBackdrop'),
  viewer3DCloseBtn: $('viewer3DCloseBtn'),
  viewer3DCanvas: $('viewer3DCanvas'),
};

const DEFAULTS = {
  normalStrength: 2.0, normalBlur: 0, normalInvertY: false, normalInvertX: false,
  roughnessContrast: 1.0, roughnessBrightness: 0, roughnessGamma: 1.0, roughnessInvert: true,
  aoStrength: 1.0, aoRadius: 4, aoContrast: 1.0,
  heightContrast: 1.0, heightBrightness: 0, heightBlur: 0, heightInvert: false,
  metallicThreshold: 245, metallicSoftness: 20, metallicInvert: false,
  outputSize: 'original',
};

const controlDefs = {
  normalStrength: { out: 'normalStrengthVal', fmt: v => Number(v).toFixed(1) },
  normalBlur: { out: 'normalBlurVal', fmt: v => String(Math.round(Number(v))) },
  normalInvertY: { out: null, bool: true },
  normalInvertX: { out: null, bool: true },
  roughnessContrast: { out: 'roughnessContrastVal', fmt: v => Number(v).toFixed(2) },
  roughnessBrightness: { out: 'roughnessBrightnessVal', fmt: v => String(Math.round(Number(v))) },
  roughnessGamma: { out: 'roughnessGammaVal', fmt: v => Number(v).toFixed(2) },
  roughnessInvert: { out: null, bool: true },
  aoStrength: { out: 'aoStrengthVal', fmt: v => Number(v).toFixed(2) },
  aoRadius: { out: 'aoRadiusVal', fmt: v => String(Math.round(Number(v))) },
  aoContrast: { out: 'aoContrastVal', fmt: v => Number(v).toFixed(2) },
  heightContrast: { out: 'heightContrastVal', fmt: v => Number(v).toFixed(2) },
  heightBrightness: { out: 'heightBrightnessVal', fmt: v => String(Math.round(Number(v))) },
  heightBlur: { out: 'heightBlurVal', fmt: v => String(Math.round(Number(v))) },
  heightInvert: { out: null, bool: true },
  metallicThreshold: { out: 'metallicThresholdVal', fmt: v => String(Math.round(Number(v))) },
  metallicSoftness: { out: 'metallicSoftnessVal', fmt: v => String(Math.round(Number(v))) },
  metallicInvert: { out: null, bool: true },
  outputSize: { out: 'outputSizeVal', fmt: v => v === 'original' ? 'Original' : `${v} px`, select: true },
};

function getControlValue(key) {
  const el = $(key);
  const def = controlDefs[key];
  if (def.bool) return el.checked;
  if (def.select) return el.value;
  return Number(el.value);
}

function setControlValue(key, value) {
  const el = $(key);
  const def = controlDefs[key];
  if (def.bool) el.checked = !!value;
  else el.value = value;
}

function getSettings() {
  const s = {};
  for (const k of Object.keys(controlDefs)) s[k] = getControlValue(k);
  return s;
}

function syncOutputs() {
  for (const [k, def] of Object.entries(controlDefs)) {
    if (!def.out) continue;
    $(def.out).textContent = def.fmt(getControlValue(k));
  }
}

function setStatus(text, mode = 'ready') {
  els.statusBadge.dataset.state = mode;
  els.statusBadge.querySelector('.status-text').textContent = text;
}

function baseName() {
  if (!state.file?.name) return 'texture';
  return state.file.name.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_').slice(0, 64) || 'texture';
}

function buildMapCards() {
  els.mapsGrid.innerHTML = MAPS.map(m => `
    <article class="map-card" data-map="${m.key}">
      <div class="map-card-header">
        <span class="map-card-title" title="${m.name}">${m.name}</span>
        <div class="map-card-actions">
          <button class="icon-btn" data-action="preview" data-key="${m.key}" title="Vista previa" disabled>${icon('zoomIn',14)}</button>
          <button class="icon-btn" data-action="download" data-key="${m.key}" title="Descargar PNG" disabled>${icon('download',14)}</button>
        </div>
      </div>
      <div class="map-canvas-wrap">
        <canvas id="canvas-${m.key}"></canvas>
        <div class="map-empty">Sin generar</div>
      </div>
      <div class="map-card-footer" id="meta-${m.key}">${m.desc}</div>
    </article>
  `).join('');
}

function drawToCanvas(canvas, imageData) {
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  canvas.getContext('2d').putImageData(imageData, 0, 0);
}

function clearMaps() {
  state.maps = null;
  for (const m of MAPS) {
    const c = document.getElementById(`canvas-${m.key}`);
    c.getContext('2d').clearRect(0, 0, c.width, c.height);
    c.width = 0; c.height = 0;
    const card = c.closest('.map-card');
    card.classList.remove('has-image');
    card.querySelectorAll('[data-action]').forEach(b => b.disabled = true);
    document.getElementById(`meta-${m.key}`).textContent = m.desc;
  }
  els.downloadAllBtn.disabled = true;
  els.open3DBtn.disabled = true;
  els.outputMeta.textContent = 'Carga una imagen y genera los mapas PBR.';
}

function renderMaps(maps, w, h) {
  for (const m of MAPS) {
    const canvas = document.getElementById(`canvas-${m.key}`);
    drawToCanvas(canvas, maps[m.key]);
    const card = canvas.closest('.map-card');
    card.classList.add('has-image');
    card.querySelectorAll('[data-action]').forEach(b => b.disabled = false);
    document.getElementById(`meta-${m.key}`).textContent = `${w} × ${h} px`;
  }
  els.downloadAllBtn.disabled = false;
  els.open3DBtn.disabled = false;
  els.outputMeta.textContent = `${w} × ${h} px · ${MAPS.length} mapas generados`;
}

async function loadFile(file) {
  if (!file || !file.type.startsWith('image/')) { setStatus('Archivo no válido', 'error'); return; }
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
  if (state.image?.src && state.image.src.startsWith('blob:')) URL.revokeObjectURL(state.image.src);
  state.file = file;
  state.image = img;
  clearMaps();
  els.sourcePreview.src = url;
  els.fileName.textContent = file.name;
  els.sourceMeta.textContent = `${img.naturalWidth} × ${img.naturalHeight}`;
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
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const t0 = performance.now();
  try {
    const settings = getSettings();
    const result = generateAllMaps(state.image, settings);
    state.maps = result;
    renderMaps(result, result.width, result.height);
    if (state.viewer3D) state.viewer3D.setMaps(result);
    setStatus(`Generado en ${Math.round(performance.now() - t0)} ms`, 'ready');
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
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function downloadMap(key) {
  if (!state.maps?.[key]) return;
  const blob = await imageDataToBlob(state.maps[key]);
  downloadBlob(blob, `${baseName()}_${key}.png`);
}

async function downloadAll() {
  if (!state.maps || state.busy) return;
  state.busy = true;
  els.downloadAllBtn.disabled = true;
  setStatus('Empaquetando ZIP…', 'busy');
  try {
    const files = [];
    for (const m of MAPS) {
      const blob = await imageDataToBlob(state.maps[m.key]);
      files.push({ name: `${baseName()}_${m.key}.png`, blob });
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

// Preview modal
function openPreview(key) {
  if (!state.maps?.[key]) return;
  state.previewKey = key;
  const map = MAPS.find(m => m.key === key);
  els.previewTitle.textContent = map?.name || key;
  els.previewSub.textContent = `${state.maps.width} × ${state.maps.height} px`;
  drawToCanvas(els.previewCanvas, state.maps[key]);
  els.previewModal.hidden = false;
}
function closePreview() {
  els.previewModal.hidden = true;
  state.previewKey = null;
}

// 3D viewer
function initViewer3D() {
  if (state.viewer3D) return state.viewer3D;
  try {
    state.viewer3D = new PBRViewer(els.viewer3DCanvas);
  } catch (err) {
    console.error(err);
    setStatus(err.message, 'error');
    return null;
  }
  return state.viewer3D;
}

function openViewer3D() {
  if (!state.maps) return;
  const v = initViewer3D();
  if (!v) return;
  v.setMaps(state.maps);
  syncViewer3DControls();
  els.viewer3DModal.hidden = false;
  // start after layout
  requestAnimationFrame(() => { v.resize(); v.start(); });
}
function closeViewer3D() {
  els.viewer3DModal.hidden = true;
  if (state.viewer3D) state.viewer3D.stop();
}

function syncViewer3DControls() {
  const v = state.viewer3D; if (!v) return;
  $('view3DModel').value = v.currentMesh;
  $('view3DLight').value = v.params.lightIntensity;
  $('view3DLightVal').textContent = v.params.lightIntensity.toFixed(2);
  $('view3DExposure').value = v.params.exposure;
  $('view3DExposureVal').textContent = v.params.exposure.toFixed(2);
  $('view3DNormalScale').value = v.params.normalScale;
  $('view3DNormalScaleVal').textContent = v.params.normalScale.toFixed(2);
  $('view3DAOStrength').value = v.params.aoStrength;
  $('view3DAOStrengthVal').textContent = v.params.aoStrength.toFixed(2);
  $('view3DDisplacement').value = v.params.displacement;
  $('view3DDisplacementVal').textContent = v.params.displacement.toFixed(2);
  $('view3DRotation').checked = v.params.autoRotate;
  $('view3DRotationVal').textContent = v.params.autoRotate ? 'On' : 'Off';
  $('view3DEnv').value = v.params.env;
  $('view3DEnvVal').textContent = v.params.env.toFixed(2);
}

function bindViewer3DControls() {
  $('view3DModel').addEventListener('change', e => { if (state.viewer3D) state.viewer3D.currentMesh = e.target.value; });
  const bind = (id, param, fmt) => {
    $(id).addEventListener('input', e => {
      const val = Number(e.target.value);
      if (state.viewer3D) state.viewer3D.params[param] = val;
      $(id+'Val').textContent = fmt(val);
    });
  };
  bind('view3DLight', 'lightIntensity', v => v.toFixed(2));
  bind('view3DExposure', 'exposure', v => v.toFixed(2));
  bind('view3DNormalScale', 'normalScale', v => v.toFixed(2));
  bind('view3DAOStrength', 'aoStrength', v => v.toFixed(2));
  bind('view3DDisplacement', 'displacement', v => v.toFixed(2));
  bind('view3DEnv', 'env', v => v.toFixed(2));
  $('view3DRotation').addEventListener('change', e => {
    if (state.viewer3D) state.viewer3D.params.autoRotate = e.target.checked;
    $('view3DRotationVal').textContent = e.target.checked ? 'On' : 'Off';
  });
}

function resetSettings() {
  for (const [k, v] of Object.entries(DEFAULTS)) setControlValue(k, v);
  syncOutputs();
}

function bindEvents() {
  // Drop zone
  els.dropZone.addEventListener('click', (e) => {
    if (e.target.closest('#changeImageBtn')) return;
    els.fileInput.click();
  });
  els.dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.fileInput.click(); }
  });
  els.changeImageBtn.addEventListener('click', (e) => { e.stopPropagation(); els.fileInput.click(); });
  els.fileInput.addEventListener('change', () => {
    const f = els.fileInput.files?.[0];
    if (f) loadFile(f);
    els.fileInput.value = '';
  });
  els.dropZone.addEventListener('dragover', (e) => { e.preventDefault(); els.dropZone.classList.add('dragover'); });
  els.dropZone.addEventListener('dragleave', () => els.dropZone.classList.remove('dragover'));
  els.dropZone.addEventListener('drop', (e) => {
    e.preventDefault(); els.dropZone.classList.remove('dragover');
    const f = e.dataTransfer?.files?.[0];
    if (f) loadFile(f);
  });

  // Main actions
  els.generateBtn.addEventListener('click', generate);
  els.downloadAllBtn.addEventListener('click', downloadAll);
  els.resetSettingsBtn.addEventListener('click', resetSettings);
  els.open3DBtn.addEventListener('click', openViewer3D);

  // Map card actions
  els.mapsGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn || btn.disabled) return;
    const { action, key } = btn.dataset;
    if (action === 'preview') openPreview(key);
    if (action === 'download') downloadMap(key);
  });

  // Preview modal
  els.modalBackdrop.addEventListener('click', closePreview);
  els.previewCloseBtn.addEventListener('click', closePreview);
  els.previewDownloadBtn.addEventListener('click', () => { if (state.previewKey) downloadMap(state.previewKey); });

  // 3D modal
  els.viewer3DBackdrop.addEventListener('click', closeViewer3D);
  els.viewer3DCloseBtn.addEventListener('click', closeViewer3D);
  bindViewer3DControls();

  // Escape closes modals
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!els.viewer3DModal.hidden) closeViewer3D();
    else if (!els.previewModal.hidden) closePreview();
  });

  // Settings outputs
  for (const [k, def] of Object.entries(controlDefs)) {
    const el = $(k);
    const evt = (def.bool || def.select) ? 'change' : 'input';
    el.addEventListener(evt, syncOutputs);
  }
}

// PWA
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); deferredPrompt = e; els.installBtn.hidden = false;
});
els.installBtn.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice.catch(() => {});
  deferredPrompt = null; els.installBtn.hidden = true;
});
window.addEventListener('appinstalled', () => { els.installBtn.hidden = true; deferredPrompt = null; });

async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  try { await navigator.serviceWorker.register('./sw.js', { scope: './' }); }
  catch (err) { console.warn('SW registration failed', err); }
}

function initIcons() {
  $('dropIcon').innerHTML = icon('upload', 36);
  $('genIcon').innerHTML = icon('generate', 16);
  $('dlAllIcon').innerHTML = icon('package', 16);
  $('btn3dIcon').innerHTML = icon('cube', 16);
  els.previewCloseBtn.innerHTML = icon('close', 16);
  els.viewer3DCloseBtn.innerHTML = icon('close', 16);
}

function init() {
  buildMapCards();
  initIcons();
  syncOutputs();
  bindEvents();
  clearMaps();
  registerSW();
}

init();
