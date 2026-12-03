/**
 * PBR map generation from a source image. Local Canvas/ImageData processing.
 */

function clamp(v, min = 0, max = 255) { return v < min ? min : v > max ? max : v; }
function lerp(a, b, t) { return a + (b - a) * t; }

function luminance(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function getImageData(img, maxSize = 0) {
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  if (maxSize > 0 && (w > maxSize || h > maxSize)) {
    const scale = maxSize / Math.max(w, h);
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));
  }
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

export function imageDataToCanvas(imageData) {
  const c = document.createElement('canvas');
  c.width = imageData.width; c.height = imageData.height;
  c.getContext('2d').putImageData(imageData, 0, 0);
  return c;
}

function createGrayImageData(width, height, values) {
  const out = new ImageData(width, height);
  const d = out.data;
  for (let i = 0, j = 0; i < values.length; i++, j += 4) {
    const v = clamp(Math.round(values[i]));
    d[j] = d[j + 1] = d[j + 2] = v;
    d[j + 3] = 255;
  }
  return out;
}

function boxBlurGray(values, w, h, radius) {
  if (radius <= 0) return values;
  const size = w * h;
  const tmp = new Float32Array(size);
  const out = new Float32Array(size);
  const r = radius;
  const diam = r * 2 + 1;

  for (let y = 0; y < h; y++) {
    let sum = 0;
    const row = y * w;
    for (let x = -r; x <= r; x++) sum += values[row + clamp(x, 0, w - 1)];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / diam;
      const xOut = x - r;
      const xIn = x + r + 1;
      sum += values[row + clamp(xIn, 0, w - 1)] - values[row + clamp(xOut, 0, w - 1)];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += tmp[clamp(y, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / diam;
      const yOut = y - r;
      const yIn = y + r + 1;
      sum += tmp[clamp(yIn, 0, h - 1) * w + x] - tmp[clamp(yOut, 0, h - 1) * w + x];
    }
  }
  return out;
}

function applyGrayAdjust(values, { contrast = 1, brightness = 0, gamma = 1, invert = false } = {}) {
  const out = new Float32Array(values.length);
  const invGamma = 1 / (gamma || 1);
  for (let i = 0; i < values.length; i++) {
    let v = values[i];
    if (invert) v = 255 - v;
    v = (v - 128) * contrast + 128 + brightness;
    v = clamp(v, 0, 255) / 255;
    v = Math.pow(v, invGamma) * 255;
    out[i] = v;
  }
  return out;
}

function extractLuminance(src) {
  const { width, height, data } = src;
  const values = new Float32Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    values[p] = luminance(data[i], data[i + 1], data[i + 2]);
  }
  return values;
}

export function generateAlbedo(src) {
  const out = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
  for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255;
  return out;
}

export function generateHeight(src, { contrast = 1, brightness = 0, blur = 0, invert = false } = {}) {
  const { width, height } = src;
  let values = extractLuminance(src);
  if (blur > 0) values = boxBlurGray(values, width, height, blur);
  values = applyGrayAdjust(values, { contrast, brightness, invert, gamma: 1 });
  return { imageData: createGrayImageData(width, height, values), values };
}

export function generateNormalFromHeight(heightValues, width, height, { strength = 2, invertY = false, invertX = false } = {}) {
  const out = new ImageData(width, height);
  const d = out.data;
  const xSign = invertX ? -1 : 1;
  const ySign = invertY ? -1 : 1;

  const sample = (x, y) => {
    x = x < 0 ? 0 : x >= width ? width - 1 : x;
    y = y < 0 ? 0 : y >= height ? height - 1 : y;
    return heightValues[y * width + x] / 255;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tl = sample(x - 1, y - 1), t = sample(x, y - 1), tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y), r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1), b = sample(x, y + 1), br = sample(x + 1, y + 1);
      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dx * strength * xSign;
      let ny = -dy * strength * ySign;
      let nz = 1.0;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= len; ny /= len; nz /= len;

      const idx = (y * width + x) * 4;
      d[idx] = clamp(Math.round((nx * 0.5 + 0.5) * 255));
      d[idx + 1] = clamp(Math.round((ny * 0.5 + 0.5) * 255));
      d[idx + 2] = clamp(Math.round((nz * 0.5 + 0.5) * 255));
      d[idx + 3] = 255;
    }
  }
  return out;
}

