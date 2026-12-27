// On-device AI background segmentation + smart edge-aware refinement engine.
let loading = null;
let aiAvailable = true;

function loadModel() {
  return new Promise((resolve, reject) => {
    if (!aiAvailable) return reject(new Error('AI unavailable'));
    const existing = document.querySelector('script[data-mp-seg]');
    const init = () => {
      if (!window.SelfieSegmentation) {
        aiAvailable = false;
        return reject(new Error('SelfieSegmentation missing'));
      }
      const seg = new window.SelfieSegmentation({
        locateFile: (f) => `/mediapipe/${f}`,
      });
      seg.setOptions({ modelSelection: 0 }); // 0 = general portrait model
      seg.initialize().then(() => resolve(seg), (e) => {
        aiAvailable = false;
        reject(e);
      });
    };
    if (window.SelfieSegmentation) return init();
    if (existing) {
      existing.addEventListener('load', init, { once: true });
      existing.addEventListener('error', () => { aiAvailable = false; reject(new Error('Failed to load AI script')); }, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = '/mediapipe/selfie_segmentation.js';
    script.dataset.mpSeg = '1';
    script.async = true;
    script.onload = init;
    script.onerror = () => {
      aiAvailable = false;
      reject(new Error('Failed to load /mediapipe/selfie_segmentation.js'));
    };
    document.head.append(script);
  });
}

let queue = Promise.resolve();

export function isAiAvailable() {
  return aiAvailable;
}

// Downscales large photos before running MediaPipe for faster mobile performance.
function downscaleForAi(img, maxDim = 960) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
}

// Returns a grayscale canvas: white = person, black = background.
export function aiMask(img) {
  const run = async () => {
    loading ||= loadModel().catch((e) => { loading = null; throw e; });
    const seg = await loading;
    const input = downscaleForAi(img, 960);
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('AI segmentation timed out'));
        }
      }, 20000);
      seg.onResults(({ segmentationMask: m }) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        const canvas = document.createElement('canvas');
        canvas.width = m.width;
        canvas.height = m.height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, m.width, m.height);
        ctx.drawImage(m, 0, 0);
        resolve(canvas);
      });
      seg.send({ image: input }).catch((e) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(e);
        }
      });
    });
  };
  const result = queue.then(run);
  queue = result.catch(() => {});
  return result;
}

// Fast 1D box blur helper for smooth alpha feathering / choke.
function boxBlurAlpha(alpha, W, H, radius) {
  const r = Math.max(0, Math.round(radius));
  if (r === 0) return alpha;
  const tmp = new Float32Array(W * H);
  const out = new Float32Array(W * H);
  const div = 2 * r + 1;

  for (let y = 0; y < H; y++) {
    let sum = 0;
    const row = y * W;
    for (let x = -r; x <= r; x++) {
      sum += alpha[row + Math.min(W - 1, Math.max(0, x))];
    }
    for (let x = 0; x < W; x++) {
      tmp[row + x] = sum / div;
      const addIdx = row + Math.min(W - 1, x + r + 1);
      const subIdx = row + Math.max(0, x - r);
      sum += alpha[addIdx] - alpha[subIdx];
    }
  }
  for (let x = 0; x < W; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) {
      sum += tmp[Math.min(H - 1, Math.max(0, y)) * W + x];
    }
    for (let y = 0; y < H; y++) {
      out[y * W + x] = sum / div;
      const addIdx = Math.min(H - 1, y + r + 1) * W + x;
      const subIdx = Math.max(0, y - r) * W + x;
      sum += tmp[addIdx] - tmp[subIdx];
    }
  }
  return out;
}

// Builds a smart plain-wall alpha mask by sampling border pixels and flood-filling.
export function smartWallMask(rgba, W, H, tol = 45) {
  const sampleCoords = [];
  const stepX = Math.max(1, Math.floor(W / 12));
  const stepY = Math.max(1, Math.floor(H / 10));
  for (let x = 0; x < W; x += stepX) {
    sampleCoords.push([x, 0]);
    sampleCoords.push([x, Math.min(H - 1, 2)]);
  }
  for (let y = 0; y < Math.floor(H * 0.85); y += stepY) {
    sampleCoords.push([0, y]);
    sampleCoords.push([W - 1, y]);
  }
  // Cluster similar border colors so slight lighting gradients still match.
  const refs = [];
  for (const [x, y] of sampleCoords) {
    const i = (y * W + x) * 4;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    if (!refs.some((c) => Math.hypot(r - c[0], g - c[1], b - c[2]) < 14)) {
      refs.push([r, g, b]);
    }
  }
  const seen = new Uint8Array(W * H);
  const bg = new Uint8Array(W * H);
  const q = new Int32Array(W * H);
  let head = 0, tail = 0;

  const push = (idx) => {
    if (seen[idx]) return;
    seen[idx] = 1;
    q[tail++] = idx;
  };
  for (let x = 0; x < W; x++) push(x);
  for (let y = 0; y < Math.floor(H * 0.9); y++) {
    push(y * W);
    push(y * W + W - 1);
  }

  const dist = (n, c) => {
    const dr = rgba[n] - c[0];
    const dg = rgba[n + 1] - c[1];
    const db = rgba[n + 2] - c[2];
    return Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11) * 1.65;
  };

  while (head < tail) {
    const i = q[head++];
    const n = i * 4;
    let best = Infinity;
    for (let k = 0; k < refs.length; k++) {
      const d = dist(n, refs[k]);
      if (d < best) best = d;
    }
    if (best > tol) continue;
    bg[i] = 1;
    const x = i % W;
    if (x > 0) push(i - 1);
    if (x < W - 1) push(i + 1);
    if (i >= W) push(i - W);
    if (i < W * (H - 1)) push(i + W);
  }

  // Smooth soft edge based on proximity to threshold.
  const alpha = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    alpha[i] = bg[i] ? 0 : 1;
  }
  return alpha;
}

