import { generateAllMaps, imageDataToBlob } from './pbr.js';
import { createZip } from './zip.js';
import { icon } from './icons.js';
import { PBRViewer } from './viewer3d.js';
import { I18N, getLang, setLang, t } from './i18n.js';

const $ = (id) => document.getElementById(id);

const MAP_KEYS = ['albedo', 'normal', 'roughness', 'ao', 'height', 'metallic'];

const state = {
  file: null,
  image: null,
  maps: null,
  busy: false,
  previewKey: null,
  viewer3D: null,
  lang: getLang(),
  theme: localStorage.getItem('img2pbr_theme') || 'dark',
};

const els = {};
function bindEls() {
  const ids = [
    'dropZone','fileInput','dropEmpty','dropPreview','sourcePreview','fileName','sourceMeta',
    'changeImageBtn','generateBtn','downloadAllBtn','resetSettingsBtn','statusBadge','outputMeta',
    'installBtn','mapsGrid','open3DBtn','previewModal','modalBackdrop','previewTitle','previewSub',
    'previewCanvas','previewDownloadBtn','previewCloseBtn','viewer3DModal','viewer3DBackdrop',
    'viewer3DCloseBtn','viewer3DCanvas','helpModal','helpBackdrop','helpCloseBtn','helpContent',
    'langSelect','themeBtn','helpBtn','dropIcon','genIcon','dlAllIcon','btn3dIcon'
  ];
  ids.forEach(id => els[id] = $(id));
}

const DEFAULTS = {
  normalStrength: 2.0, normalBlur: 0, normalInvertY: false, normalInvertX: false,
  roughnessContrast: 1.0, roughnessBrightness: 0, roughnessGamma: 1.0, roughnessInvert: false,
  aoStrength: 1.0, aoRadius: 4, aoContrast: 1.0,
  heightContrast: 1.0, heightBrightness: 0, heightBlur: 0, heightInvert: false,
  metallicThreshold: 200, metallicSoftness: 40, metallicInvert: false,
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
  outputSize: { out: 'outputSizeVal', fmt: v => v === 'original' ? t(state.lang,'original') : `${v} px`, select: true },
};

function getControlValue(key) {
  const el = $(key); const def = controlDefs[key];
  if (def.bool) return el.checked;
  if (def.select) return el.value;
  return Number(el.value);
}
function setControlValue(key, value) {
  const el = $(key); const def = controlDefs[key];
  if (def.bool) el.checked = !!value; else el.value = value;
}
function getSettings() { const s = {}; for (const k of Object.keys(controlDefs)) s[k] = getControlValue(k); return s; }
function syncOutputs() { for (const [k, def] of Object.entries(controlDefs)) { if (def.out) $(def.out).textContent = def.fmt(getControlValue(k)); } }

function setStatus(key, mode = 'ready', extra = '') {
  els.statusBadge.dataset.state = mode;
  const text = t(state.lang, key) + (extra ? ` ${extra}` : '');
  els.statusBadge.querySelector('.status-text').textContent = text;
}

function baseName() {
  if (!state.file?.name) return 'texture';
  return state.file.name.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_').slice(0, 64) || 'texture';
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
  localStorage.setItem('img2pbr_theme', state.theme);
  const isDark = state.theme === 'dark';
  els.themeBtn.innerHTML = icon(isDark ? 'sun' : 'moon', 16);
  els.themeBtn.title = t(state.lang, isDark ? 'themeToLight' : 'themeToDark');
  els.themeBtn.setAttribute('aria-label', els.themeBtn.title);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = isDark ? '#11161d' : '#f4f7fb';
}

function applyI18n() {
  document.documentElement.lang = state.lang;
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    const val = t(state.lang, key);
    if (val) el.textContent = val;
  });
  // select options that are static
  const optMap = { sphere: t(state.lang,'sphere'), cube: t(state.lang,'cube'), plane: t(state.lang,'plane') };
  document.querySelectorAll('#view3DModel option').forEach(o => { if (optMap[o.value]) o.textContent = optMap[o.value]; });
  els.helpBtn.title = t(state.lang, 'help');
  els.helpBtn.setAttribute('aria-label', t(state.lang, 'help'));
  els.previewCloseBtn.setAttribute('aria-label', t(state.lang, 'close') || 'Close');
  els.viewer3DCloseBtn.setAttribute('aria-label', t(state.lang, 'close') || 'Close');
  els.helpCloseBtn.setAttribute('aria-label', t(state.lang, 'close') || 'Close');
  els.helpContent.innerHTML = t(state.lang, 'helpHtml');
  syncOutputs();
  applyTheme();
  buildMapCards();
  if (state.maps) renderMaps(state.maps, state.maps.outWidth, state.maps.outHeight);
  else clearMaps();
  updateOutputMetaDefault();
}

