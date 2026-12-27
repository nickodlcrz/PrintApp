import { aiMask, applyMaskToImageData, isAiAvailable } from './ai';
import { blankCanvas, analyzeColorCoverage, parseDocumentFile, renderPdfPageHighRes } from './docPreview';
import {
  loadPricingConfig,
  savePricingConfig,
  resetPricingConfig,
} from './pricingConfig';
import {
  TIER_NAMES,
  KIND_LABELS,
  calculateEstimate,
  formatSimpleReceipt,
} from './pricing';
import { jsPDF } from 'jspdf';
import * as docx from 'docx';
import JSZip from 'jszip';

export default function initStudio() {
  const $ = (id) => document.getElementById(id);
  const M = 0.08;
  let DPI = 300;
  const PER = { in: 1, cm: 1 / 2.54, mm: 1 / 25.4 };

  const T = {
    '2x2 ID': [[2, 2]],
    '1x1 ID': [[1, 1]],
    'Passport 35×45 mm': [[1.378, 1.772]],
    '3x3': [[3, 3]],
    '1.5x1.5': [[1.5, 1.5]],
    'Package: 4 of 2x2 + 8 of 1x1': [[2, 2, 4], [1, 1, 8]],
    'Package: 4 passport + 4 of 1x1': [[1.378, 1.772, 4], [1, 1, 4]],
    'Wallet 2.5×3.5': [[2.5, 3.5]],
    'Full page photo': '1',
    'Collage 2 photos': '2',
    'Collage 4 photos': '4',
    '4x6 cm': [[1.575, 2.362]],
    'My mix (choose quantities)': 'x',
    'Custom size': 'c',
  };

  const P = {
    '4R (4×6 in)': [4, 6],
    '3R (3.5×5 in)': [3.5, 5],
    '5R (5×7 in)': [5, 7],
    '8R (8×10 in)': [8, 10],
    'A4': [8.27, 11.69],
    'Letter': [8.5, 11],
    'Long (8.5×13 in)': [8.5, 13],
    'A5': [5.83, 8.27],
  };

  $('tpl').replaceChildren(...Object.keys(T).map((k) => new Option(k, k)));
  $('paper').replaceChildren(...Object.keys(P).map((k) => new Option(k, k)));
  $('paper').value = 'A4';

  // State
  let photos = [];
  let sel = null;
  let pages = [];
  let over = {};
  let docItems = []; // uploaded PDF, DOCX, image, TXT/CSV documents
  let layoutDocs = []; // derived photo layout sheets for combined pricing
  let extraServices = []; // ID packages, lamination, PVC ID, tarpaulin, coil binding
  let pricingConfig = loadPricingConfig();
  let uid = 0;
  let docUid = 0;
  let svcUid = 0;
  let busyTimer = null;
  let printTimer = null;
  let sliderRaf = 0;
  let unit = 'in';

  // Toast Notification helper
  function toast(text, type = '') {
    const wrap = $('toast-wrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`.trim();
    el.textContent = text;
    wrap.append(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 2800);
  }

  const say = (t) => { $('msg').textContent = t; };
  const setBusy = (on) => { $('busy-bar').hidden = !on; };

  // Tab switching
  const tabBtns = [...document.querySelectorAll('.tab-btn')];
  function switchTab(name) {
    tabBtns.forEach((b) => {
      const active = b.dataset.tab === name;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active);
    });
    ['photos', 'docs', 'rates'].forEach((t) => {
      $('panel-' + t).hidden = t !== name;
    });
  }
  tabBtns.forEach((b) => { b.onclick = () => switchTab(b.dataset.tab); });
  $('jump-receipt').onclick = () => {
    switchTab('rates');
    if (window.innerWidth <= 960) $('panel-rates').scrollIntoView({ behavior: 'smooth' });
  };
  $('mb-receipt').onclick = () => {
    switchTab('rates');
    $('panel-rates').scrollIntoView({ behavior: 'smooth' });
  };

  function updateBadges() {
    const bp = $('badge-photos');
    bp.hidden = photos.length === 0;
    bp.textContent = String(photos.length);
    const bd = $('badge-docs');
    const docTotal = docItems.length + extraServices.length;
    bd.hidden = docTotal === 0;
    bd.textContent = String(docTotal);
    $('stage-empty').hidden = photos.length > 0 || docTotal > 0;
  }

  // Theme
  const isDark = () =>
    (document.documentElement.dataset.theme ||
      (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const applyTheme = (t) => {
    if (t) document.documentElement.dataset.theme = t;
    $('theme').textContent = isDark() ? 'Light' : 'Dark';
    $('theme').setAttribute('aria-label', `Switch to ${isDark() ? 'light' : 'dark'} theme`);
  };
  $('theme').onclick = () => {
    const t = isDark() ? 'light' : 'dark';
    applyTheme(t);
    try { localStorage.setItem('theme', t); } catch {}
  };
  try { applyTheme(localStorage.getItem('theme')); } catch { applyTheme(); }

  // Layout packing
  function pack(W, H, list, gap, m) {
    const out = [[]];
    let x = m, y = m, row = 0;
    for (const [w, h] of list) {
      if (w > W - 2 * m + 0.001 || h > H - 2 * m + 0.001) continue;
      if (x + w > W - m + 0.001) { x = m; y += row + gap; row = 0; }
      if (y + h > H - m + 0.001) { out.push([]); x = m; y = m; row = 0; }
      out[out.length - 1].push({ x, y, w, h });
      x += w + gap;
      row = Math.max(row, h);
    }
    for (const p of out) {
      if (!p.length || $('pos').value === 't') continue;
      const dx = (W - Math.max(...p.map((s) => s.x + s.w)) - m) / 2;
      const dy = (H - Math.max(...p.map((s) => s.y + s.h)) - m) / 2;
      p.forEach((s) => { s.x += dx; s.y += dy; });
    }
    return out;
  }

  function layout() {
    let t = T[$('tpl').value];
    const base = P[$('paper').value];
    const gap = +$('gap').value;
    const o = $('orient').value;
    $('custom').hidden = t !== 'c';
    $('mix').hidden = t !== 'x';
    if (t === 'x') {
      t = [
        [2, 2, +$('m2').value],
        [1, 1, +$('m1').value],
        [1.378, 1.772, +$('mp').value],
      ].filter((a) => a[2] > 0);
      if (!t.length) t = [[2, 2, 1]];
    }
    if (t === 'c') {
      t = [[+$('cw').value * PER[$('unit').value] || 1, +$('ch').value * PER[$('unit').value] || 1]];
    }
    const sizes = o === 'p' ? [base] : o === 'l' ? [[base[1], base[0]]] : [base, [base[1], base[0]]];
    const um = $('mar').value === '' ? null : Math.min(1.5, Math.max(0, +$('mar').value * PER[$('unit').value]));
    let best;
    for (const [W, H] of sizes) {
      if (typeof t === 'string') {
        const n = +t;
        const cols = n === 4 ? 2 : n === 2 && W > H ? 2 : 1;
        const rows = n / cols;
        const m = um ?? (n === 1 ? 0 : 0.15);
        const w = (W - 2 * m - gap * (cols - 1)) / cols;
        const h = (H - 2 * m - gap * (rows - 1)) / rows;
        const need = Math.max(1, Math.ceil(photos.length / n));
        const pg = Array.from({ length: need }, () =>
          Array.from({ length: n }, (_, i) => ({
            x: m + (i % cols) * (w + gap),
            y: m + Math.floor(i / cols) * (h + gap),
            w, h,
          }))
        );
        best = { W, H, pg, n };
        break;
      }
      for (const [g, m] of um === null ? [[gap, M], [gap, 0], [0, 0]] : [[gap, um], [0, um]]) {
        let pg, n;
        if (t[0][2]) {
          pg = pack(W, H, t.flatMap(([w, h, c]) => Array(c).fill([w, h])), g, m);
          n = pg[0].length - pg.length * 0.001;
        } else {
          pg = [pack(W, H, Array(400).fill(t[0]), g, m)[0]];
          n = pg[0].length;
        }
        if (!best || n > best.n) best = { W, H, pg, n };
      }
    }
    return best;
  }

  // Fresh default photo state
  const fresh = () => ({
    zoom: 1, px: 0.5, py: 0.25,
    bri: 100, con: 100,
    bgc: '', bgmode: 'ai', tol: 45, feather: 2, choke: 0, defringe: true,
    rot: 0, flip: false, bw: false, ang: 0, warm: 0, sharp: 0,
    label: '',
  });

  // Process a single photo (with cached AI mask + feather/choke/defringe + custom BG image)
  function process(p, maxDim = 1600) {
    const s = p.img;
    const r = p.rot % 180 !== 0;
    const k = Math.min(1, maxDim / Math.max(s.width, s.height));
    const W = Math.max(1, Math.round((r ? s.height : s.width) * k));
    const H = Math.max(1, Math.round((r ? s.width : s.height) * k));
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d');

    // Trigger on-device AI segmentation when needed
    if (p.bgc && p.bgmode === 'ai' && isAiAvailable() && !p.mask && !p.busy) {
      p.busy = true;
      setBusy(true);
      say('AI is isolating the subject on-device…');
      aiMask(s)
        .then((m) => {
          p.mask = m;
          process(p);
          draw();
          say('AI cutout ready. Adjust smoothness or edge shrink if needed.');
          toast('AI background removed', 'success');
        })
        .catch(() => {
          say('AI unavailable — using Smart Plain Wall remover.');
          toast('Switched to Smart Wall remover');
          process(p);
          draw();
        })
        .finally(() => {
          p.busy = false;
          setBusy(false);
        });
    }

    const place = (ctx, img) => {
      ctx.translate(W / 2, H / 2);
      const g = (Math.abs(p.ang) * Math.PI) / 180;
      const z = Math.cos(g) + Math.sin(g) * Math.max(W / H, H / W);
      ctx.scale(p.flip ? -z : z, z);
      ctx.rotate(((p.rot + p.ang) * Math.PI) / 180);
      ctx.drawImage(img, (-s.width * k) / 2, (-s.height * k) / 2, s.width * k, s.height * k);
    };

    x.save();
    place(x, s);
    x.restore();

    const imgData = x.getImageData(0, 0, W, H);
    const a = imgData.data;

    if (p.bgc) {
      let maskData = null;
      if (p.bgmode === 'ai' && p.mask) {
        const mc = document.createElement('canvas');
        mc.width = W;
        mc.height = H;
        const mctx = mc.getContext('2d');
        mctx.save();
        place(mctx, p.mask);
        mctx.restore();
        maskData = mctx.getImageData(0, 0, W, H).data;
      }
      applyMaskToImageData(imgData, maskData, W, H, {
        tol: p.tol,
        feather: p.feather,
        choke: p.choke,
        defringe: p.defringe,
        mode: maskData ? 'ai' : p.bgmode === 'chroma' ? 'chroma' : 'smart',
      });
    }

    const b = p.bri / 100;
    const ct = p.con / 100;
    for (let n = 0; n < a.length; n += 4) {
      if (p.bw) {
        const g = 0.3 * a[n] + 0.59 * a[n + 1] + 0.11 * a[n + 2];
        a[n] = a[n + 1] = a[n + 2] = g;
      }
      a[n] = (a[n] * b - 128) * ct + 128 + p.warm;
      a[n + 1] = (a[n + 1] * b - 128) * ct + 128;
      a[n + 2] = (a[n + 2] * b - 128) * ct + 128 - p.warm;
    }

    if (p.sharp > 0) {
      const o = new Uint8ClampedArray(a);
      const R = W * 4;
      for (let n = R; n < a.length - R; n += 4) {
        for (let j = 0; j < 3; j++) {
          const i = n + j;
          a[i] = o[i] + p.sharp * (o[i] * 4 - o[i - 4] - o[i + 4] - o[i - R] - o[i + R]) * 0.5;
        }
      }
    }

    x.putImageData(imgData, 0, 0);

    // Composite replacement background (solid color or custom image)
    if (p.bgc && p.bgc !== 'none') {
      x.globalCompositeOperation = 'destination-over';
      if (p.bgImg) {
        const bi = p.bgImg;
        const bk = Math.max(W / bi.width, H / bi.height);
        x.drawImage(bi, (W - bi.width * bk) / 2, (H - bi.height * bk) / 2, bi.width * bk, bi.height * bk);
      } else {
        x.fillStyle = p.bgc;
        x.fillRect(0, 0, W, H);
      }
      x.globalCompositeOperation = 'source-over';
    }

    p.out = c;
  }

  // Sync swatch UI
  function syncSwatches(bgc) {
    const swatches = [...document.querySelectorAll('#bg-swatches .swatch[data-bg]')];
    let matched = false;
    swatches.forEach((sw) => {
      const active = sw.dataset.bg === bgc;
      sw.classList.toggle('active', active);
      if (active) matched = true;
    });
    const customWrap = document.querySelector('#bg-swatches .custom-color');
    if (customWrap) {
      customWrap.classList.toggle('active', !!bgc && !matched);
      if (bgc && bgc !== 'none' && bgc.startsWith('#')) {
        $('bgcustom').value = bgc;
      }
    }
  }

  function syncSliderLabels(p) {
    if (!p) return;
    $('val-tol').textContent = String(p.tol);
    $('val-feather').textContent = String(p.feather);
    $('val-choke').textContent = p.choke > 0 ? `+${p.choke}` : String(p.choke);
    $('val-zoom').textContent = `${Number(p.zoom).toFixed(2)}×`;
    $('val-bri').textContent = String(p.bri);
    $('val-con').textContent = String(p.con);
    $('val-warm').textContent = p.warm > 0 ? `+${p.warm}` : String(p.warm);
    $('val-sharp').textContent = String(p.sharp);
    $('val-ang').textContent = `${p.ang}°`;
  }

  // Render layout pages
  function drawBase() {
    const L = layout();
    const box = $('pages');
    box.textContent = '';
    pages = [];
    if (!photos.length) {
      pages.size = [L.W, L.H];
      updateDimensions(L);
      updateBadges();
      rebuildLayoutDocs();
      return;
    }

    let i = 0;
    L.pg.forEach((slots, pi) => {
      const c = document.createElement('canvas');
      c.width = Math.round(L.W * DPI);
      c.height = Math.round(L.H * DPI);
      const x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c.width, c.height);

      slots.forEach((s, si) => {
        const key = `${pi}-${si}`;
        const [X, Y, W, H] = [s.x, s.y, s.w, s.h].map((v) => v * DPI);
        let p = photos.find((q) => q.id === over[key]);
        if (!p && photos.length) {
          const t = T[$('tpl').value];
          p = typeof t === 'string' && t !== 'c' ? photos[i] : photos[Math.floor((si * photos.length) / slots.length)];
        }
        i++;
        s.p = p;
        if (p && p.out) {
          const o = p.out;
          const k = Math.max(W / o.width, H / o.height) * p.zoom;
          const w = o.width * k;
          const h = o.height * k;
          s.ox = (W - w) * p.px;
          s.oy = (H - h) * p.py;
          s.dw = w;
          s.dh = h;
          x.save();
          x.beginPath();
          x.rect(X, Y, W, H);
          x.clip();
          x.drawImage(o, X + s.ox, Y + s.oy, w, h);
          const nm = (p.label || $('name').value).trim();
          if (nm) {
            const bh = H * 0.13;
            x.fillStyle = '#fff';
            x.fillRect(X, Y + H - bh, W, bh);
            x.fillStyle = '#000';
            x.font = `bold ${bh * 0.62}px sans-serif`;
            x.textAlign = 'center';
            x.textBaseline = 'middle';
            x.fillText(nm, X + W / 2, Y + H - bh / 2, W * 0.94);
          }
          x.restore();
        } else {
          x.fillStyle = '#e2e8f0';
          x.fillRect(X + 2, Y + 2, W - 4, H - 4);
        }
        if ($('cut').checked) {
          x.strokeStyle = '#64748b';
          x.lineWidth = Math.max(1.5, DPI / 180);
          x.strokeRect(X, Y, W, H);
        }
      });

      bindCanvas(c, slots, pi);
      box.append(c);
      pages.push(c);
    });

    const totalSlots = L.pg.reduce((a, p) => a + p.length, 0);
    say(
      totalSlots
        ? `${totalSlots} photo slot(s) on ${pages.length} page(s). Drag any photo inside a slot to reposition.`
        : 'This size does not fit. Try bigger paper or a smaller margin.'
    );
    $('pageCss').textContent = `@page{size:${L.W}in ${L.H}in;margin:0}`;
    pages.size = [L.W, L.H];
    updateDimensions(L);
    updateBadges();
    rebuildLayoutDocs();

    clearTimeout(printTimer);
    printTimer = setTimeout(printReady, 500);
  }

  function updateDimensions(L) {
    unit = $('unit').value;
    const s = L.pg[0]?.[0] || { w: 2, h: 2 };
    const f = (v) => +(v / PER[unit]).toFixed(unit === 'mm' ? 1 : 2);
    $('dims').textContent = `Paper ${f(L.W)} × ${f(L.H)} ${unit} · Photo ${f(s.w)} × ${f(s.h)} ${unit}`;
  }

  function printReady() {
    $('printArea').replaceChildren(
      ...pages.map((c) => {
        const m = new Image();
        m.src = c.toDataURL('image/jpeg', 0.95);
        return m;
      })
    );
  }

  function hit(c, slots, e) {
    const r = c.getBoundingClientRect();
    const x = ((e.clientX - r.left) * c.width) / r.width / DPI;
    const y = ((e.clientY - r.top) * c.height) / r.height / DPI;
    return slots.findIndex((s) => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h);
  }

  function bindCanvas(c, slots, pi) {
    c.onpointerdown = (e) => {
      const s = slots[hit(c, slots, e)];
      if (!s || !s.p) return;
      const p = s.p;
      select(p);
      const k = c.width / c.getBoundingClientRect().width;
      const sx = e.clientX, sy = e.clientY;
      const px = p.px, py = p.py;
      const fx = s.w * DPI - s.dw;
      const fy = s.h * DPI - s.dh;
      const move = (v) => {
        if (fx) p.px = Math.min(1, Math.max(0, px + ((v.clientX - sx) * k) / fx));
        if (fy) p.py = Math.min(1, Math.max(0, py + ((v.clientY - sy) * k) / fy));
      };
      const up = (v) => {
        move(v);
        removeEventListener('pointerup', up);
        if (p.px !== px || p.py !== py) draw();
      };
      addEventListener('pointerup', up);
    };
    c.ondragover = (e) => e.preventDefault();
    c.ondrop = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const j = hit(c, slots, e);
      const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
      const added = files.length ? await loadPhotos(files) : [];
      const id = added[0]?.id || +e.dataTransfer.getData('id');
      if (j >= 0 && id) {
        over[`${pi}-${j}`] = id;
        draw();
      }
    };
  }

  // Undo / Redo History
  const CT = ['unit', 'tpl', 'paper', 'orient', 'gap', 'mar', 'pos', 'cut', 'name', 'cw', 'ch', 'm2', 'm1', 'mp'];
  const KEYS = Object.keys(fresh());
  const val = (i) => (i === 'cut' ? $(i).checked : $(i).value);
  const state = () => ({ ui: CT.map(val), over: { ...over }, list: photos.map((p) => [p.id, KEYS.map((k) => p[k])]) });
  const bank = {};
  let hist = [], at = -1, histBusy = false;

  function record() {
    if (histBusy) return;
    photos.forEach((p) => (bank[p.id] = p));
    const s = JSON.stringify(state());
    if (s === hist[at]) return;
    hist = hist.slice(0, at + 1);
    hist.push(s);
    if (hist.length > 40) hist.shift();
    at = hist.length - 1;
  }

  function restore(s) {
    histBusy = true;
    CT.forEach((i, n) => {
      if (i === 'cut') $(i).checked = s.ui[n];
      else $(i).value = s.ui[n];
    });
    over = { ...s.over };
    photos = s.list
      .filter(([id]) => bank[id])
      .map(([id, v]) => {
        const p = bank[id];
        KEYS.forEach((k, n) => (p[k] = v[n]));
        process(p);
        return p;
      });
    draw();
    select(photos.find((p) => p === sel) || photos[0] || null);
    histBusy = false;
  }

  function draw() {
    drawBase();
    record();
    preview();
  }

  function crop(p, w, h, c) {
    const o = p.out;
    const W = (c.width = Math.round(w * 240));
    const H = (c.height = Math.round(h * 240));
    const k = Math.max(W / o.width, H / o.height) * p.zoom;
    c.getContext('2d').drawImage(o, (W - o.width * k) * p.px, (H - o.height * k) * p.py, o.width * k, o.height * k);
    return c;
  }

  const slotSize = () => layout().pg[0]?.[0] || { w: 2, h: 2 };

  function preview(raw = false) {
    if (!sel || !sel.out) return;
    const s = slotSize();
    const c = $('prev');
    if (raw) {
      const W = (c.width = Math.round(s.w * 240));
      const H = (c.height = Math.round(s.h * 240));
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, W, H);
      const i = sel.img;
      const k = Math.min(W / i.width, H / i.height);
      ctx.drawImage(i, (W - i.width * k) / 2, (H - i.height * k) / 2, i.width * k, i.height * k);
      return;
    }
    crop(sel, s.w, s.h, c);
    const x = c.getContext('2d');
    const W = c.width, H = c.height;
    x.strokeStyle = '#0ea5e9';
    x.lineWidth = Math.max(2, W / 140);
    x.setLineDash([10, 7]);
    x.beginPath();
    x.ellipse(W / 2, H * 0.43, W * 0.23, H * 0.31, 0, 0, Math.PI * 2);
    x.moveTo(W / 2, 0);
    x.lineTo(W / 2, H);
    x.stroke();
  }
  $('prev').onpointerdown = () => preview(true);
  $('prev').onpointerup = $('prev').onpointerleave = () => preview(false);

  function select(p) {
    sel = p;
    $('editor').hidden = !p;
    if (p) {
      ['zoom', 'bri', 'con', 'bgmode', 'tol', 'feather', 'choke', 'ang', 'warm', 'sharp', 'label'].forEach((k) => {
        if ($(k)) $(k).value = p[k];
      });
      $('defringe').checked = !!p.defringe;
      $('bgc').value = p.bgc;
      $('bgimg-clear').hidden = !p.bgImg;
      syncSwatches(p.bgc);
      syncSliderLabels(p);
    }
    renderTray();
    preview();
  }

  function renderTray() {
    $('tray').replaceChildren(
      ...photos.map((p) => {
        const wrap = document.createElement('div');
        wrap.className = `tray-item${p === sel ? ' on' : ''}`;
        wrap.tabIndex = 0;
        wrap.title = p.file;
        const m = new Image();
        m.src = p.img.src;
        m.alt = p.file;
        wrap.append(m);
        wrap.onclick = () => select(p);
        wrap.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') select(p); };
        wrap.draggable = true;
        wrap.ondragstart = (e) => e.dataTransfer.setData('id', p.id);
        return wrap;
      })
    );
  }

  async function loadPhotos(files) {
    const added = [];
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue;
      const img = new Image();
      img.src = await new Promise((r) => {
        const fr = new FileReader();
        fr.onload = () => r(fr.result);
        fr.readAsDataURL(f);
      });
      try { await img.decode(); } catch { toast(`Could not open ${f.name}`, 'error'); continue; }
      const p = { id: ++uid, img, file: f.name.replace(/\.[^.]+$/, ''), ...fresh() };
      process(p);
      photos.push(p);
      added.push(p);
    }
    if (added.length) {
      draw();
      select(added[0]);
      toast(`Added ${added.length} photo${added.length > 1 ? 's' : ''}`, 'success');
    }
    return added;
  }

  // Wire photo upload controls
  $('add').onclick = () => $('file').click();
  $('photo-drop').onclick = () => $('file').click();
  $('photo-drop').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') $('file').click(); };
  $('file').onchange = (e) => { loadPhotos([...e.target.files]); e.target.value = ''; };
  $('cam').onclick = () => $('camf').click();
  $('camf').onchange = (e) => { loadPhotos([...e.target.files]); e.target.value = ''; };

  // Wire layout controls
  ['tpl', 'paper', 'orient', 'gap', 'mar', 'pos', 'cut', 'name', 'cw', 'ch', 'm2', 'm1', 'mp'].forEach((id) => {
    $(id).onchange = () => { over = {}; draw(); };
  });

  $('unit').onchange = () => {
    const to = $('unit').value;
    ['cw', 'ch', 'mar'].forEach((i) => {
      if ($(i).value !== '') $(i).value = (+$(i).value * PER[unit] / PER[to]).toFixed(3);
    });
    unit = to;
    draw();
  };

  // Debounced slider edit using rAF for smooth 60fps interaction
  const scheduleEdit = (fast = true) => {
    if (!sel) return;
    syncSliderLabels(sel);
    cancelAnimationFrame(sliderRaf);
    sliderRaf = requestAnimationFrame(() => {
      process(sel, fast ? 900 : 1600);
      drawBase();
      preview();
    });
  };

  ['zoom', 'bri', 'con', 'tol', 'feather', 'choke', 'ang', 'warm', 'sharp'].forEach((k) => {
    $(k).oninput = (e) => {
      if (!sel) return;
      sel[k] = +e.target.value;
      scheduleEdit(true);
    };
    $(k).onchange = () => {
      if (!sel) return;
      process(sel, 1600);
      draw();
    };
  });

  $('label').oninput = (e) => { if (!sel) return; sel.label = e.target.value; drawBase(); };
  $('defringe').onchange = (e) => { if (!sel) return; sel.defringe = e.target.checked; process(sel); draw(); };
  $('bgmode').onchange = (e) => {
    if (!sel) return;
    sel.bgmode = e.target.value;
    if (sel.bgc) { process(sel); draw(); }
  };

  // Swatch buttons
  document.querySelectorAll('#bg-swatches .swatch[data-bg]').forEach((sw) => {
    sw.onclick = () => {
      if (!sel) return;
      sel.bgc = sw.dataset.bg;
      if (!sel.bgc) sel.bgImg = null;
      $('bgimg-clear').hidden = !sel.bgImg;
      syncSwatches(sel.bgc);
      process(sel);
      draw();
    };
  });
  $('bgcustom').oninput = (e) => {
    if (!sel) return;
    sel.bgc = e.target.value;
    sel.bgImg = null;
    $('bgimg-clear').hidden = true;
    syncSwatches(sel.bgc);
    scheduleEdit(true);
  };
  $('bgcustom').onchange = () => { if (sel) { process(sel); draw(); } };

  // Custom background image
  $('bgimg-btn').onclick = () => $('bgimg-file').click();
  $('bgimg-file').onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f || !sel) return;
    const img = new Image();
    img.src = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
    try { await img.decode(); } catch { return toast('Could not load background image', 'error'); }
    sel.bgImg = img;
    sel.bgc = '#ffffff';
    $('bgimg-clear').hidden = false;
    syncSwatches('custom');
    process(sel);
    draw();
    toast('Background image applied', 'success');
  };
  $('bgimg-clear').onclick = () => {
    if (!sel) return;
    sel.bgImg = null;
    $('bgimg-clear').hidden = true;
    process(sel);
    draw();
  };

  // Quick photo actions
  $('rot').onclick = () => { if (!sel) return; sel.rot = (sel.rot + 90) % 360; process(sel); draw(); };
  $('flip').onclick = () => { if (!sel) return; sel.flip = !sel.flip; process(sel); draw(); };
  $('bw').onclick = () => { if (!sel) return; sel.bw = !sel.bw; process(sel); draw(); };
  $('reset').onclick = () => { if (!sel) return; Object.assign(sel, fresh(), { mask: sel.mask, bgImg: null }); select(sel); process(sel); draw(); toast('Photo reset'); };
  $('dup').onclick = () => {
    if (!sel) return;
    const copy = { ...sel, id: ++uid };
    photos.push(copy);
    draw();
    select(copy);
    toast('Photo duplicated');
  };
  $('del').onclick = () => {
    if (!sel) return;
    photos = photos.filter((p) => p !== sel);
    over = {};
    draw();
    select(photos[0] || null);
    toast('Photo removed');
  };
  $('all').onclick = () => {
    if (!sel) return;
    for (const p of photos) {
      if (p === sel) continue;
      ['bri', 'con', 'bgc', 'bgmode', 'tol', 'feather', 'choke', 'defringe', 'bw', 'warm', 'sharp'].forEach((k) => (p[k] = sel[k]));
      p.bgImg = sel.bgImg || null;
      process(p);
    }
    draw();
    toast('Applied edits to all photos', 'success');
  };
  $('auto').onclick = () => {
    if (!sel) return;
    const x = document.createElement('canvas').getContext('2d');
    x.canvas.width = x.canvas.height = 50;
    x.drawImage(sel.img, 0, 0, 50, 50);
    const d = x.getImageData(0, 0, 50, 50).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += (d[i] + d[i + 1] + d[i + 2]) / 3;
    sel.bri = Math.round(Math.min(132, Math.max(84, (100 * 135) / (sum / 2500 || 135))));
    sel.con = 108;
    sel.sharp = Math.max(sel.sharp, 0.2);
    select(sel);
    process(sel);
    draw();
    toast('Auto enhanced', 'success');
  };

  // Undo / Redo buttons
  $('undo').onclick = () => { if (at > 0) restore(JSON.parse(hist[--at])); };
  $('redo').onclick = () => { if (at < hist.length - 1) restore(JSON.parse(hist[++at])); };

  // Save helpers
  const saveBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast(`Saved ${filename}`, 'success');
  };
  const toBlob = (c, type) => new Promise((r) => c.toBlob(r, type, 0.95));
  const needPhotos = () => (photos.length && pages.length ? true : (toast('Add a photo first', 'error'), false));

  $('cutout').onclick = async () => {
    if (!sel || !sel.bgc) return toast('Pick a background option first', 'error');
    process(sel, 2000);
    saveBlob(await toBlob(sel.out, 'image/png'), `${sel.file || 'photo'}-cutout.png`);
  };

  const runExport = async (fn) => {
    if (!needPhotos()) return;
    histBusy = true;
    setBusy(true);
    DPI = +$('dpi').value;
    try {
      drawBase();
      await fn();
    } catch {
      toast('Export failed. Try 300 DPI.', 'error');
    }
    DPI = 300;
    drawBase();
    setBusy(false);
    histBusy = false;
  };

  $('pdf').onclick = () =>
    runExport(() => {
      const [W, H] = pages.size;
      const o = W > H ? 'l' : 'p';
      const d = new jsPDF({ unit: 'in', format: [W, H], orientation: o });
      pages.forEach((c, i) => {
        if (i) d.addPage([W, H], o);
        d.addImage(c.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, W, H);
      });
      saveBlob(d.output('blob'), 'photo-layout.pdf');
    });

  $('docx').onclick = () =>
    runExport(async () => {
      const [W, H] = pages.size;
      const sections = await Promise.all(
        pages.map(async (c) => ({
          properties: {
            page: { size: { width: Math.round(W * 1440), height: Math.round(H * 1440) }, margin: { top: 0, bottom: 0, left: 0, right: 0 } },
          },
          children: [
            new docx.Paragraph({
              children: [
                new docx.ImageRun({
                  data: await (await toBlob(c, 'image/jpeg')).arrayBuffer(),
                  transformation: { width: W * 96, height: H * 96 },
                  floating: { horizontalPosition: { relative: 'page', offset: 0 }, verticalPosition: { relative: 'page', offset: 0 } },
                }),
              ],
            }),
          ],
        }))
      );
      saveBlob(await docx.Packer.toBlob(new docx.Document({ sections })), 'photo-layout.docx');
    });

  $('png').onclick = () => runExport(async () => {
    for (let i = 0; i < pages.length; i++) saveBlob(await toBlob(pages[i], 'image/png'), `layout-${i + 1}.png`);
  });
  $('jpg').onclick = () => runExport(async () => {
    for (let i = 0; i < pages.length; i++) saveBlob(await toBlob(pages[i], 'image/jpeg'), `layout-${i + 1}.jpg`);
  });

  $('print').onclick = () => {
    if (!needPhotos()) return;
    printReady();
    setTimeout(() => window.print(), 250);
  };

  $('zip').onclick = async () => {
    if (!needPhotos()) return;
    const z = new JSZip();
    const s = slotSize();
    let n = 0;
    for (const p of photos) {
      const b = await toBlob(crop(p, s.w, s.h, document.createElement('canvas')), 'image/jpeg');
      z.file(`${++n}-${(p.label || p.file).replace(/[^\w .-]/g, '_')}.jpg`, b);
    }
    saveBlob(await z.generateAsync({ type: 'blob' }), 'id-photos.zip');
  };

  $('cal').onclick = () => {
    const d = new jsPDF({ unit: 'in', format: P[$('paper').value] });
    d.rect(0.5, 0.5, 1, 1);
    d.setFontSize(10);
    d.text(['Print at 100% or Actual size.', 'This square must measure exactly 1 inch (25.4 mm).'], 0.5, 1.8);
    saveBlob(d.output('blob'), 'calibration.pdf');
  };

  $('psave').onclick = () => {
    if (!needPhotos()) return;
    saveBlob(
      new Blob([JSON.stringify({ ...state(), img: photos.map((p) => [p.img.src, p.file]) })], { type: 'application/json' }),
      'photo-project.json'
    );
  };
  $('popen').onclick = () => $('projf').click();
  $('projf').onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const s = JSON.parse(await f.text());
      for (let n = 0; n < s.list.length; n++) {
        const img = new Image();
        img.src = s.img[n][0];
        await img.decode();
        const id = s.list[n][0];
        bank[id] = { id, img, file: s.img[n][1], ...fresh() };
        uid = Math.max(uid, id);
      }
      sel = null;
      restore(s);
      record();
      toast('Project loaded', 'success');
    } catch {
      histBusy = false;
      toast('Invalid project file', 'error');
    }
  };

  // ========================
  // PRICING & 2026 PH CONFIG
  // ========================
  const syncConfigTextarea = () => {
    const ta = $('cfg-json');
    if (ta) ta.value = JSON.stringify(pricingConfig, null, 2);
  };
  syncConfigTextarea();

  $('cfg-apply').onclick = () => {
    try {
      const parsed = JSON.parse($('cfg-json').value);
      if (!parsed || !parsed.pricing_config) throw new Error('Missing pricing_config root object');
      pricingConfig = parsed;
      savePricingConfig(pricingConfig);
      renderPricing();
      toast('2026 PH pricing config updated', 'success');
    } catch (err) {
      toast(`Invalid JSON: ${err.message}`, 'error');
    }
  };

  $('cfg-reset').onclick = () => {
    pricingConfig = resetPricingConfig();
    syncConfigTextarea();
    renderPricing();
    toast('Reset to default 2026 PH rates', 'success');
  };

  // Extra printing services (ID packages, lamination, PVC ID, tarpaulin, coil binding)
  function getServiceDef(key) {
    const pc = pricingConfig.pricing_config;
    const map = {
      id_1x1: { label: 'ID Package: 1x1 (8 pcs)', unit: 'package', unitPrice: pc.photo_id_printing.packages['1x1'].price },
      id_2x2: { label: 'ID Package: 2x2 (6 pcs)', unit: 'package', unitPrice: pc.photo_id_printing.packages['2x2'].price },
      id_passport: { label: 'ID Package: Passport (6 pcs)', unit: 'package', unitPrice: pc.photo_id_printing.packages.passport.price },
      lam_short: { label: 'Lamination: Short', unit: 'sheet', unitPrice: pc.lamination.short },
      lam_a4: { label: 'Lamination: A4', unit: 'sheet', unitPrice: pc.lamination.a4 },
      lam_long: { label: 'Lamination: Long', unit: 'sheet', unitPrice: pc.lamination.long },
      pvc_single: { label: 'PVC ID Card (single-sided)', unit: 'card', unitPrice: pc.pvc_id_card.single_sided, note: 'Lanyard not included' },
      pvc_double: { label: 'PVC ID Card (double-sided)', unit: 'card', unitPrice: pc.pvc_id_card.double_sided, note: 'Lanyard not included' },
      tarp: { label: 'Tarpaulin (standard)', unit: 'sq ft', unitPrice: pc.tarpaulin.standard, minOrder: pc.tarpaulin.minimum_order },
      bind_s60: { label: 'Coil Binding: Short (≤60 pgs)', unit: 'doc', unitPrice: pc.binding.coil_binding.short_60_pages },
      bind_l60: { label: 'Coil Binding: Long (≤60 pgs)', unit: 'doc', unitPrice: pc.binding.coil_binding.long_60_pages },
      bind_s100: { label: 'Coil Binding: Short (≤100 pgs)', unit: 'doc', unitPrice: pc.binding.coil_binding.short_100_pages },
      bind_l100: { label: 'Coil Binding: Long (≤100 pgs)', unit: 'doc', unitPrice: pc.binding.coil_binding.long_100_pages },
      bind_s120: { label: 'Coil Binding: Short (≤120 pgs)', unit: 'doc', unitPrice: pc.binding.coil_binding.short_120_pages },
      bind_l120: { label: 'Coil Binding: Long (≤120 pgs)', unit: 'doc', unitPrice: pc.binding.coil_binding.long_120_pages },
    };
    return map[key];
  }

  $('svc-add').onclick = () => {
    const def = getServiceDef($('svc-type').value);
    if (!def) return;
    const qty = Math.max(1, Number($('svc-qty').value) || 1);
    extraServices.push({ id: `svc-${++svcUid}`, ...def, qty });
    updateBadges();
    renderPricing();
    toast(`Added ${def.label}`, 'success');
  };

  function rebuildLayoutDocs() {
    if (!photos.length || !pages.length) {
      layoutDocs = [];
      renderPricing();
      return;
    }
    const lk = $('lk').value;
    const copies = Math.max(1, Math.floor(+$('copies').value) || 1);
    const lp = pages.map((c, idx) => {
      const thumb = blankCanvas(280, Math.round(280 * (c.height / Math.max(1, c.width))));
      thumb.getContext('2d').drawImage(c, 0, 0, thumb.width, thumb.height);
      const cov = analyzeColorCoverage(thumb);
      return {
        pageNumber: idx + 1,
        w: pages.size[0],
        h: pages.size[1],
        canvas: thumb,
        thumbDataUrl: thumb.toDataURL('image/jpeg', 0.8),
        ...cov,
      };
    });
    layoutDocs = [
      {
        id: 'layout-group',
        name: `Photo layout (${$('paper').value})`,
        kind: lk,
        copies,
        colorMode: 'auto',
        duplex: false,
        fileType: 'layout',
        isLayout: true,
        pages: lp,
      },
    ];
    renderPricing();
  }

  // Upload & analyze multiple documents (PDF, DOCX, Images, TXT/CSV)
  async function analyzeFiles(files) {
    if (!files.length) return;
    setBusy(true);
    let addedCount = 0;
    for (const f of files) {
      say(`Analyzing ${f.name}…`);
      try {
        const parsed = await parseDocumentFile(f);
        docItems.push({
          id: `doc-${++docUid}`,
          name: f.name,
          kind: $('dk').value,
          copies: Math.max(1, Math.floor(+$('copies').value) || 1),
          colorMode: 'auto',
          duplex: false,
          fileType: parsed.kind,
          pdfDoc: parsed.pdfDoc || null,
          pages: parsed.pages,
          isLayout: false,
        });
        addedCount++;
        renderPricing();
      } catch (err) {
        toast(err?.message || `Could not read ${f.name}`, 'error');
      }
    }
    setBusy(false);
    updateBadges();
    if (addedCount) {
      say(`Added ${addedCount} document${addedCount > 1 ? 's' : ''}. Click any thumbnail to preview.`);
      toast(`Added ${addedCount} document${addedCount > 1 ? 's' : ''}`, 'success');
    }
  }

  // Render individual document cards + service cards + summary + simplified receipt
  function renderPricing() {
    const allDocs = [...layoutDocs, ...docItems];
    const est = calculateEstimate(allDocs, extraServices, pricingConfig);

    const totalText = `₱${est.grandTotal.toFixed(2)}`;
    $('total').textContent = totalText;
    $('mb-total').textContent = totalText;

    if (!est.totalFiles) {
      $('meta').textContent = 'Add photos, documents, or services to calculate your price.';
      $('summary-chips').replaceChildren();
      $('docs-list').replaceChildren();
      $('receipt').hidden = true;
      $('receipt-empty').hidden = false;
      return;
    }

    $('meta').textContent = `${est.totalFiles} item(s) · ${est.totalPrintedSheets} sheet(s) · ${est.bulkApplied ? `-${Math.round(est.discountRate * 100)}% photo bulk disc.` : 'Rounded up to nearest ₱1'}`;

    // Summary Chips
    const chips = [];
    est.tierCounts.forEach((c, i) => {
      if (c > 0) chips.push({ text: `${c} ${TIER_NAMES[i]}`, cls: i === 0 ? '' : i === 1 ? 'blue' : i === 2 ? 'amber' : 'red' });
    });
    if (est.bulkApplied) {
      chips.push({ text: `${est.discountLabel}: -₱${est.discountAmount.toFixed(2)}`, cls: 'green' });
    }
    if (est.bulkQuoteNeeded) {
      chips.push({ text: '100+ doc pgs: request bulk quote', cls: 'amber' });
    }
    $('summary-chips').replaceChildren(
      ...chips.map((ch) => {
        const s = document.createElement('span');
        s.className = `chip ${ch.cls}`.trim();
        s.textContent = ch.text;
        return s;
      })
    );

    // Individual Document Cards
    const docCards = est.items.map((item) => {
      const doc = allDocs.find((d) => d.id === item.id);
      const card = document.createElement('article');
      card.className = 'doc-card';

      // Thumbnail (clickable to open Preview Modal!)
      const thumb = document.createElement('div');
      thumb.className = 'doc-thumb';
      thumb.title = 'Click to preview';
      const img = new Image();
      img.src = doc.pages[0]?.thumbDataUrl || '';
      img.alt = item.name;
      const badge = document.createElement('span');
      badge.className = 'kind-pill';
      badge.textContent = doc.fileType === 'layout' ? 'PHOTO' : doc.fileType.toUpperCase();
      thumb.append(img, badge);
      thumb.onclick = () => openPreview(doc, item, 0);

      // Card Body
      const body = document.createElement('div');
      body.className = 'doc-body';

      const head = document.createElement('div');
      head.className = 'doc-head';
      const title = document.createElement('h4');
      title.className = 'doc-title';
      title.textContent = item.name;
      const priceEl = document.createElement('strong');
      priceEl.className = 'doc-price';
      priceEl.textContent = `₱${item.itemTotal.toFixed(2)}`;
      head.append(title, priceEl);

      const sub = document.createElement('p');
      sub.className = 'doc-sub';
      sub.textContent = item.kind === 'photo' && doc.isLayout
        ? `${item.pageCount} photo sheet${item.pageCount > 1 ? 's' : ''} · ₱${item.perSet.toFixed(2)}/set (all photos on sheet included)`
        : `${item.pageCount} pg${item.pageCount > 1 ? 's' : ''} × ${item.copies} · ₱${item.perSet.toFixed(2)}/set${item.duplex ? ` · 2-sided (${item.physicalSheets} sheets)` : ''}`;

      // Individual Controls (placed outside .doc-body on mobile for full-width non-overflowing grid)
      const controls = document.createElement('div');
      controls.className = 'doc-controls';

      const stepper = document.createElement('div');
      stepper.className = 'stepper';
      const minus = document.createElement('button');
      minus.type = 'button';
      minus.textContent = '−';
      minus.setAttribute('aria-label', 'Decrease copies');
      const cVal = document.createElement('span');
      cVal.textContent = String(item.copies);
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.textContent = '+';
      plus.setAttribute('aria-label', 'Increase copies');
      minus.onclick = () => {
        doc.copies = Math.max(1, (doc.copies || 1) - 1);
        renderPricing();
      };
      plus.onclick = () => {
        doc.copies = Math.min(500, (doc.copies || 1) + 1);
        renderPricing();
      };
      stepper.append(minus, cVal, plus);

      const kindSel = document.createElement('select');
      Object.entries(KIND_LABELS).forEach(([k, lbl]) => kindSel.add(new Option(lbl, k)));
      kindSel.value = doc.kind;
      kindSel.onchange = () => {
        doc.kind = kindSel.value;
        if (doc.isLayout) $('lk').value = kindSel.value;
        renderPricing();
      };

      const modeSel = document.createElement('select');
      [
        ['auto', 'Auto color'],
        ['bw', 'B&W only'],
        ['light', 'Colored text'],
        ['moderate', 'Graphics'],
        ['heavy', 'Full color'],
      ].forEach(([k, lbl]) => modeSel.add(new Option(lbl, k)));
      modeSel.value = doc.colorMode || 'auto';
      modeSel.onchange = () => {
        doc.colorMode = modeSel.value;
        renderPricing();
      };

      controls.append(stepper, kindSel, modeSel);

      if (!doc.isLayout && doc.pages.length > 1 && (doc.kind === 'document' || doc.kind === 'photocopy')) {
        const dupBtn = document.createElement('button');
        dupBtn.type = 'button';
        dupBtn.className = `sm${doc.duplex ? ' blue' : ''}`;
        dupBtn.textContent = doc.duplex ? '2-sided ✓' : '2-sided';
        dupBtn.onclick = () => { doc.duplex = !doc.duplex; renderPricing(); };
        controls.append(dupBtn);
      }

      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'sm';
      prevBtn.textContent = 'Preview';
      prevBtn.onclick = () => openPreview(doc, item, 0);
      controls.append(prevBtn);

      if (!doc.isLayout) {
        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'sm danger';
        rmBtn.textContent = 'Remove';
        rmBtn.onclick = () => {
          docItems = docItems.filter((d) => d.id !== doc.id);
          updateBadges();
          renderPricing();
          toast(`Removed ${doc.name}`);
        };
        controls.append(rmBtn);
      }

      const pgDetails = document.createElement('details');
      pgDetails.className = 'doc-pages-details';
      const pgSum = document.createElement('summary');
      pgSum.textContent = item.pageCount === 1 ? 'See price explanation' : `See all ${item.pageCount} page prices`;
      const pgList = document.createElement('div');
      pgList.className = 'doc-pages-list';
      item.pageResults.forEach((pr, idx) => {
        const chip = document.createElement('div');
        chip.className = 'pg-chip';
        chip.innerHTML = `<div><strong>Page ${pr.pageNumber}</strong><small>${pr.simpleReason}</small></div><strong>₱${pr.unitPrice.toFixed(2)}</strong>`;
        chip.onclick = () => openPreview(doc, item, idx);
        pgList.append(chip);
      });
      pgDetails.append(pgSum, pgList);

      body.append(head, sub, pgDetails);
      card.append(thumb, body, controls);
      return card;
    });

    // Extra Shop Service Cards
    const svcCards = est.serviceResults.map((svc) => {
      const card = document.createElement('article');
      card.className = 'doc-card service-card';
      const head = document.createElement('div');
      head.className = 'doc-head';
      const title = document.createElement('h4');
      title.className = 'doc-title';
      title.textContent = svc.label;
      const priceEl = document.createElement('strong');
      priceEl.className = 'doc-price';
      priceEl.textContent = `₱${svc.itemTotal.toFixed(2)}`;
      head.append(title, priceEl);

      const sub = document.createElement('p');
      sub.className = 'doc-sub';
      sub.textContent = `${svc.qty} ${svc.unit}(s) × ₱${svc.unitPrice.toFixed(2)}${svc.note ? ` · ${svc.note}` : ''}`;

      const controls = document.createElement('div');
      controls.className = 'doc-controls';
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'sm danger';
      rmBtn.textContent = 'Remove';
      rmBtn.onclick = () => {
        extraServices = extraServices.filter((s) => s.id !== svc.id);
        updateBadges();
        renderPricing();
      };
      controls.append(rmBtn);
      card.append(head, sub, controls);
      return card;
    });

    $('docs-list').replaceChildren(...docCards, ...svcCards);

    // Update Simplified Receipt
    const text = formatSimpleReceipt(est, $('shop').value, pricingConfig);
    $('receipt').textContent = text;
    $('receipt').hidden = false;
    $('receipt-empty').hidden = true;
  }

  // Interactive Document Preview Modal
  let pmState = { doc: null, item: null, index: 0 };

  async function renderPreviewPage() {
    const { doc, item, index } = pmState;
    if (!doc || !doc.pages[index]) return;
    const pg = doc.pages[index];
    const pr = item?.pageResults?.[index];
    $('pm-title').textContent = doc.name;
    $('pm-sub').textContent = `${doc.fileType.toUpperCase()} · ${doc.pages.length} page(s) · Item total: ₱${item.itemTotal.toFixed(2)}`;
    $('pm-badge').textContent = `Page ${index + 1} / ${doc.pages.length} · ${(pg.colorPct || 0).toFixed(1)}% color`;
    $('pm-price').textContent = pr ? `₱${pr.unitPrice.toFixed(2)}` : '';
    $('pm-prev').disabled = index === 0;
    $('pm-next').disabled = index >= doc.pages.length - 1;

    const body = $('pm-body');
    body.innerHTML = '';

    if (doc.fileType === 'pdf' && doc.pdfDoc) {
      const loadingEl = document.createElement('p');
      loadingEl.style.color = 'var(--mute)';
      loadingEl.textContent = 'Rendering crisp PDF preview…';
      body.append(loadingEl);
      try {
        const hi = await renderPdfPageHighRes(doc.pdfDoc, pg.pageNumber, 920);
        if (pmState.index !== index || pmState.doc !== doc) return;
        hi.className = 'modal-canvas';
        body.replaceChildren(hi);
      } catch {
        const fallback = new Image();
        fallback.src = pg.thumbDataUrl;
        fallback.className = 'modal-canvas';
        body.replaceChildren(fallback);
      }
    } else if (doc.fileType === 'docx' || doc.fileType === 'text') {
      const sheet = document.createElement('div');
      sheet.className = 'doc-sheet';
      sheet.innerHTML = pg.htmlContent || '<p>(No preview available)</p>';
      body.append(sheet);
    } else if (doc.fileType === 'image' && pg.fullUrl) {
      const im = new Image();
      im.src = pg.fullUrl;
      im.className = 'modal-canvas';
      body.append(im);
    } else {
      const im = new Image();
      im.src = pg.thumbDataUrl;
      im.className = 'modal-canvas';
      body.append(im);
    }

    // Thumbnail strip
    $('pm-thumbs').replaceChildren(
      ...doc.pages.map((p, i) => {
        const t = new Image();
        t.src = p.thumbDataUrl;
        t.alt = `Page ${i + 1}`;
        t.className = i === index ? 'active' : '';
        t.onclick = () => { pmState.index = i; renderPreviewPage(); };
        return t;
      })
    );
  }

  function openPreview(doc, item, index = 0) {
    pmState = { doc, item, index };
    $('preview-modal').hidden = false;
    document.body.style.overflow = 'hidden';
    renderPreviewPage();
  }

  function closePreview() {
    $('preview-modal').hidden = true;
    document.body.style.overflow = '';
  }

  $('pm-close').onclick = closePreview;
  $('preview-modal').onclick = (e) => { if (e.target === $('preview-modal')) closePreview(); };
  $('pm-prev').onclick = () => { if (pmState.index > 0) { pmState.index--; renderPreviewPage(); } };
  $('pm-next').onclick = () => { if (pmState.doc && pmState.index < pmState.doc.pages.length - 1) { pmState.index++; renderPreviewPage(); } };

  // Wire Document Controls
  $('add-doc-btn').onclick = () => $('doc').click();
  $('doc-drop').onclick = () => $('doc').click();
  $('doc-drop').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') $('doc').click(); };
  $('doc').onchange = (e) => { analyzeFiles([...e.target.files]); e.target.value = ''; };

  $('apply-docs').onclick = () => {
    const k = $('dk').value;
    const c = Math.max(1, Math.floor(+$('copies').value) || 1);
    docItems.forEach((d) => { d.kind = k; d.copies = c; });
    renderPricing();
    toast('Applied settings to all documents', 'success');
  };
  $('clearq').onclick = () => { docItems = []; extraServices = []; updateBadges(); renderPricing(); toast('Cleared all items'); };

  ['shop', 'lk'].forEach((id) => {
    if (!$(id)) return;
    $(id).oninput = () => {
      if (id === 'lk' && layoutDocs[0]) layoutDocs[0].kind = $('lk').value;
      renderPricing();
    };
  });

  // Receipt PDF & Copy Text
  $('rpdf').onclick = () => {
    if ($('receipt').hidden) return toast('Add photos or documents first', 'error');
    const lines = $('receipt').textContent.split('\n');
    const h = Math.max(95, lines.length * 4 + 16);
    const d = new jsPDF({ unit: 'mm', format: [80, h] });
    d.setFont('courier');
    d.setFontSize(8.2);
    lines.forEach((s, i) => d.text(s, 6, 9 + i * 4));
    saveBlob(d.output('blob'), 'print-receipt.pdf');
  };

  $('rcopy').onclick = async () => {
    if ($('receipt').hidden) return toast('Nothing to copy yet', 'error');
    try {
      await navigator.clipboard.writeText($('receipt').textContent);
      toast('Receipt copied to clipboard', 'success');
    } catch {
      toast('Could not copy receipt', 'error');
    }
  };

  // Pin summary card (desktop)
  const setPin = (on) => {
    $('card').classList.toggle('pinned', on);
    $('pin').textContent = on ? 'Unpin' : 'Pin';
    $('pin').setAttribute('aria-pressed', on);
    try { localStorage.setItem('pin', on ? '1' : ''); } catch {}
  };
  $('pin').onclick = () => setPin(!$('card').classList.contains('pinned'));
  try { setPin(!!localStorage.getItem('pin')); } catch {}

  // Global drag & drop + paste
  let dragDepth = 0;
  addEventListener('dragenter', (e) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      dragDepth++;
      $('drag-overlay').hidden = false;
    }
  });
  addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) $('drag-overlay').hidden = true;
  });
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    $('drag-overlay').hidden = true;
    const files = [...(e.dataTransfer?.files || [])];
    if (!files.length) return;
    const onDocsTab = !$('panel-docs').hidden;
    const imgs = files.filter((f) => f.type.startsWith('image/'));
    const docs = files.filter((f) => !f.type.startsWith('image/'));
    if (onDocsTab) {
      analyzeFiles(files);
    } else {
      if (imgs.length) loadPhotos(imgs);
      if (docs.length) analyzeFiles(docs);
    }
  });
  addEventListener('paste', (e) => {
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) loadPhotos(files);
  });

  // Keyboard shortcuts
  addEventListener('keydown', (e) => {
    if (!$('preview-modal').hidden) {
      if (e.key === 'Escape') closePreview();
      if (e.key === 'ArrowLeft' && pmState.index > 0) { pmState.index--; renderPreviewPage(); }
      if (e.key === 'ArrowRight' && pmState.doc && pmState.index < pmState.doc.pages.length - 1) { pmState.index++; renderPreviewPage(); }
      return;
    }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      if (at > 0) restore(JSON.parse(hist[--at]));
    } else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
      e.preventDefault();
      if (at < hist.length - 1) restore(JSON.parse(hist[++at]));
    }
  });

  // Initial render
  clearTimeout(busyTimer);
  updateBadges();
  renderPricing();
  draw();
}