// Removes a specific chroma/solid color (e.g. green/blue screen or clicked backdrop).
export function chromaMask(rgba, W, H, keyRgb, tol = 55) {
  const alpha = new Float32Array(W * H);
  const soft = Math.max(8, tol * 0.35);
  for (let i = 0; i < W * H; i++) {
    const n = i * 4;
    const dr = rgba[n] - keyRgb[0];
    const dg = rgba[n + 1] - keyRgb[1];
    const db = rgba[n + 2] - keyRgb[2];
    const d = Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11) * 1.65;
    if (d <= tol - soft) alpha[i] = 0;
    else if (d >= tol + soft) alpha[i] = 1;
    else {
      const t = (d - (tol - soft)) / (2 * soft);
      alpha[i] = t * t * (3 - 2 * t);
    }
  }
  return alpha;
}

// Applies AI or fallback mask with feathering, choke (shrink/expand), and optional edge defringe.
export function applyMaskToImageData(imgData, maskData, W, H, opts) {
  const { tol = 45, feather = 2, choke = 0, defringe = true, mode = 'ai' } = opts;
  const a = imgData.data;
  let alpha = new Float32Array(W * H);

  if (maskData && mode === 'ai') {
    // Threshold centered around 0.5, adjusted by sensitivity slider (tol 10..120)
    const t = Math.min(0.88, Math.max(0.12, 0.5 + (tol - 45) / 180));
    const softness = Math.max(0.05, 0.14 + feather * 0.02);
    for (let i = 0; i < W * H; i++) {
      const v = maskData[i * 4] / 255;
      const q = Math.min(1, Math.max(0, (v - t + softness) / (2 * softness)));
      alpha[i] = q * q * (3 - 2 * q);
    }
  } else if (mode === 'chroma') {
    // Sample top-left & top-right average as key color
    const tl = [a[0], a[1], a[2]];
    const trIdx = (W - 1) * 4;
    const key = [(tl[0] + a[trIdx]) / 2, (tl[1] + a[trIdx + 1]) / 2, (tl[2] + a[trIdx + 2]) / 2];
    alpha = chromaMask(a, W, H, key, tol);
  } else {
    alpha = smartWallMask(a, W, H, tol);
  }

  // Apply feathering (smooth edges for natural hair/shoulders)
  const blurRadius = Math.max(0, Math.round(feather * (Math.max(W, H) / 700)));
  if (blurRadius > 0) {
    alpha = boxBlurAlpha(alpha, W, H, blurRadius);
  }

  // Apply choke (-5 shrinks edge to erase white halo, +5 expands edge to keep wispy hair)
  if (choke !== 0) {
    const shift = choke * 0.085;
    for (let i = 0; i < W * H; i++) {
      alpha[i] = Math.min(1, Math.max(0, (alpha[i] + shift - 0.12) / 0.76));
    }
  }

  // Write alpha and optionally defringe semi-transparent border pixels to avoid halos.
  const bgEst = [a[0], a[1], a[2]];
  for (let i = 0; i < W * H; i++) {
    const n = i * 4;
    const al = alpha[i];
    if (defringe && al > 0.08 && al < 0.85) {
      const k = (1 - al) * 0.35;
      a[n] = Math.min(255, Math.max(0, (a[n] - bgEst[0] * k) / Math.max(0.4, 1 - k)));
      a[n + 1] = Math.min(255, Math.max(0, (a[n + 1] - bgEst[1] * k) / Math.max(0.4, 1 - k)));
      a[n + 2] = Math.min(255, Math.max(0, (a[n + 2] - bgEst[2] * k) / Math.max(0.4, 1 - k)));
    }
    a[n + 3] = Math.round(a[n + 3] * al);
  }
}
