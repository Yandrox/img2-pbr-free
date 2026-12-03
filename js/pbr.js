/**
 * PBR map generation from a source image. Local Canvas/ImageData processing.
 * Realistic heuristics for single-image PBR estimation.
 */

function clamp(v, min = 0, max = 255) { return v < min ? min : v > max ? max : v; }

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
  const r = Math.round(radius);
  const diam = r * 2 + 1;

  for (let y = 0; y < h; y++) {
    let sum = 0;
    const row = y * w;
    for (let x = -r; x <= r; x++) sum += values[row + clamp(x, 0, w - 1)];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / diam;
      const xOut = clamp(x - r, 0, w - 1);
      const xIn = clamp(x + r + 1, 0, w - 1);
      sum += values[row + xIn] - values[row + xOut];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += tmp[clamp(y, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / diam;
      const yOut = clamp(y - r, 0, h - 1);
      const yIn = clamp(y + r + 1, 0, h - 1);
      sum += tmp[yIn * w + x] - tmp[yOut * w + x];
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

function normalizeRange(values) {
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < values.length; i++) { const v = values[i]; if (v < min) min = v; if (v > max) max = v; }
  const range = max - min || 1;
  const out = new Float32Array(values.length);
  for (let i = 0; i < values.length; i++) out[i] = ((values[i] - min) / range) * 255;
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

function extractSaturation(src) {
  const { width, height, data } = src;
  const sat = new Float32Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    sat[p] = max === 0 ? 0 : (max - min) / max; // 0..1
  }
  return sat;
}

function localVariance(values, w, h, radius = 1) {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0, sum2 = 0, count = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const yy = clamp(y + dy, 0, h - 1);
        for (let dx = -radius; dx <= radius; dx++) {
          const xx = clamp(x + dx, 0, w - 1);
          const v = values[yy * w + xx];
          sum += v; sum2 += v * v; count++;
        }
      }
      const mean = sum / count;
      out[y * w + x] = Math.max(0, sum2 / count - mean * mean);
    }
  }
  return out;
}

export function generateAlbedo(src) {
  const out = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
  for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255;
  return out;
}

export function generateHeight(src, { contrast = 1, brightness = 0, blur = 0, invert = false } = {}) {
  const { width, height } = src;
  // Height from luminance + local detail preservation.
  let lum = extractLuminance(src);
  const low = boxBlurGray(lum, width, height, 2);
  const high = new Float32Array(lum.length);
  for (let i = 0; i < lum.length; i++) high[i] = lum[i] - low[i]; // detail
  let base = boxBlurGray(lum, width, height, 1);
  const values = new Float32Array(lum.length);
  for (let i = 0; i < lum.length; i++) values[i] = base[i] + high[i] * 0.35;
  let outVals = normalizeRange(values);
  if (blur > 0) outVals = boxBlurGray(outVals, width, height, blur);
  outVals = applyGrayAdjust(outVals, { contrast, brightness, invert, gamma: 1 });
  return { imageData: createGrayImageData(width, height, outVals), values: outVals };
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

export function generateRoughness(src, heightValues, { contrast = 1, brightness = 0, gamma = 1, invert = true } = {}) {
  const { width, height } = src;
  const lum = extractLuminance(src);
  const sat = extractSaturation(src);
  const variance = localVariance(lum, width, height, 1);
  const varianceN = normalizeRange(variance);
  const heightBlur = boxBlurGray(heightValues, width, height, 1);

  // Realistic heuristic:
  // - darker areas often rougher, bright polished areas smoother
  // - high local detail/variance => rougher micro surface
  // - low saturation + high luminance can indicate polished/metallic-ish highlights (smoother)
  const values = new Float32Array(width * height);
  for (let i = 0; i < values.length; i++) {
    const l = lum[i] / 255;
    const s = sat[i];
    const v = varianceN[i] / 255;
    const h = heightBlur[i] / 255;
    // base: invert luminance (dark -> rough)
    let rough = (1 - l) * 0.55 + v * 0.30 + (1 - h) * 0.10;
    // desaturated bright regions tend to be smoother
    rough -= (1 - s) * l * 0.20;
    // saturated regions can be a bit less rough (paint/plastic) but keep subtle
    rough -= s * 0.05;
    rough = clamp(rough * 255, 0, 255);
    values[i] = rough;
  }
  let outVals = boxBlurGray(values, width, height, 1);
  outVals = applyGrayAdjust(outVals, { contrast, brightness, gamma, invert: false });
  if (invert) {
    for (let i = 0; i < outVals.length; i++) outVals[i] = 255 - outVals[i];
  }
  return createGrayImageData(width, height, outVals);
}

export function generateAO(heightValues, width, height, { strength = 1, radius = 4, contrast = 1 } = {}) {
  const values = new Float32Array(width * height);
  const dirs = [
    [1,0],[0.9239,0.3827],[0.7071,0.7071],[0.3827,0.9239],
    [0,1],[-0.3827,0.9239],[-0.7071,0.7071],[-0.9239,0.3827],
    [-1,0],[-0.9239,-0.3827],[-0.7071,-0.7071],[-0.3827,-0.9239],
    [0,-1],[0.3827,-0.9239],[0.7071,-0.7071],[0.9239,-0.3827]
  ];
  const rings = [0.35, 0.7, 1.0];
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
        if (diff > 0) occ += diff * (1.0 - Math.min(1, diff * 2.5));
      }
      occ = (occ / samples.length) * strength * 5.0;
      let ao = 1 - Math.min(1, occ);
      ao = (ao - 0.5) * contrast + 0.5;
      values[y * width + x] = clamp(ao * 255, 0, 255);
    }
  }
  return createGrayImageData(width, height, values);
}