function updateOutputMetaDefault() {
  if (!state.maps) {
    els.outputMeta.textContent = t(state.lang, 'outputHint');
    els.sourceMeta.textContent = state.file ? `${state.image.naturalWidth} × ${state.image.naturalHeight}` : t(state.lang, 'noImage');
  }
}

function buildMapCards() {
  els.mapsGrid.innerHTML = MAP_KEYS.map(key => {
    const name = t(state.lang, 'mapNames')[key] || key;
    const desc = t(state.lang, 'mapDesc')[key] || '';
    return `
    <article class="map-card" data-map="${key}">
      <div class="map-card-header">
        <span class="map-card-title" title="${name}">${name}</span>
        <div class="map-card-actions">
          <button class="icon-btn" data-action="preview" data-key="${key}" title="${t(state.lang,'preview')}" disabled>${icon('zoomIn',14)}</button>
          <button class="icon-btn" data-action="download" data-key="${key}" title="${t(state.lang,'download')}" disabled>${icon('download',14)}</button>
        </div>
      </div>
      <div class="map-canvas-wrap">
        <canvas id="canvas-${key}"></canvas>
        <div class="map-empty">${t(state.lang,'notGenerated')}</div>
      </div>
      <div class="map-card-footer" id="meta-${key}">${desc}</div>
    </article>`;
  }).join('');
}

function drawToCanvas(canvas, imageData) {
  canvas.width = imageData.width; canvas.height = imageData.height;
  canvas.getContext('2d').putImageData(imageData, 0, 0);
}

function clearMaps() {
  state.maps = null;
  for (const key of MAP_KEYS) {
    const c = document.getElementById(`canvas-${key}`);
    if (!c) continue;
    c.getContext('2d').clearRect(0, 0, c.width, c.height);
    c.width = 0; c.height = 0;
    const card = c.closest('.map-card');
    card.classList.remove('has-image');
    card.querySelectorAll('[data-action]').forEach(b => b.disabled = true);
    document.getElementById(`meta-${key}`).textContent = t(state.lang,'mapDesc')[key] || '';
  }
  els.downloadAllBtn.disabled = true;
  els.open3DBtn.disabled = true;
  els.outputMeta.textContent = t(state.lang,'outputHint');
}

function renderMaps(maps, w, h) {
  for (const key of MAP_KEYS) {
    const canvas = document.getElementById(`canvas-${key}`);
    if (!canvas) continue;
    drawToCanvas(canvas, maps[key]);
    const card = canvas.closest('.map-card');
    card.classList.add('has-image');
    card.querySelectorAll('[data-action]').forEach(b => b.disabled = false);
    document.getElementById(`meta-${key}`).textContent = `${w} × ${h} px`;
  }
  els.downloadAllBtn.disabled = false;
  els.open3DBtn.disabled = false;
  els.outputMeta.textContent = `${w} × ${h} px · ${MAP_KEYS.length} ${t(state.lang,'mapsGenerated')}`;
}

async function loadFile(file) {
  if (!file || !file.type.startsWith('image/')) { setStatus('statusInvalid', 'error'); return; }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.decoding = 'async';
  try {
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error(t(state.lang,'loadError')));
      img.src = url;
    });
  } catch (err) {
    URL.revokeObjectURL(url);
    setStatus('statusError', 'error');
    return;
  }
  if (state.image?.src?.startsWith('blob:')) URL.revokeObjectURL(state.image.src);
  state.file = file; state.image = img;
  clearMaps();
  els.sourcePreview.src = url;
  els.fileName.textContent = file.name;
  els.sourceMeta.textContent = `${img.naturalWidth} × ${img.naturalHeight}`;
  els.dropEmpty.hidden = true; els.dropPreview.hidden = false;
  els.generateBtn.disabled = false;
  setStatus('statusLoaded', 'ready');
}