export function generateRoughness(src, { contrast = 1, brightness = 0, gamma = 1, invert = true } = {}) {
  const { width, height } = src;
  let values = extractLuminance(src);
  values = applyGrayAdjust(values, { contrast, brightness, gamma, invert });
  return createGrayImageData(width, height, values);
}

export function generateAO(heightValues, width, height, { strength = 1, radius = 4, contrast = 1 } = {}) {
  const values = new Float32Array(width * height);
  // Poisson-like sample ring scaled by radius
  const dirs = [
    [1,0],[0.9239,0.3827],[0.7071,0.7071],[0.3827,0.9239],
    [0,1],[-0.3827,0.9239],[-0.7071,0.7071],[-0.9239,0.3827],
    [-1,0],[-0.9239,-0.3827],[-0.7071,-0.7071],[-0.3827,-0.9239],
    [0,-1],[0.3827,-0.9239],[0.7071,-0.7071],[0.9239,-0.3827]
  ];
  const rings = [0.4, 0.7, 1.0];
  const samples = [];
  for (const s of rings) for (const [dx, dy] of dirs) samples.push([dx * s, dy * s]);

  const sampleH = (x, y) => {
    const ix = x < 0 ? 0 : x >= width ? width - 1 : x | 0;
    const iy = y < 0 ? 0 : y >= height ? height - 1 : y | 0;
    return heightValues[iy * width + ix] / 255;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const h = sampleH(x, y);
      let occ = 0;
      for (const [sx, sy] of samples) {
        const nh = sampleH(x + sx * radius, y + sy * radius);
        const diff = nh - h;
        if (diff > 0) occ += diff * (1.0 - Math.min(1, diff * 2));
      }
      occ = (occ / samples.length) * strength * 5.0;
      let ao = 1 - Math.min(1, occ);
      ao = (ao - 0.5) * contrast + 0.5;
      values[y * width + x] = clamp(ao * 255, 0, 255);
    }
  }
  return createGrayImageData(width, height, values);
}

export function generateMetallic(src, { threshold = 245, softness = 20, invert = false } = {}) {
  const { width, height, data } = src;
  const values = new Float32Array(width * height);
  const soft = Math.max(1, softness);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    const lum = luminance(r, g, b);
    const score = lum * (1 - sat * 0.65);
    let m = (score - threshold) / soft;
    m = m < 0 ? 0 : m > 1 ? 1 : m;
    if (invert) m = 1 - m;
    values[p] = m * 255;
  }
  return createGrayImageData(width, height, values);
}

export function generateAllMaps(img, settings) {
  const maxSize = settings.outputSize === 'original' ? 0 : Number(settings.outputSize) || 0;
  const src = getImageData(img, maxSize);
  const albedo = generateAlbedo(src);
  const heightResult = generateHeight(src, {
    contrast: settings.heightContrast,
    brightness: settings.heightBrightness,
    blur: settings.heightBlur,
    invert: settings.heightInvert,
  });
  let normalHeight = heightResult.values;
  if (settings.normalBlur > 0) {
    normalHeight = boxBlurGray(heightResult.values, src.width, src.height, settings.normalBlur);
  }
  const normal = generateNormalFromHeight(normalHeight, src.width, src.height, {
    strength: settings.normalStrength,
    invertY: settings.normalInvertY,
    invertX: settings.normalInvertX,
  });
  const roughness = generateRoughness(src, {
    contrast: settings.roughnessContrast,
    brightness: settings.roughnessBrightness,
    gamma: settings.roughnessGamma,
    invert: settings.roughnessInvert,
  });
  const ao = generateAO(heightResult.values, src.width, src.height, {
    strength: settings.aoStrength,
    radius: settings.aoRadius,
    contrast: settings.aoContrast,
  });
  const metallic = generateMetallic(src, {
    threshold: settings.metallicThreshold,
    softness: settings.metallicSoftness,
    invert: settings.metallicInvert,
  });
  return { albedo, normal, roughness, ao, height: heightResult.imageData, metallic, width: src.width, height: src.height };
}

export function imageDataToBlob(imageData) {
  const canvas = imageDataToCanvas(imageData);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