export function generateMetallic(src, { threshold = 200, softness = 40, invert = false } = {}) {
  const { width, height, data } = src;
  const lum = extractLuminance(src);
  const sat = extractSaturation(src);
  const variance = normalizeRange(localVariance(lum, width, height, 1));
  const values = new Float32Array(width * height);
  const soft = Math.max(1, softness);

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const l = lum[p] / 255;
    const s = sat[p];
    const v = variance[p] / 255;
    const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
    const chroma = maxC - minC;

    // Realistic heuristic for single-image metallic estimation:
    // Metals tend to have specular colored reflections (some saturation retained),
    // high luminance in highlights, and often lower diffuse-like variance in polished areas.
    // Dielectrics: colored diffuse, white specular highlights.
    // This is imperfect from one image; we provide a controllable mask.
    let metalScore = 0;
    // bright, moderately saturated pixels can be metallic; very desaturated bright can be specular
    const bright = Math.max(0, l - 0.35);
    const satFactor = 1 - Math.abs(s - 0.35) / 0.65; // peaks around mid saturation
    metalScore += bright * 0.55;
    metalScore += satFactor * bright * 0.35;
    metalScore += Math.max(0, 0.5 - v) * 0.1; // smoother areas slightly more likely
    // penalize very saturated colorful diffuse materials
    metalScore -= Math.max(0, s - 0.75) * 0.25;
    // penalize very dark
    metalScore -= Math.max(0, 0.2 - l) * 0.5;
    // edge/chroma hint: strong chroma with high brightness may be metal
    metalScore += chroma * l * 0.15;

    let m = (metalScore * 255 - threshold) / soft;
    m = m < 0 ? 0 : m > 1 ? 1 : m;
    // smoothstep for nicer transitions
    m = m * m * (3 - 2 * m);
    if (invert) m = 1 - m;
    values[p] = m * 255;
  }

  // small blur to reduce noise
  const blurred = boxBlurGray(values, width, height, 1);
  return createGrayImageData(width, height, blurred);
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

  const roughness = generateRoughness(src, heightResult.values, {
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

  return { albedo, normal, roughness, ao, height: heightResult.imageData, metallic, outWidth: src.width, outHeight: src.height };
}

export function imageDataToBlob(imageData) {
  const canvas = imageDataToCanvas(imageData);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