async function generate() {
  if (!state.image || state.busy) return;
  state.busy = true;
  els.generateBtn.disabled = true;
  setStatus('statusBusy', 'busy');
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const t0 = performance.now();
  try {
    const result = generateAllMaps(state.image, getSettings());
    state.maps = result;
    renderMaps(result, result.outWidth, result.outHeight);
    if (state.viewer3D) state.viewer3D.setMaps(result);
    const ms = Math.round(performance.now() - t0);
    els.statusBadge.dataset.state = 'ready';
    els.statusBadge.querySelector('.status-text').textContent = `${t(state.lang,'generatedIn')} ${ms} ms`;
  } catch (err) {
    console.error(err);
    els.statusBadge.dataset.state = 'error';
    els.statusBadge.querySelector('.status-text').textContent = `${t(state.lang,'generateError')}: ${err.message || err}`;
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
  state.busy = true; els.downloadAllBtn.disabled = true;
  setStatus('packing', 'busy');
  try {
    const files = [];
    for (const key of MAP_KEYS) files.push({ name: `${baseName()}_${key}.png`, blob: await imageDataToBlob(state.maps[key]) });
    downloadBlob(await createZip(files), `${baseName()}_pbr_maps.zip`);
    setStatus('statusPacked', 'ready');
  } catch (err) {
    console.error(err); setStatus('zipError', 'error');
  } finally {
    state.busy = false; els.downloadAllBtn.disabled = !state.maps;
  }
}

// Preview modal
function openPreview(key) {
  if (!state.maps?.[key]) return;
  state.previewKey = key;
  els.previewTitle.textContent = t(state.lang,'mapNames')[key] || key;
  els.previewSub.textContent = `${state.maps.outWidth} × ${state.maps.outHeight} px`;
  drawToCanvas(els.previewCanvas, state.maps[key]);
  els.previewModal.hidden = false;
}
function closePreview() { els.previewModal.hidden = true; state.previewKey = null; }

// Help modal
function openHelp() { els.helpModal.hidden = false; }
function closeHelp() { els.helpModal.hidden = true; }

// 3D viewer
function initViewer3D() {
  if (state.viewer3D) return state.viewer3D;
  try { state.viewer3D = new PBRViewer(els.viewer3DCanvas); }
  catch (err) {
    console.error(err);
    els.statusBadge.dataset.state = 'error';
    els.statusBadge.querySelector('.status-text').textContent = `WebGL: ${err.message || err}`;
    return null;
  }
  return state.viewer3D;
}
function openViewer3D() {
  if (!state.maps) { setStatus('statusError','error'); return; }
  const v = initViewer3D(); if (!v) return;
  try {
    syncViewer3DControls();
    els.viewer3DModal.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      v.resize();
      v.setMaps(state.maps);
      v.start();
      v.render();
    }));
  } catch (err) {
    console.error(err);
    els.statusBadge.dataset.state = 'error';
    els.statusBadge.querySelector('.status-text').textContent = `3D: ${err.message || err}`;
  }
}
function closeViewer3D() { els.viewer3DModal.hidden = true; state.viewer3D?.stop(); }

function syncViewer3DControls() {
  const v = state.viewer3D; if (!v) return;
  $('view3DModel').value = v.currentMesh;
  const bind = (id, val, fmt) => { $(id).value = val; const o=$(id+'Val'); if(o) o.textContent = fmt(val); };
  bind('view3DLight', v.params.lightIntensity, v=>v.toFixed(2));
  bind('view3DExposure', v.params.exposure, v=>v.toFixed(2));
  bind('view3DNormalScale', v.params.normalScale, v=>v.toFixed(2));
  bind('view3DAOStrength', v.params.aoStrength, v=>v.toFixed(2));
  bind('view3DDisplacement', v.params.displacement, v=>v.toFixed(2));
  bind('view3DEnv', v.params.env, v=>v.toFixed(2));
  $('view3DRotation').checked = v.params.autoRotate;
  const rv=$('view3DRotationVal'); if(rv) rv.textContent = v.params.autoRotate ? 'On' : 'Off';
}

