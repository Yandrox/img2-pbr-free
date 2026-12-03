/**
 * PBR map generation from a source image. All processing is local (Canvas/ImageData).
 */

function clamp(v, min = 0, max = 255) {
  return v < min ? min : v > max ? max : v;
}

function luminance(r, g, b) {
  // Rec. 709 luminance
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function getImageData(img) {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || img.width;
  c.height = img.naturalHeight || img.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height);
}

function imageDataToCanvas(imageData) {
  const c = document.createElement('canvas');
  c.width = imageData.width;
  c.height = imageData.height;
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

export function generateAlbedo(src) {
  const out = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
  // Ensure opaque alpha
  for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255;
  return out;
}

export function generateHeight(src, { contrast = 1.0 } = {}) {
  const { width, height, data } = src;
  const values = new Float32Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    let v = luminance(data[i], data[i + 1], data[i + 2]);
    v = (v - 128) * contrast + 128;
    values[p] = v;
  }
  return { imageData: createGrayImageData(width, height, values), values };
}

export function generateNormalFromHeight(heightValues, width, height, { strength = 2.0, invertY = false } = {}) {
  const out = new ImageData(width, height);
  const d = out.data;
  const ySign = invertY ? -1 : 1;

  const sample = (x, y) => {
    x = x < 0 ? 0 : x >= width ? width - 1 : x;
    y = y < 0 ? 0 : y >= height ? height - 1 : y;
    return heightValues[y * width + x] / 255;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Sobel on height field
      const tl = sample(x - 1, y - 1), t = sample(x, y - 1), tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y), r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1), b = sample(x, y + 1), br = sample(x + 1, y + 1);
      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dx * strength;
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

export function generateRoughness(src, { contrast = 1.0, bias = 0, invert = true } = {}) {
  const { width, height, data } = src;
  const values = new Float32Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    let v = luminance(data[i], data[i + 1], data[i + 2]);
    if (invert) v = 255 - v;
    v = (v - 128) * contrast + 128 + bias;
    values[p] = v;
  }
  return createGrayImageData(width, height, values);
}

export function generateAO(heightValues, width, height, { strength = 1.0 } = {}) {
  // Simple multi-sample height-based AO approximation. Local, fast enough for typical textures.
  const values = new Float32Array(width * height);
  const radius = 4;
  const samples = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [1, -1], [-1, 1], [1, 1],
    [-2, 0], [2, 0], [0, -2], [0, 2],
  ];

  const sampleH = (x, y) => {
    x = x < 0 ? 0 : x >= width ? width - 1 : x;
    y = y < 0 ? 0 : y >= height ? height - 1 : y;
    return heightValues[y * width + x] / 255;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const h = sampleH(x, y);
      let occ = 0;
      for (const [sx, sy] of samples) {
        const nh = sampleH(x + sx * radius, y + sy * radius);
        const diff = nh - h;
        if (diff > 0) occ += diff;
      }
      occ = (occ / samples.length) * strength * 3.5;
      const ao = 1 - Math.min(1, occ);
      values[y * width + x] = ao * 255;
    }
  }
  return createGrayImageData(width, height, values);
}

export function generateMetallic(src, { threshold = 245 } = {}) {
  // Heuristic: most dielectric materials are non-metallic; default threshold keeps output mostly black.
  const { width, height, data } = src;
  const values = new Float32Array(width * height);
  const soft = 20;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max; // 0..1
    const lum = luminance(r, g, b);
    // Favor very bright, low-saturation highlights as possible metal; this is a conservative heuristic.
    const score = lum * (1 - sat * 0.65);
    let m = (score - threshold) / soft;
    m = m < 0 ? 0 : m > 1 ? 1 : m;
    values[p] = m * 255;
  }
  return createGrayImageData(width, height, values);
}

export function generateAllMaps(img, settings) {
  const src = getImageData(img);
  const albedo = generateAlbedo(src);
  const heightResult = generateHeight(src, { contrast: settings.heightContrast });
  const normal = generateNormalFromHeight(heightResult.values, src.width, src.height, {
    strength: settings.normalStrength,
    invertY: settings.normalInvertY,
  });
  const roughness = generateRoughness(src, {
    contrast: settings.roughnessContrast,
    bias: settings.roughnessBias,
    invert: settings.roughnessInvert,
  });
  const ao = generateAO(heightResult.values, src.width, src.height, { strength: settings.aoStrength });
  const metallic = generateMetallic(src, { threshold: settings.metallicThreshold });
  return {
    albedo,
    normal,
    roughness,
    ao,
    height: heightResult.imageData,
    metallic,
  };
}

export function imageDataToObjectURL(imageData) {
  const canvas = imageDataToCanvas(imageData);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(URL.createObjectURL(blob)), 'image/png'));
}

export function imageDataToBlob(imageData) {
  const canvas = imageDataToCanvas(imageData);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
