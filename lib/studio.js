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
  priceIdPhotoQty,
  priceMixedSizeIdSheets,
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
    'Wallet 2.5×3.5': [[2.5, 3.5]],
    '4x6 cm': [[1.575, 2.362]],
    'Package: 4× 2x2 + 4× 1x1': [[2, 2, 4], [1, 1, 4]],
    'Package: 4× 2x2 + 8× 1x1': [[2, 2, 4], [1, 1, 8]],
    'Package: 2× Passport + 4× 1x1': [[1.378, 1.772, 2], [1, 1, 4]],
    'Package: 4× Passport + 4× 1x1': [[1.378, 1.772, 4], [1, 1, 4]],
    'Package: 6× 2x2': [[2, 2, 6]],
    'Package: 8× 1x1': [[1, 1, 8]],
    'Package: 6× Passport': [[1.378, 1.772, 6]],
    'Full page photo': '1',
    'Collage 2 photos': '2',
    'Collage 4 photos': '4',
    'My mix (choose quantities)': 'x',
    'Custom size': 'c',
  };

  // Single-size templates selectable per individual photo
  const PHOTO_TPLS = [
    ['', 'Same as layout'],
    ['2x2 ID', '2x2 ID'],
    ['1x1 ID', '1x1 ID'],
    ['Passport 35×45 mm', 'Passport (35×45 mm)'],
    ['1.5x1.5', '1.5×1.5 in'],
    ['3x3', '3×3 in'],
    ['Wallet 2.5×3.5', 'Wallet (2.5×3.5 in)'],
    ['4x6 cm', '4×6 cm'],
  ];

  const P = {
    'A4': [8.27, 11.69],
    'Letter (Short)': [8.5, 11],
    'Long (8.5×13 in)': [8.5, 13],
    '4R (4×6 in)': [4, 6],
    '3R (3.5×5 in)': [3.5, 5],
    '5R (5×7 in)': [5, 7],
    '8R (8×10 in)': [8, 10],
    'A5': [5.83, 8.27],
  };

  $('tpl').replaceChildren(...Object.keys(T).map((k) => new Option(k, k)));
  $('ptpl').replaceChildren(...PHOTO_TPLS.map(([v, l]) => new Option(l, v)));
  $('paper').replaceChildren(...Object.keys(P).map((k) => new Option(k, k)));
  $('paper').value = 'A4';

  // State
  let photos = [];
  let sel = null;
  let pages = [];
  let docItems = [];
  let layoutDocs = [];
  let extraServices = [];
  let pricingConfig = loadPricingConfig();
  let uid = 0;
  let docUid = 0;
  let svcUid = 0;
  let printTimer = null;
  let sliderRaf = 0;
  let unit = 'in';

  // Toast Notification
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

  // Dynamic unit labels inside Width / Height / Margin inputs
  function updateUnitLabels(u) {
    document.querySelectorAll('[data-unit-label]').forEach((el) => {
      el.textContent = u;
    });
  }

  // Tab switching with smooth sliding Liquid Glass pill indicator
  const tabBtns = [...document.querySelectorAll('.tab-btn')];
  const tabsBar = document.querySelector('.tabs');
  let tabSlider = tabsBar?.querySelector('.tab-slider');
  if (tabsBar && !tabSlider) {
    tabSlider = document.createElement('span');
    tabSlider.className = 'tab-slider';
    tabSlider.setAttribute('aria-hidden', 'true');
    tabsBar.prepend(tabSlider);
  }
  function positionTabSlider() {
    if (!tabsBar || !tabSlider) return;
    const activeBtn = tabBtns.find((b) => b.classList.contains('active'));
    if (!activeBtn) return;
    const x = activeBtn.offsetLeft - 4;
    tabSlider.style.width = `${activeBtn.offsetWidth}px`;
    tabSlider.style.transform = `translate3d(${x}px, 0, 0)`;
  }
  function switchTab(name) {
    tabBtns.forEach((b) => {
      const active = b.dataset.tab === name;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active);
    });
    ['photos', 'docs', 'rates'].forEach((t) => {
      $('panel-' + t).hidden = t !== name;
    });
    positionTabSlider();
  }
  tabBtns.forEach((b) => { b.onclick = () => switchTab(b.dataset.tab); });
  addEventListener('resize', positionTabSlider);
  requestAnimationFrame(positionTabSlider);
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
    requestAnimationFrame(positionTabSlider);
  }

  // Theme toggle with crisp Sun / Moon SVG icons
  const SUN_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  const MOON_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

  const isDark = () =>
    (document.documentElement.dataset.theme ||
      (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const applyTheme = (t) => {
    if (t) document.documentElement.dataset.theme = t;
    $('theme').innerHTML = isDark() ? SUN_SVG : MOON_SVG;
    $('theme').setAttribute('aria-label', `Switch to ${isDark() ? 'light' : 'dark'} theme`);
    $('theme').setAttribute('title', `Switch to ${isDark() ? 'light' : 'dark'} theme`);
  };
  $('theme').onclick = () => {
    const t = isDark() ? 'light' : 'dark';
    applyTheme(t);
    try { localStorage.setItem('theme', t); } catch {}
  };
  try { applyTheme(localStorage.getItem('theme')); } catch { applyTheme(); }

  // Helper: get [w, h] in inches for a single template name
  function getTemplateDim(name) {
    const t = T[name];
    if (Array.isArray(t) && t.length === 1) return [t[0][0], t[0][1]];
    if (name === 'Custom size') {
      return [+$('cw').value * PER[$('unit').value] || 1.5, +$('ch').value * PER[$('unit').value] || 1.5];
    }
    return [2, 2];
  }

  // Smart bin-packer that preserves optional assigned photo reference per slot
  function pack(W, H, list, gap, m) {
    const out = [[]];
    let x = m, y = m, row = 0;
    for (const item of list) {
      const w = item.w;
      const h = item.h;
      if (w > W - 2 * m + 0.001 || h > H - 2 * m + 0.001) continue;
      if (x + w > W - m + 0.001) { x = m; y += row + gap; row = 0; }
      if (y + h > H - m + 0.001) { out.push([]); x = m; y = m; row = 0; }
      out[out.length - 1].push({ x, y, w, h, p: item.p || null });
      x += w + gap;
      row = Math.max(row, h);
    }
    for (const pg of out) {
      if (!pg.length || $('pos').value === 't') continue;
      const dx = (W - Math.max(...pg.map((s) => s.x + s.w)) - m) / 2;
      const dy = (H - Math.max(...pg.map((s) => s.y + s.h)) - m) / 2;
      pg.forEach((s) => { s.x += dx; s.y += dy; });
    }
    return out;
  }

  function layout() {
    const globalTplName = $('tpl').value;
    let t = T[globalTplName];
    const base = P[$('paper').value];
    const gap = +$('gap').value;
    const o = $('orient').value;
    const globalQty = Math.max(0, Math.floor(+$('tqty').value) || 0);

    $('custom').hidden = t !== 'c';
    $('mix').hidden = t !== 'x';

    const sizes = o === 'p' ? [base] : o === 'l' ? [[base[1], base[0]]] : [base, [base[1], base[0]]];
    const um = $('mar').value === '' ? null : Math.min(1.5, Math.max(0, +$('mar').value * PER[$('unit').value]));

    // Check if any photo uses per-photo custom template or quantity (multi-person mode!)
    const hasPerPhotoOverride = photos.some((p) => p.ptpl || (p.pqty && p.pqty > 0));

    let best;
    for (const [W, H] of sizes) {
      // Multi-person / per-photo template & quantity packing
      if (hasPerPhotoOverride && photos.length) {
        const items = [];
        for (const p of photos) {
          const tplName = p.ptpl || (typeof t === 'string' ? '2x2 ID' : globalTplName);
          const qty = p.pqty && p.pqty > 0 ? p.pqty : (globalQty > 0 ? globalQty : 1);
          const def = T[tplName];
          if (Array.isArray(def) && def[0][2]) {
            def.forEach(([w, h, c]) => {
              for (let k = 0; k < c; k++) items.push({ w, h, p });
            });
          } else {
            const [w, h] = getTemplateDim(tplName);
            for (let k = 0; k < qty; k++) items.push({ w, h, p });
          }
        }
        const m = um ?? M;
        const pg = pack(W, H, items, gap, m);
        const n = pg[0].length - pg.length * 0.001;
        if (!best || n > best.n) best = { W, H, pg, n, customAssigned: true };
        continue;
      }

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
            w, h, p: null,
          }))
        );
        best = { W, H, pg, n };
        break;
      }

      for (const [g, m] of um === null ? [[gap, M], [gap, 0], [0, 0]] : [[gap, um], [0, um]]) {
        let pg, n;
        if (t[0][2]) {
          // Package with fixed quantities
          const list = t.flatMap(([w, h, c]) => Array.from({ length: c }, () => ({ w, h })));
          pg = pack(W, H, list, g, m);
          n = pg[0].length - pg.length * 0.001;
        } else if (globalQty > 0) {
          // User requested exact quantity without filling the entire page!
          const list = Array.from({ length: globalQty }, () => ({ w: t[0][0], h: t[0][1] }));
          pg = pack(W, H, list, g, m);
          n = pg[0].length - pg.length * 0.001;
        } else {
          // Auto fill one page
          const list = Array.from({ length: 400 }, () => ({ w: t[0][0], h: t[0][1] }));
          pg = [pack(W, H, list, g, m)[0]];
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
    label: '', ptpl: '', pqty: 0,
  });

  // Process a single photo (cached AI mask + feather/choke/defringe + custom BG image)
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
      if (bgc && bgc !== 'none' && bgc.startsWith('#')) $('bgcustom').value = bgc;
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

  // Render layout pages (click selects photo; NO canvas drag so phones scroll safely!)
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
    L.pg.forEach((slots) => {
      const c = document.createElement('canvas');
      c.width = Math.round(L.W * DPI);
      c.height = Math.round(L.H * DPI);
      const x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c.width, c.height);

      slots.forEach((s, si) => {
        const [X, Y, W, H] = [s.x, s.y, s.w, s.h].map((v) => v * DPI);
        let p = s.p;
        if (!p && photos.length) {
          const t = T[$('tpl').value];
          p = typeof t === 'string' && t !== 'c' ? photos[i % photos.length] : photos[Math.floor((si * photos.length) / slots.length)];
        }
        i++;
        s.p = p;
        if (p && p.out) {
          const o = p.out;
          const k = Math.max(W / o.width, H / o.height) * p.zoom;
          const w = o.width * k;
          const h = o.height * k;
          const ox = (W - w) * p.px;
          const oy = (H - h) * p.py;
          x.save();
          x.beginPath();
          x.rect(X, Y, W, H);
          x.clip();
          x.drawImage(o, X + ox, Y + oy, w, h);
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

      // Tap/click simply selects the photo — use Arrow Pad in sidebar to adjust position!
      c.onclick = (e) => {
        const r = c.getBoundingClientRect();
        const cx = ((e.clientX - r.left) * c.width) / r.width / DPI;
        const cy = ((e.clientY - r.top) * c.height) / r.height / DPI;
        const hit = slots.find((s) => cx >= s.x && cx <= s.x + s.w && cy >= s.y && cy <= s.y + s.h);
        if (hit?.p) select(hit.p);
      };

      box.append(c);
      pages.push(c);
    });

    const totalSlots = L.pg.reduce((a, p) => a + p.length, 0);
    say(
      totalSlots
        ? `${totalSlots} photo slot(s) on ${pages.length} page(s). Tap a photo, then use the arrow pad to adjust position.`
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
    updateUnitLabels(unit);
    const s = L.pg[0]?.[0] || { w: 2, h: 2 };
    const f = (v) => +(v / PER[unit]).toFixed(unit === 'mm' ? 1 : 2);
    $('dims').textContent = `Paper ${f(L.W)} × ${f(L.H)} ${unit} · Slot ${f(s.w)} × ${f(s.h)} ${unit}`;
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

  // Undo / Redo History
  const CT = ['unit', 'tpl', 'tqty', 'paper', 'orient', 'gap', 'mar', 'pos', 'cut', 'name', 'cw', 'ch', 'm2', 'm1', 'mp'];
  const KEYS = Object.keys(fresh());
  const val = (i) => (i === 'cut' ? $(i).checked : $(i).value);
  const state = () => ({ ui: CT.map(val), list: photos.map((p) => [p.id, KEYS.map((k) => p[k])]) });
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
      if (!$(i) || s.ui[n] === undefined) return;
      if (i === 'cut') $(i).checked = s.ui[n];
      else $(i).value = s.ui[n];
    });
    photos = s.list
      .filter(([id]) => bank[id])
      .map(([id, v]) => {
        const p = bank[id];
        KEYS.forEach((k, n) => { if (v[n] !== undefined) p[k] = v[n]; });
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

  const slotSize = () => {
    if (sel && sel.ptpl) {
      const [w, h] = getTemplateDim(sel.ptpl);
      return { w, h };
    }
    return layout().pg[0]?.[0] || { w: 2, h: 2 };
  };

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
      ['zoom', 'bri', 'con', 'bgmode', 'tol', 'feather', 'choke', 'ang', 'warm', 'sharp', 'label', 'ptpl', 'pqty'].forEach((k) => {
        if ($(k)) $(k).value = p[k] ?? (k === 'pqty' ? 0 : '');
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

  // Live helper to compute a photo's exact ID tier / full-sheet price
  function getPhotoIdPrice(p, sheets = 1) {
    const tplName = p?.ptpl || $('tpl').value;
    const qty = p?.pqty > 0 ? p.pqty : Math.max(0, Math.floor(+$('tqty').value) || 0);
    return priceIdPhotoQty(tplName, qty, sheets, pricingConfig);
  }

  function rebuildSeparatePeoplePrices() {
    if (!separatePeople) return;
    extraServices = extraServices.filter((s) => !s.autoPerson && !s.replacesLayout);
    const seenSrc = [];
    const peoplePhotos = photos.filter((p) => {
      if (seenSrc.includes(p.img.src)) return false;
      seenSrc.push(p.img.src);
      return true;
    });
    if (peoplePhotos.length < 2) {
      separatePeople = false;
      return;
    }
    peoplePhotos.forEach((p, idx) => {
      const info = getPhotoIdPrice(p, 1);
      extraServices.push({
        id: `svc-${++svcUid}`,
        label: `Person ${idx + 1} — ${info.label}`,
        unit: 'set',
        unitPrice: info.price,
        qty: 1,
        autoPerson: true,
        note: 'Separated payment',
      });
    });
  }
  function renderTray() {
    $('tray').replaceChildren(
      ...photos.map((p) => {
        const wrap = document.createElement('div');
        wrap.className = `tray-item${p === sel ? ' on' : ''}`;
        wrap.tabIndex = 0;
        wrap.title = `${p.file}${p.ptpl ? ` (${p.ptpl})` : ''}`;
        const m = new Image();
        m.src = p.img.src;
        m.alt = p.file;
        wrap.append(m);
        if (p.pqty > 0 || p.ptpl) {
          const badge = document.createElement('span');
          badge.className = 'tray-qty';
          const shortTpl = p.ptpl ? p.ptpl.split(' ')[0] : '';
          badge.textContent = p.pqty > 0 && shortTpl
            ? `${shortTpl} ×${p.pqty}`
            : p.pqty > 0
              ? `×${p.pqty}`
              : shortTpl;
          wrap.append(badge);
        }
        wrap.onclick = () => select(p);
        wrap.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') select(p); };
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
      runSmartSuggestions();
      toast(`Added ${added.length} photo${added.length > 1 ? 's' : ''}`, 'success');
    }
    return added;
  }

  // Wire Arrow Position Pad (↑ ↓ ← → and center)
  const movePhoto = (dx, dy) => {
    if (!sel || !sel.out) return;
    const s = slotSize();
    const W = Math.round(s.w * 240);
    const H = Math.round(s.h * 240);
    const k = Math.max(W / sel.out.width, H / sel.out.height) * sel.zoom;
    const canX = Math.abs(W - sel.out.width * k) >= 2;
    const canY = Math.abs(H - sel.out.height * k) >= 2;
    if ((dx !== 0 && !canX) || (dy !== 0 && !canY)) {
      toast('Zoom in slightly to shift the photo');
      return;
    }
    const step = +$('mv-step').value || 0.06;
    sel.px = Math.min(1, Math.max(0, +(sel.px + dx * step).toFixed(3)));
    sel.py = Math.min(1, Math.max(0, +(sel.py + dy * step).toFixed(3)));
    draw();
  };
  $('mv-up').onclick = () => movePhoto(0, 1);
  $('mv-down').onclick = () => movePhoto(0, -1);
  $('mv-left').onclick = () => movePhoto(1, 0);
  $('mv-right').onclick = () => movePhoto(-1, 0);
  $('mv-center').onclick = () => {
    if (!sel) return;
    sel.px = 0.5;
    sel.py = 0.25;
    draw();
    toast('Photo centered');
  };

  // Detect whether current layout combines multiple photo sizes on the same A4 sheet
  function isMixedSizeLayout() {
    const tpl = $('tpl').value;
    if (tpl === 'My mix (choose quantities)') {
      const counts = [+$('m2').value || 0, +$('m1').value || 0, +$('mp').value || 0].filter((n) => n > 0);
      return counts.length >= 2;
    }
    if (tpl.startsWith('Package:') && tpl.includes('+')) return true;
    const distinctTpls = new Set(photos.map((p) => p.ptpl || tpl));
    return distinctTpls.size >= 2;
  }

  // Keep quantities synchronized across Layout (#tqty), Selected Photo (#pqty), and My mix (#m2/#m1/#mp)
  function syncQuantitiesFromMix() {
    const total = (+$('m2').value || 0) + (+$('m1').value || 0) + (+$('mp').value || 0);
    if ($('tqty')) $('tqty').value = String(total);
    if (sel) {
      const tpl = sel.ptpl || '';
      const q = tpl.includes('2x2') ? (+$('m2').value || 0)
        : tpl.includes('1x1') ? (+$('m1').value || 0)
        : tpl.includes('Passport') ? (+$('mp').value || 0)
        : total;
      sel.pqty = q;
      if ($('pqty')) $('pqty').value = String(q);
    }
  }

  function syncQuantitiesFromPhoto(qty) {
    if (photos.length <= 1) {
      if ($('tqty')) $('tqty').value = String(qty);
    }
    if ($('tpl').value === 'My mix (choose quantities)' && sel) {
      const t = sel.ptpl || '';
      if (t.includes('2x2')) $('m2').value = String(qty);
      else if (t.includes('1x1')) $('m1').value = String(qty);
      else if (t.includes('Passport')) $('mp').value = String(qty);
    }
  }

  // Per-photo template & quantity controls
  $('ptpl').onchange = (e) => {
    if (!sel) return;
    sel.ptpl = e.target.value;
    rebuildSeparatePeoplePrices();
    draw();
    renderTray();
    runSmartSuggestions();
  };
  $('pqty').oninput = (e) => {
    if (!sel) return;
    const q = Math.max(0, Math.floor(+e.target.value) || 0);
    sel.pqty = q;
    syncQuantitiesFromPhoto(q);
    rebuildSeparatePeoplePrices();
    drawBase();
    renderTray();
    runSmartSuggestions();
  };
  $('pqty').onchange = () => { if (sel) record(); };

  // Wire photo upload controls
  $('add').onclick = () => $('file').click();
  $('photo-drop').onclick = () => $('file').click();
  $('photo-drop').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') $('file').click(); };
  $('file').onchange = (e) => { loadPhotos([...e.target.files]); e.target.value = ''; };
  $('cam').onclick = () => $('camf').click();
  $('camf').onchange = (e) => { loadPhotos([...e.target.files]); e.target.value = ''; };

  // Wire layout controls (keep tqty, pqty, and My mix counts in sync!)
  ['m2', 'm1', 'mp'].forEach((id) => {
    if ($(id)) {
      $(id).oninput = () => {
        syncQuantitiesFromMix();
        rebuildSeparatePeoplePrices();
        drawBase();
        renderTray();
        runSmartSuggestions();
      };
      $(id).onchange = () => record();
    }
  });
  $('tqty').oninput = (e) => {
    const q = Math.max(0, Math.floor(+e.target.value) || 0);
    if (sel && !sel.ptpl) {
      sel.pqty = q;
      if ($('pqty')) $('pqty').value = String(q);
    }
    rebuildSeparatePeoplePrices();
    drawBase();
    renderTray();
    runSmartSuggestions();
  };
  ['tpl', 'tqty', 'paper', 'orient', 'gap', 'mar', 'pos', 'cut', 'name', 'cw', 'ch'].forEach((id) => {
    if ($(id)) $(id).onchange = () => {
      if (id === 'tpl' && $('tpl').value === 'My mix (choose quantities)') {
        syncQuantitiesFromMix();
      }
      rebuildSeparatePeoplePrices();
      draw();
      runSmartSuggestions();
    };
  });

  $('unit').onchange = () => {
    const to = $('unit').value;
    ['cw', 'ch', 'mar'].forEach((i) => {
      if ($(i).value !== '') $(i).value = (+$(i).value * PER[unit] / PER[to]).toFixed(3);
    });
    unit = to;
    updateUnitLabels(unit);
    draw();
  };

  // Debounced sliders using rAF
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
    sel.bgc = '';
    $('bgimg-clear').hidden = true;
    syncSwatches('');
    process(sel);
    draw();
    toast('Background image cleared');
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
    // Re-sync separated-person billing so removed people are never still charged
    if (separatePeople) {
      rebuildSeparatePeoplePrices();
      if (!separatePeople) extraServices = extraServices.filter((x) => !x.autoPerson);
    }
    if (photos.length < 2) {
      [...dismissedSuggestions].forEach((k) => { if (k.startsWith('people-')) dismissedSuggestions.delete(k); });
    }
    draw();
    select(photos[0] || null);
    runSmartSuggestions();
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

  $('undo').onclick = () => { if (at > 0) restore(JSON.parse(hist[--at])); };
  $('redo').onclick = () => { if (at < hist.length - 1) restore(JSON.parse(hist[++at])); };

  // Quick Direct Print Dropzone (print without saving!)
  async function quickPrintFile(file) {
    if (!file) return;
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      const url = URL.createObjectURL(file);
      const frame = $('quickPrintFrame');
      frame.src = url;
      frame.onload = () => {
        try {
          frame.contentWindow.focus();
          frame.contentWindow.print();
          toast(`Printing ${file.name}…`, 'success');
        } catch {
          window.open(url, '_blank');
          toast('Opened PDF in new tab to print');
        }
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      };
    } else if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.src = url;
      im.onload = () => {
        $('printArea').replaceChildren(im);
        setTimeout(() => {
          window.print();
          URL.revokeObjectURL(url);
        }, 150);
      };
      toast(`Sending ${file.name} to printer…`, 'success');
    } else {
      toast('Quick Print supports PDF and image files', 'error');
    }
  }

  const qpDrop = $('quick-print-drop');
  qpDrop.onclick = () => $('quick-print-file').click();
  qpDrop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') $('quick-print-file').click(); };
  $('quick-print-file').onchange = (e) => {
    quickPrintFile(e.target.files[0]);
    e.target.value = '';
  };
  qpDrop.ondragover = (e) => { e.preventDefault(); e.stopPropagation(); qpDrop.classList.add('drag-over'); };
  qpDrop.ondragleave = () => qpDrop.classList.remove('drag-over');
  qpDrop.ondrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    qpDrop.classList.remove('drag-over');
    $('drag-overlay').hidden = true;
    const f = e.dataTransfer?.files?.[0];
    if (f) quickPrintFile(f);
  };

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
    try { drawBase(); await fn(); } catch { toast('Export failed. Try 300 DPI.', 'error'); }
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
  // VISUAL PRICE EDITOR, CUSTOM PACKAGES & PRICE LIST
  // ========================
  const getByPath = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
  const setByPath = (obj, path, value) => {
    const keys = path.split('.');
    const last = keys.pop();
    const target = keys.reduce((o, k) => (o[k] ||= {}), obj);
    target[last] = value;
  };

  const VISUAL_GROUPS = [
    {
      title: 'Document Print (Bond paper, per side)',
      fields: [
        ['B&W Short', 'document_printing.black_and_white.short'],
        ['B&W A4', 'document_printing.black_and_white.a4'],
        ['B&W Long', 'document_printing.black_and_white.long'],
        ['B&W A3', 'document_printing.black_and_white.a3'],
        ['Color Text Short', 'document_printing.colored_text.short'],
        ['Color Text A4', 'document_printing.colored_text.a4'],
        ['Color Text Long', 'document_printing.colored_text.long'],
        ['Color Text A3', 'document_printing.colored_text.a3'],
        ['Graphics Short', 'document_printing.colored_graphics.short'],
        ['Graphics A4', 'document_printing.colored_graphics.a4'],
        ['Graphics Long', 'document_printing.colored_graphics.long'],
        ['Graphics A3', 'document_printing.colored_graphics.a3'],
        ['Full Color Short', 'document_printing.full_color_high_coverage.short'],
        ['Full Color A4', 'document_printing.full_color_high_coverage.a4'],
        ['Full Color Long', 'document_printing.full_color_high_coverage.long'],
        ['Full Color A3', 'document_printing.full_color_high_coverage.a3'],
      ],
    },
    {
      title: 'Photocopy (per side)',
      fields: [
        ['B&W Short', 'photocopying.black_and_white.short'],
        ['B&W A4', 'photocopying.black_and_white.a4'],
        ['B&W Long', 'photocopying.black_and_white.long'],
        ['B&W A3', 'photocopying.black_and_white.a3'],
        ['Color Short', 'photocopying.colored.short'],
        ['Color A4', 'photocopying.colored.a4'],
        ['Color Long', 'photocopying.colored.long'],
        ['Color A3', 'photocopying.colored.a3'],
      ],
    },
    {
      title: 'Scan (per page)',
      fields: [
        ['Short', 'scanning.short'],
        ['A4', 'scanning.a4'],
        ['Long', 'scanning.long'],
        ['A3', 'scanning.a3'],
      ],
    },
    {
      title: 'Photo Paper (glossy / matte)',
      fields: [
        ['Wallet (2×3)', 'photo_printing.prices.wallet_2x3'],
        ['3R (3.5×5)', 'photo_printing.prices.3r_3.5x5'],
        ['4R (4×6)', 'photo_printing.prices.4r_4x6'],
        ['5R (5×7)', 'photo_printing.prices.5r_5x7'],
        ['6R (6×8)', 'photo_printing.prices.6r_6x8'],
        ['A4 Sheet', 'photo_printing.prices.a4'],
        ['A5', 'photo_printing.prices.a5'],
        ['A3', 'photo_printing.prices.a3'],
      ],
    },
    {
      title: 'ID Picture Packages',
      fields: [
        ['1x1 (8 pcs)', 'photo_id_printing.packages.1x1_8.price'],
        ['2x2 (6 pcs)', 'photo_id_printing.packages.2x2_6.price'],
        ['Passport (6 pcs)', 'photo_id_printing.packages.passport_6.price'],
        ['4× 2x2 + 4× 1x1', 'photo_id_printing.packages.combo_4x2_4x1.price'],
        ['4× 2x2 + 8× 1x1', 'photo_id_printing.packages.combo_4x2_8x1.price'],
        ['2× Pass + 4× 1x1', 'photo_id_printing.packages.combo_2xp_4x1.price'],
        ['4× Pass + 4× 1x1', 'photo_id_printing.packages.combo_4xp_4x1.price'],
      ],
    },
    {
      title: 'Stickers (A4 sheet) & Lamination',
      fields: [
        ['Sticker Regular', 'sticker_printing.regular_non_waterproof'],
        ['Sticker Waterproof', 'sticker_printing.regular_waterproof'],
        ['Vinyl Matte', 'sticker_printing.vinyl_white_matte'],
        ['Vinyl Clear', 'sticker_printing.vinyl_transparent'],
        ['Laminate Short', 'lamination.short'],
        ['Laminate A4', 'lamination.a4'],
        ['Laminate Long', 'lamination.long'],
      ],
    },
  ];

  function renderVisualRates() {
    const pc = pricingConfig.pricing_config;
    const container = $('visual-rates');
    container.textContent = '';
    VISUAL_GROUPS.forEach((grp) => {
      const div = document.createElement('div');
      div.className = 'rate-group';
      const h = document.createElement('h4');
      h.textContent = grp.title;
      const grid = document.createElement('div');
      grid.className = 'rate-grid';
      grp.fields.forEach(([label, path]) => {
        const lbl = document.createElement('label');
        lbl.textContent = `${label} (₱)`;
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.min = '0';
        inp.step = '0.5';
        inp.dataset.ratePath = path;
        inp.value = String(getByPath(pc, path) ?? 0);
        lbl.append(inp);
        grid.append(lbl);
      });
      div.append(h, grid);
      container.append(div);
    });
    enhanceNumberInputs(container);
  }

  function syncConfigTextarea() {
    const ta = $('cfg-json');
    if (ta) ta.value = JSON.stringify(pricingConfig, null, 2);
  }

  function renderServiceDropdown() {
    const pc = pricingConfig.pricing_config;
    const opts = [];
    // ID Picture packages
    Object.entries(pc.photo_id_printing.packages).forEach(([k, pkg]) => {
      opts.push([`id:${k}`, `ID: ${pkg.label || k} — ₱${pkg.price}`]);
    });
    // Scan
    opts.push(['scan:short', `Scan: Short — ₱${pc.scanning.short}/pg`]);
    opts.push(['scan:a4', `Scan: A4 — ₱${pc.scanning.a4}/pg`]);
    opts.push(['scan:long', `Scan: Long — ₱${pc.scanning.long}/pg`]);
    opts.push(['scan:a3', `Scan: A3 — ₱${pc.scanning.a3}/pg`]);
    // Lamination
    opts.push(['lam:short', `Lamination: Short — ₱${pc.lamination.short}/sheet`]);
    opts.push(['lam:a4', `Lamination: A4 — ₱${pc.lamination.a4}/sheet`]);
    opts.push(['lam:long', `Lamination: Long — ₱${pc.lamination.long}/sheet`]);
    // Custom Packages
    (pc.custom_packages || []).forEach((cp, idx) => {
      opts.push([`cp:${idx}`, `Custom: ${cp.name} — ₱${cp.price}/${cp.unit || 'set'}`]);
    });
    $('svc-type').replaceChildren(...opts.map(([v, l]) => new Option(l, v)));
  }

  function renderCustomPackagesList() {
    const list = pricingConfig.pricing_config.custom_packages || [];
    const el = $('cp-list');
    el.textContent = '';
    if (!list.length) {
      el.innerHTML = '<small style="color:var(--mute);">No custom packages yet.</small>';
      return;
    }
    list.forEach((cp, idx) => {
      const row = document.createElement('div');
      row.className = 'pkg-item';
      const info = document.createElement('div');
      const nameEl = document.createElement('strong');
      nameEl.textContent = cp.name;
      const meta = document.createElement('small');
      meta.textContent = `₱${Number(cp.price).toFixed(2)} / ${cp.unit || 'package'}`;
      info.append(nameEl, meta);
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'sm danger';
      rm.textContent = 'Delete';
      rm.onclick = () => {
        pricingConfig.pricing_config.custom_packages.splice(idx, 1);
        savePricingConfig(pricingConfig);
        renderCustomPackagesList();
        renderPriceEntriesList();
        renderServiceDropdown();
        syncConfigTextarea();
        toast('Custom package deleted');
      };
      row.append(info, rm);
      el.append(row);
    });
  }

  $('cp-add').onclick = () => {
    const name = $('cp-name').value.trim();
    const price = Math.max(0, Number($('cp-price').value) || 0);
    const unitName = $('cp-unit').value.trim() || 'package';
    if (!name) return toast('Enter a package name', 'error');
    pricingConfig.pricing_config.custom_packages ||= [];
    pricingConfig.pricing_config.custom_packages.push({ name, price, unit: unitName });
    savePricingConfig(pricingConfig);
    $('cp-name').value = '';
    renderCustomPackagesList();
    renderPriceEntriesList();
    renderServiceDropdown();
    syncConfigTextarea();
    toast(`Saved "${name}" (₱${price})`, 'success');
  };

  $('rates-save').onclick = () => {
    const pc = pricingConfig.pricing_config;
    document.querySelectorAll('#visual-rates input[data-rate-path]').forEach((inp) => {
      const v = Math.max(0, Number(inp.value) || 0);
      setByPath(pc, inp.dataset.ratePath, v);
    });
    pc.receipt_footer = $('shop-footer').value.trim() || 'Thank you for printing with us!';
    savePricingConfig(pricingConfig);
    renderServiceDropdown();
    syncConfigTextarea();
    renderPricing();
    toast('Prices saved & updated', 'success');
  };

  $('cfg-apply').onclick = () => {
    try {
      const parsed = JSON.parse($('cfg-json').value);
      if (!parsed || !parsed.pricing_config) throw new Error('Missing pricing_config object');
      pricingConfig = parsed;
      savePricingConfig(pricingConfig);
      renderVisualRates();
      renderPriceEntriesList();
      renderCustomPackagesList();
      renderServiceDropdown();
      renderPricing();
      toast('Pricing config updated', 'success');
    } catch (err) {
      toast(`Invalid JSON: ${err.message}`, 'error');
    }
  };

  $('cfg-reset').onclick = () => {
    pricingConfig = resetPricingConfig();
    renderVisualRates();
    renderPriceEntriesList();
    renderCustomPackagesList();
    renderServiceDropdown();
    syncConfigTextarea();
    renderPricing();
    toast('Reset to default 2026 PH rates', 'success');
  };

  // Clean Customer-Ready Price List Modal (fixed non-clipping 2-column grid with staggered spring animation)
  function openPriceList() {
    const pc = pricingConfig.pricing_config;
    let cardIdx = 0;
    const makeTable = (title, tag, rows) => {
      const card = document.createElement('div');
      card.className = 'price-card';
      card.style.animationDelay = `${Math.min(cardIdx++ * 45, 280)}ms`;
      const h = document.createElement('div');
      h.className = 'price-card-head';
      const titleSpan = document.createElement('span');
      titleSpan.textContent = title;
      h.append(titleSpan);
      if (tag) {
        const badge = document.createElement('small');
        badge.textContent = tag;
        h.append(badge);
      }
      const tbl = document.createElement('table');
      tbl.className = 'price-table';
      tbl.innerHTML = '<thead><tr><th>Service</th><th>Price</th></tr></thead>';
      const tb = document.createElement('tbody');
      rows.forEach(([svc, price]) => {
        const tr = document.createElement('tr');
        const tdName = document.createElement('td');
        tdName.textContent = svc;
        const tdPrice = document.createElement('td');
        tdPrice.textContent = `₱${Number(price).toFixed(2)}`;
        tr.append(tdName, tdPrice);
        tb.append(tr);
      });
      tbl.append(tb);
      card.append(h, tbl);
      return card;
    };

    const grid = document.createElement('div');
    grid.className = 'price-grid';
    grid.append(
      makeTable('Document Print', 'Per side', [
        ['B&W — Short', pc.document_printing.black_and_white.short],
        ['B&W — A4', pc.document_printing.black_and_white.a4],
        ['B&W — Long', pc.document_printing.black_and_white.long],
        ['B&W — A3', pc.document_printing.black_and_white.a3],
        ['Colored Text — Short', pc.document_printing.colored_text.short],
        ['Colored Text — A4', pc.document_printing.colored_text.a4],
        ['Colored Text — Long', pc.document_printing.colored_text.long],
        ['Colored Text — A3', pc.document_printing.colored_text.a3],
        ['Colored Graphics — Short', pc.document_printing.colored_graphics.short],
        ['Colored Graphics — A4', pc.document_printing.colored_graphics.a4],
        ['Colored Graphics — Long', pc.document_printing.colored_graphics.long],
        ['Colored Graphics — A3', pc.document_printing.colored_graphics.a3],
        ['Full Color — Short', pc.document_printing.full_color_high_coverage.short],
        ['Full Color — A4', pc.document_printing.full_color_high_coverage.a4],
        ['Full Color — Long', pc.document_printing.full_color_high_coverage.long],
        ['Full Color — A3', pc.document_printing.full_color_high_coverage.a3],
      ]),
      makeTable('Photocopy (Xerox)', 'Per side', [
        ['B&W — Short', pc.photocopying.black_and_white.short],
        ['B&W — A4', pc.photocopying.black_and_white.a4],
        ['B&W — Long', pc.photocopying.black_and_white.long],
        ['B&W — A3', pc.photocopying.black_and_white.a3],
        ['Colored — Short', pc.photocopying.colored.short],
        ['Colored — A4', pc.photocopying.colored.a4],
        ['Colored — Long', pc.photocopying.colored.long],
        ['Colored — A3', pc.photocopying.colored.a3],
      ]),
      makeTable('Scan', 'Per page', [
        ['Bond paper Short', pc.scanning.short],
        ['Bond paper A4', pc.scanning.a4],
        ['Bond paper Long', pc.scanning.long],
        ['A3', pc.scanning.a3],
      ]),
      makeTable('Photo Paper', 'Glossy / Matte', [
        ['Wallet (2×3")', pc.photo_printing.prices.wallet_2x3],
        ['3R (3.5×5")', pc.photo_printing.prices['3r_3.5x5']],
        ['4R (4×6")', pc.photo_printing.prices['4r_4x6']],
        ['5R (5×7")', pc.photo_printing.prices['5r_5x7']],
        ['6R (6×8")', pc.photo_printing.prices['6r_6x8']],
        ['A4 Photo Sheet', pc.photo_printing.prices.a4],
        ['A5 Photo Sheet', pc.photo_printing.prices.a5],
        ['A3 Photo Sheet', pc.photo_printing.prices.a3],
      ]),
      makeTable('Mixed-Size ID Printing', 'Physical A4 sheet', [
        ['1 A4 Sheet (any mix that fits)', pc.mixed_size_id_printing?.custom_sheet_pricing?.price_per_sheet ?? 50],
        ['Additional A4 Sheet (each)', pc.mixed_size_id_printing?.custom_sheet_pricing?.additional_sheet_price ?? 50],
      ]),
      makeTable('ID Photo Pricing (Quantity & Sheet)', 'Updated', [
        ...(pc.id_photo_pricing?.packages?.['1x1'] || []).map((t) => [`1x1 ID — ${t.quantity} pcs`, t.price]),
        ...(pc.id_photo_pricing?.packages?.['2x2'] || []).map((t) => [`2x2 ID — ${t.quantity} pcs`, t.price]),
        ['Passport ID — 6 pcs', pc.photo_id_printing.packages.passport_6?.price ?? 30],
        ['Full A4 ID Sheet (each)', pc.id_photo_pricing?.full_sheet_pricing?.base_price ?? 50],
      ]),
      makeTable('Stickers & Lamination', 'Per sheet', [
        ['Sticker Regular (A4)', pc.sticker_printing.regular_non_waterproof],
        ['Sticker Waterproof (A4)', pc.sticker_printing.regular_waterproof],
        ['Vinyl Matte (A4)', pc.sticker_printing.vinyl_white_matte],
        ['Vinyl Transparent (A4)', pc.sticker_printing.vinyl_transparent],
        ['Lamination Short', pc.lamination.short],
        ['Lamination A4', pc.lamination.a4],
        ['Lamination Long', pc.lamination.long],
      ])
    );

    if ((pc.custom_packages || []).length) {
      grid.append(
        makeTable('Custom Packages', 'Shop custom', pc.custom_packages.map((c) => [`${c.name} (/${c.unit || 'set'})`, c.price]))
      );
    }

    $('pl-body').replaceChildren(grid);
    $('pl-title').textContent = `${$('shop').value || 'Print Shop'} — Price List`;
    $('pricelist-modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  const closePriceList = () => {
    $('pricelist-modal').hidden = true;
    document.body.style.overflow = '';
  };
  $('open-pricelist').onclick = openPriceList;
  $('stage-pricelist').onclick = openPriceList;
  $('pl-close').onclick = closePriceList;
  $('pricelist-modal').onclick = (e) => { if (e.target === $('pricelist-modal')) closePriceList(); };

  // Quick Add Service button
  function serviceDef(raw) {
    const [type, key] = raw.split(':');
    const pc = pricingConfig.pricing_config;
    let def;
    if (type === 'id') {
      const p = pc.photo_id_printing.packages[key];
      if (p) def = { label: `ID: ${p.label || key}`, unit: 'package', unitPrice: p.price };
    } else if (type === 'scan') {
      def = { label: `Scan (${key.toUpperCase()})`, unit: 'page', unitPrice: pc.scanning[key] };
    } else if (type === 'lam') {
      def = { label: `Lamination (${key.toUpperCase()})`, unit: 'sheet', unitPrice: pc.lamination[key] };
    } else if (type === 'cp') {
      const cp = pc.custom_packages?.[+key];
      if (cp) def = { label: cp.name, unit: cp.unit || 'package', unitPrice: cp.price };
    }
    return def && { ...def, src: raw };
  }
  $('svc-add').onclick = () => {
    const raw = $('svc-type').value;
    if (!raw) return;
    const def = serviceDef(raw);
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
          file: f,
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

  function syncPackagePrice() {
    const entry = extraServices.find((x) => x.replacesLayout && x.photoId != null);
    if (!entry) return;
    const p = photos.find((q) => q.id === entry.photoId);
    if (!p) {
      extraServices = extraServices.filter((x) => x !== entry);
      return;
    }
    const tpl = p.ptpl || $('tpl').value;
    const qty = p.pqty > 0 ? p.pqty : Math.max(0, Math.floor(+$('tqty').value) || 0);
    const sheets = Math.max(1, pages.length || 1);
    if (isMixedSizeLayout()) {
      const mix = priceMixedSizeIdSheets(sheets, 0, pricingConfig);
      Object.assign(entry, { label: `Package: ${mix.label}`, unit: 'sheet', unitPrice: mix.total });
    } else if (['1x1 ID', '2x2 ID', 'Passport 35×45 mm'].includes(tpl) && qty > 0) {
      const info = priceIdPhotoQty(tpl, qty, sheets, pricingConfig);
      Object.assign(entry, { label: `Package: ${info.label}`, unit: info.isFullSheet ? 'sheet' : 'package', unitPrice: info.price });
    }
  }

  function renderPricing() {
    syncPackagePrice();
    // When separate-person billing or an ID package replaces the photo layout sheet,
    // do NOT double-charge the A4 photo paper sheet on top of the package/person rates!
    const layoutReplaced = extraServices.some((s) => s.autoPerson || s.replacesLayout);
    const activeLayoutDocs = layoutReplaced ? [] : layoutDocs;
    const allDocs = [...activeLayoutDocs, ...docItems];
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

    const metaNote = layoutReplaced
      ? 'Package / per-person rate applied (sheet charge excluded)'
      : est.bulkApplied
        ? `-${Math.round(est.discountRate * 100)}% photo bulk disc.`
        : 'Rounded up to nearest ₱1';
    $('meta').textContent = `${est.totalFiles} item(s) · ${est.totalPrintedSheets} sheet(s) · ${metaNote}`;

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

    const docCards = est.items.map((item) => {
      const doc = allDocs.find((d) => d.id === item.id);
      const card = document.createElement('article');
      card.className = 'doc-card';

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

      const controls = document.createElement('div');
      controls.className = 'doc-controls';

      const stepper = document.createElement('div');
      stepper.className = 'stepper';
      const minus = document.createElement('button');
      minus.type = 'button';
      minus.textContent = '−';
      const cVal = document.createElement('span');
      cVal.textContent = String(item.copies);
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.textContent = '+';
      minus.onclick = () => { doc.copies = Math.max(1, (doc.copies || 1) - 1); renderPricing(); };
      plus.onclick = () => { doc.copies = Math.min(500, (doc.copies || 1) + 1); renderPricing(); };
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
      [['auto', 'Auto color'], ['bw', 'B&W only'], ['light', 'Colored text'], ['moderate', 'Graphics'], ['heavy', 'Full color']].forEach(([k, lbl]) => modeSel.add(new Option(lbl, k)));
      modeSel.value = doc.colorMode || 'auto';
      modeSel.onchange = () => { doc.colorMode = modeSel.value; renderPricing(); };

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
  $('clearq').onclick = () => {
    docItems = [];
    extraServices = [];
    separatePeople = false;
    dismissedSuggestions.clear();
    updateBadges();
    renderPricing();
    runSmartSuggestions();
    toast('Cleared all items');
  };

  ['shop', 'lk'].forEach((id) => {
    if (!$(id)) return;
    $(id).oninput = () => {
      if (id === 'lk' && layoutDocs[0]) layoutDocs[0].kind = $('lk').value;
      renderPricing();
    };
  });
  $('shop-footer').oninput = () => {
    pricingConfig.pricing_config.receipt_footer = $('shop-footer').value;
    savePricingConfig(pricingConfig);
    renderPricing();
  };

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
      toast('Receipt copied', 'success');
    } catch { toast('Could not copy receipt', 'error'); }
  };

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
    if (onDocsTab) analyzeFiles(files);
    else {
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
    if (!$('pricelist-modal').hidden && e.key === 'Escape') {
      closePriceList();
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

  // Automatically enhance all native number inputs with custom themed − / + stepper buttons
  // Places any sibling .unit-tag INSIDE the flex row before + so it NEVER overlaps!
  function enhanceNumberInputs(root = document) {
    root.querySelectorAll('input[type="number"]').forEach((inp) => {
      if (inp.dataset.enhanced) return;
      inp.dataset.enhanced = '1';
      const unitWrap = inp.closest('.unit-input');
      const unitTag = unitWrap ? unitWrap.querySelector('.unit-tag') : null;
      const wrap = document.createElement('div');
      wrap.className = `num-stepper${unitWrap ? ' in-unit' : ''}`;

      const dec = document.createElement('button');
      dec.type = 'button';
      dec.className = 'ns-btn';
      dec.textContent = '−';
      dec.tabIndex = -1;
      dec.setAttribute('aria-label', 'Decrease');

      const inc = document.createElement('button');
      inc.type = 'button';
      inc.className = 'ns-btn';
      inc.textContent = '+';
      inc.tabIndex = -1;
      inc.setAttribute('aria-label', 'Increase');

      const nudge = (dir) => {
        const rawStep = inp.step === 'any' || !inp.step ? 1 : Number(inp.step);
        const cur = inp.value === '' ? (Number(inp.min) || 0) : Number(inp.value);
        let next = cur + dir * rawStep;
        if (inp.min !== '') next = Math.max(Number(inp.min), next);
        if (inp.max !== '') next = Math.min(Number(inp.max), next);
        const decPlaces = (String(rawStep).split('.')[1] || '').length;
        inp.value = String(decPlaces ? +next.toFixed(decPlaces) : next);
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      };

      dec.onclick = () => nudge(-1);
      inc.onclick = () => nudge(1);

      inp.parentNode.insertBefore(wrap, inp);
      wrap.append(dec, inp);
      if (unitTag) wrap.append(unitTag);
      wrap.append(inc);
    });
  }

  // Add / delete custom price entries (synced with custom packages, Price List, and Quick Add)
  function renderPriceEntriesList() {
    const el = $('pr-list');
    if (!el) return;
    const list = pricingConfig.pricing_config.custom_packages || [];
    el.textContent = '';
    if (!list.length) {
      el.innerHTML = '<small style="color:var(--mute);">No custom price items added yet.</small>';
      return;
    }
    list.forEach((cp, idx) => {
      const row = document.createElement('div');
      row.className = 'custom-rate-row';
      const info = document.createElement('div');
      const nameEl = document.createElement('strong');
      nameEl.textContent = cp.name;
      const meta = document.createElement('small');
      meta.textContent = `${cp.category || 'Custom'} · ₱${Number(cp.price).toFixed(2)} / ${cp.unit || 'item'}`;
      info.append(nameEl, meta);
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'sm danger icon-only';
      rm.title = 'Delete price item';
      rm.textContent = '×';
      rm.onclick = () => {
        pricingConfig.pricing_config.custom_packages.splice(idx, 1);
        savePricingConfig(pricingConfig);
        renderPriceEntriesList();
        renderCustomPackagesList();
        renderServiceDropdown();
        syncConfigTextarea();
        toast('Deleted price item');
      };
      row.append(info, rm);
      el.append(row);
    });
  }

  $('pr-add').onclick = () => {
    const name = $('pr-name').value.trim();
    const price = Math.max(0, Number($('pr-price').value) || 0);
    const category = $('pr-cat').value || 'Custom';
    const unitName = $('pr-unit').value.trim() || 'piece';
    if (!name) return toast('Enter an item name', 'error');
    pricingConfig.pricing_config.custom_packages ||= [];
    pricingConfig.pricing_config.custom_packages.push({ name, price, unit: unitName, category });
    savePricingConfig(pricingConfig);
    $('pr-name').value = '';
    renderPriceEntriesList();
    renderCustomPackagesList();
    renderServiceDropdown();
    syncConfigTextarea();
    toast(`Added "${name}" (₱${price})`, 'success');
  };

  // ========================
  // SMART SUGGESTIONS PANEL (Right side)
  // ========================
  const dismissedSuggestions = new Set();
  let separatePeople = false;

  function detectPackageMatch() {
    const pc = pricingConfig.pricing_config;
    const pkgs = pc.photo_id_printing?.packages || {};
    const tpl = $('tpl').value;
    const tqty = Math.max(0, Math.floor(+$('tqty').value) || 0);
    const selQty = sel?.pqty || tqty;
    const selTpl = sel?.ptpl || tpl;

    // 0. Mixed-size ID printing on same A4 sheet -> ALWAYS price by physical sheets (₱50/sheet)
    if (isMixedSizeLayout()) {
      const sheetCount = Math.max(1, pages.length || 1);
      const mix = priceMixedSizeIdSheets(sheetCount, 0, pricingConfig);
      return {
        id: `pkg-mixed-s${sheetCount}`,
        label: mix.label,
        price: mix.total,
        unit: 'sheet',
        reason: `Multiple photo sizes on ${sheetCount} A4 sheet${sheetCount > 1 ? 's' : ''} use`,
      };
    }

    // 1. Dynamic quantity & sheet-based ID photo pricing match (1x1 & 2x2 tiers!)
    if ((selTpl === '1x1 ID' || selTpl === '2x2 ID' || selTpl === 'Passport 35×45 mm') && selQty > 0) {
      const sheetCount = Math.max(1, pages.length || 1);
      const info = priceIdPhotoQty(selTpl, selQty, sheetCount, pricingConfig);
      return {
        id: `pkg-${selTpl}-${selQty}-s${sheetCount}`,
        label: info.label,
        price: info.price,
        unit: info.isFullSheet ? 'sheet' : 'package',
        reason: `${selTpl} × ${selQty} prices as`,
      };
    }
    // 2. Combo mix template matches combo ID package
    if (tpl === 'My mix (choose quantities)') {
      const m2 = +$('m2').value || 0;
      const m1 = +$('m1').value || 0;
      const mp = +$('mp').value || 0;
      if (m2 === 4 && m1 === 4 && mp === 0 && pkgs['combo_4x2_4x1']) {
        return { id: 'pkg-c1', label: pkgs['combo_4x2_4x1'].label, price: pkgs['combo_4x2_4x1'].price, unit: 'package', reason: '4× 2x2 + 4× 1x1 matches your' };
      }
      if (m2 === 4 && m1 === 8 && mp === 0 && pkgs['combo_4x2_8x1']) {
        return { id: 'pkg-c2', label: pkgs['combo_4x2_8x1'].label, price: pkgs['combo_4x2_8x1'].price, unit: 'package', reason: '4× 2x2 + 8× 1x1 matches your' };
      }
      if (mp === 2 && m1 === 4 && m2 === 0 && pkgs['combo_2xp_4x1']) {
        return { id: 'pkg-c3', label: pkgs['combo_2xp_4x1'].label, price: pkgs['combo_2xp_4x1'].price, unit: 'package', reason: '2× Passport + 4× 1x1 matches your' };
      }
      if (mp === 4 && m1 === 4 && m2 === 0 && pkgs['combo_4xp_4x1']) {
        return { id: 'pkg-c4', label: pkgs['combo_4xp_4x1'].label, price: pkgs['combo_4xp_4x1'].price, unit: 'package', reason: '4× Passport + 4× 1x1 matches your' };
      }
    }

    // 3. Detect custom packages by matching size/qty keyword inside custom package name
    for (const cp of pc.custom_packages || []) {
      const nm = String(cp.name || '').toLowerCase();
      const shortTpl = selTpl.split(' ')[0].toLowerCase();
      if (selQty > 0 && nm.includes(shortTpl) && nm.includes(String(selQty))) {
        return { id: `pkg-cp-${cp.name}`, label: cp.name, price: cp.price, unit: cp.unit || 'package', reason: `${selTpl} × ${selQty} matches custom package` };
      }
    }
    return null;
  }

  function runSmartSuggestions() {
    const panel = $('suggest-panel');
    if (!panel) return;
    const suggestions = [];

    // Suggestion 1: Multiple different images -> ask if different people (separate payment?)
    const uniqueFiles = new Set(photos.map((p) => p.img.src));
    if (uniqueFiles.size >= 2 && !dismissedSuggestions.has(`people-${uniqueFiles.size}`)) {
      suggestions.push({
        id: `people-${uniqueFiles.size}`,
        badge: 'Smart Detect',
        text: `There are ${uniqueFiles.size} different images. May I know if these are for different people so I will know if I should separate their payment?`,
        primaryLabel: 'Yes, separate payment',
        secondaryLabel: 'No, same payment',
        onPrimary: () => {
          separatePeople = true;
          dismissedSuggestions.add(`people-${uniqueFiles.size}`);
          rebuildSeparatePeoplePrices();
          updateBadges();
          renderPricing();
          runSmartSuggestions();
          toast(`Separated payment for ${uniqueFiles.size} people`, 'success');
        },
        onSecondary: () => {
          separatePeople = false;
          dismissedSuggestions.add(`people-${uniqueFiles.size}`);
          extraServices = extraServices.filter((s) => !s.autoPerson);
          updateBadges();
          renderPricing();
          runSmartSuggestions();
          toast('Combined as one payment');
        },
      });
    }

    // Suggestion 2: Auto-detect matching standard or custom ID package
    // Skip when separate-person billing is already active so we never double-charge!
    const pkgMatch = !separatePeople ? detectPackageMatch() : null;
    const applied = pkgMatch && extraServices.some((x) => x.replacesLayout && x.label === `Package: ${pkgMatch.label}`);
    if (pkgMatch && !applied && !dismissedSuggestions.has(pkgMatch.id)) {
      suggestions.push({
        id: pkgMatch.id,
        badge: 'Package Detected',
        text: `This ${pkgMatch.reason} "${pkgMatch.label}" package (₱${Number(pkgMatch.price).toFixed(2)}). Apply this package price?`,
        primaryLabel: `Use ₱${Number(pkgMatch.price).toFixed(2)} package`,
        secondaryLabel: 'Ignore',
        onPrimary: () => {
          dismissedSuggestions.add(pkgMatch.id);
          // Replace any previous auto-added package / auto-person entry to prevent duplicates
          extraServices = extraServices.filter((s) => !s.replacesLayout && !s.autoPerson);
          extraServices.push({
            id: `svc-${++svcUid}`,
            label: `Package: ${pkgMatch.label}`,
            unit: pkgMatch.unit,
            unitPrice: Number(pkgMatch.price),
            qty: 1,
            replacesLayout: true,
            photoId: sel?.id,
            note: 'Package rate (replaces sheet charge)',
          });
          updateBadges();
          renderPricing();
          runSmartSuggestions();
          toast(`Added ${pkgMatch.label} package`, 'success');
        },
        onSecondary: () => {
          dismissedSuggestions.add(pkgMatch.id);
          runSmartSuggestions();
        },
      });
    }

    panel.replaceChildren(
      ...suggestions.map((sg) => {
        const card = document.createElement('div');
        card.className = 'suggest-card';
        const head = document.createElement('div');
        head.className = 'suggest-head';
        const badge = document.createElement('span');
        badge.className = 'suggest-badge';
        badge.textContent = sg.badge;
        const xBtn = document.createElement('button');
        xBtn.type = 'button';
        xBtn.className = 'sm icon-only';
        xBtn.style.cssText = 'width:26px;height:26px;min-height:26px;';
        xBtn.textContent = '×';
        xBtn.onclick = sg.onSecondary;
        head.append(badge, xBtn);

        const p = document.createElement('p');
        p.textContent = sg.text;

        const actions = document.createElement('div');
        actions.className = 'suggest-actions';
        const yes = document.createElement('button');
        yes.type = 'button';
        yes.className = 'blue sm';
        yes.textContent = sg.primaryLabel;
        yes.onclick = sg.onPrimary;
        const no = document.createElement('button');
        no.type = 'button';
        no.className = 'sm';
        no.textContent = sg.secondaryLabel;
        no.onclick = sg.onSecondary;
        actions.append(yes, no);

        card.append(head, p, actions);
        return card;
      })
    );
  }

  // Initial render
  $('shop-footer').value = pricingConfig.pricing_config.receipt_footer || 'Thank you for printing with us!';
  renderVisualRates();
  renderPriceEntriesList();
  renderCustomPackagesList();
  renderServiceDropdown();
  syncConfigTextarea();
  enhanceNumberInputs(document);
  updateUnitLabels(unit);
  updateBadges();
  renderPricing();
  draw();
  runSmartSuggestions();
  autosave();

  // ========================
  // AUTO-SAVE: keep the current work across reloads
  // ========================
  async function autosave() {
    const store = await new Promise((res) => {
      try {
        const req = indexedDB.open('photo-layout-studio', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('work');
        req.onsuccess = () => res(req.result);
        req.onerror = () => res(null);
      } catch { res(null); }
    });
    if (!store) return;
    const run = (mode, fn) => new Promise((res, rej) => {
      const tx = store.transaction('work', mode);
      const r = fn(tx.objectStore('work'));
      tx.oncomplete = () => res(r.result);
      tx.onerror = tx.onabort = () => rej(tx.error);
    });
    const urls = new WeakMap();
    const toURL = (x) => {
      if (!x) return null;
      if (!x.toDataURL) return x.src || null;
      if (!urls.has(x)) urls.set(x, x.toDataURL('image/png'));
      return urls.get(x);
    };
    const loadImg = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
    const toCanvas = async (src) => {
      const i = await loadImg(src);
      const c = blankCanvas(i.naturalWidth, i.naturalHeight);
      c.getContext('2d').drawImage(i, 0, 0);
      return c;
    };

    const snapshot = () => ({
      ...state(),
      media: photos.map((p) => ({ id: p.id, src: p.img.src, file: p.file, mask: toURL(p.mask), bg: toURL(p.bgImg) })),
      docs: docItems.filter((d) => d.file).map(({ file, name, kind, copies, colorMode, duplex }) => ({ file, name, kind, copies, colorMode, duplex })),
      services: extraServices,
      separatePeople,
      dismissed: [...dismissedSuggestions],
      tab: document.querySelector('.tab-btn.active')?.dataset.tab,
    });

    try {
      const s = await run('readonly', (o) => o.get('last'));
      if (s && !photos.length && !docItems.length) {
        for (let n = 0; n < s.media.length; n++) {
          const m = s.media[n];
          bank[m.id] = {
            ...fresh(), id: m.id, file: m.file, img: await loadImg(m.src),
            // mask and background image are not undo-history fields, so set them here
            mask: m.mask ? await toCanvas(m.mask) : null,
            bgImg: m.bg ? await loadImg(m.bg) : null,
          };
          uid = Math.max(uid, m.id);
        }
        sel = null;
        restore(s);
        record();

        for (const d of s.docs) {
          try {
            const parsed = await parseDocumentFile(d.file);
            docItems.push({ ...d, id: `doc-${++docUid}`, fileType: parsed.kind, pdfDoc: parsed.pdfDoc || null, pages: parsed.pages, isLayout: false });
          } catch { toast(`Could not restore ${d.name}`, 'error'); }
        }

        // Prices are recalculated with the current rules, not copied from the saved ones
        extraServices = s.services
          .filter((x) => !x.autoPerson && !x.replacesLayout)
          .map((x) => ({ ...x, ...(x.src ? serviceDef(x.src) : null), id: `svc-${++svcUid}` }));
        s.dismissed.forEach((d) => dismissedSuggestions.add(d));
        separatePeople = s.separatePeople;
        rebuildSeparatePeoplePrices();
        const pkg = s.services.some((x) => x.replacesLayout) && detectPackageMatch();
        if (pkg) extraServices.push({ id: `svc-${++svcUid}`, label: `Package: ${pkg.label}`, unit: pkg.unit, unitPrice: Number(pkg.price), qty: 1, replacesLayout: true, photoId: s.services.find((x) => x.replacesLayout).photoId, note: 'Package rate (replaces sheet charge)' });

        if (s.tab) switchTab(s.tab);
        updateBadges();
        renderPricing();
        runSmartSuggestions();
        if (s.media.length || s.docs.length) toast('Restored your last work', 'success');
      }
    } catch (err) {
      histBusy = false;
      console.error(err);
      toast('Could not restore your last work', 'error');
      return; // keep the saved copy instead of overwriting it
    }

    let last = '';
    const save = () => {
      try {
        const snap = snapshot();
        const sig = JSON.stringify({ ...snap, media: snap.media.map((m) => [m.id, m.mask?.length, m.bg?.length]), docs: snap.docs.map((d) => ({ ...d, file: d.file.name + d.file.size })) });
        if (sig === last) return;
        run('readwrite', (o) => o.put(snap, 'last')).then(() => { last = sig; }).catch(() => {});
      } catch {}
    };
    setInterval(save, 1500);
    addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
    addEventListener('beforeunload', (e) => {
      save();
      if (photos.length || docItems.length) { e.preventDefault(); e.returnValue = ''; }
    });
  }
}