function bindViewer3DControls() {
  $('view3DModel').addEventListener('change', e => { if (state.viewer3D) state.viewer3D.currentMesh = e.target.value; });
  const bind = (id, param, fmt) => {
    $(id).addEventListener('input', e => {
      const val = Number(e.target.value);
      if (state.viewer3D) state.viewer3D.params[param] = val;
      const o=$(id+'Val'); if(o) o.textContent = fmt(val);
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
    const rv=$('view3DRotationVal'); if(rv) rv.textContent = e.target.checked ? 'On' : 'Off';
  });
}

function resetSettings() {
  for (const [k, v] of Object.entries(DEFAULTS)) setControlValue(k, v);
  syncOutputs();
}

function bindEvents() {
  els.dropZone.addEventListener('click', e => { if (e.target.closest('#changeImageBtn')) return; els.fileInput.click(); });
  els.dropZone.addEventListener('keydown', e => { if (e.key==='Enter'||e.key===' ') { e.preventDefault(); els.fileInput.click(); } });
  els.changeImageBtn.addEventListener('click', e => { e.stopPropagation(); els.fileInput.click(); });
  els.fileInput.addEventListener('change', () => { const f = els.fileInput.files?.[0]; if (f) loadFile(f); els.fileInput.value=''; });
  els.dropZone.addEventListener('dragover', e => { e.preventDefault(); els.dropZone.classList.add('dragover'); });
  els.dropZone.addEventListener('dragleave', () => els.dropZone.classList.remove('dragover'));
  els.dropZone.addEventListener('drop', e => { e.preventDefault(); els.dropZone.classList.remove('dragover'); const f=e.dataTransfer?.files?.[0]; if(f) loadFile(f); });

  els.generateBtn.addEventListener('click', generate);
  els.downloadAllBtn.addEventListener('click', downloadAll);
  els.resetSettingsBtn.addEventListener('click', resetSettings);
  els.open3DBtn.addEventListener('click', openViewer3D);
  els.helpBtn.addEventListener('click', openHelp);
  els.themeBtn.addEventListener('click', () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; applyTheme(); });

  els.langSelect.addEventListener('change', e => {
    state.lang = e.target.value;
    setLang(state.lang);
    applyI18n();
    setStatus(state.maps ? 'statusReady' : 'statusReady', 'ready');
  });

  els.mapsGrid.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn || btn.disabled) return;
    const { action, key } = btn.dataset;
    if (action === 'preview') openPreview(key);
    if (action === 'download') downloadMap(key);
  });

  els.modalBackdrop.addEventListener('click', closePreview);
  els.previewCloseBtn.addEventListener('click', closePreview);
  els.previewDownloadBtn.addEventListener('click', () => { if (state.previewKey) downloadMap(state.previewKey); });
  els.viewer3DBackdrop.addEventListener('click', closeViewer3D);
  els.viewer3DCloseBtn.addEventListener('click', closeViewer3D);
  els.helpBackdrop.addEventListener('click', closeHelp);
  els.helpCloseBtn.addEventListener('click', closeHelp);
  bindViewer3DControls();

  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!els.helpModal.hidden) closeHelp();
    else if (!els.viewer3DModal.hidden) closeViewer3D();
    else if (!els.previewModal.hidden) closePreview();
  });

  for (const [k, def] of Object.entries(controlDefs)) {
    const el = $(k);
    el.addEventListener((def.bool || def.select) ? 'change' : 'input', syncOutputs);
  }
}

// PWA
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; els.installBtn.hidden = false; });
els.installBtn?.addEventListener('click', async () => { if (!deferredPrompt) return; deferredPrompt.prompt(); await deferredPrompt.userChoice.catch(()=>{}); deferredPrompt=null; els.installBtn.hidden=true; });
window.addEventListener('appinstalled', () => { els.installBtn.hidden = true; deferredPrompt = null; });

async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  try { await navigator.serviceWorker.register('./sw.js', { scope: './' }); }
  catch (err) { console.warn('SW registration failed', err); }
}

function initIcons() {
  els.dropIcon.innerHTML = icon('upload', 36);
  els.genIcon.innerHTML = icon('generate', 16);
  els.dlAllIcon.innerHTML = icon('package', 16);
  els.btn3dIcon.innerHTML = icon('cube', 16);
  els.helpBtn.innerHTML = icon('help', 16);
  els.previewCloseBtn.innerHTML = icon('close', 16);
  els.viewer3DCloseBtn.innerHTML = icon('close', 16);
  els.helpCloseBtn.innerHTML = icon('close', 16);
}

function init() {
  bindEls();
  els.langSelect.value = state.lang;
  initIcons();
  buildMapCards();
  syncOutputs();
  applyTheme();
  applyI18n();
  bindEvents();
  clearMaps();
  registerSW();
}

init();
