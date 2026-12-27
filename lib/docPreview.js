// Multi-file document parser, preview renderer (PDF, DOCX, Image, TXT/CSV), and ink coverage analyzer.
import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist/build/pdf';
import 'pdfjs-dist/build/pdf.worker.entry';

export function blankCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

// Accurate, fast color & ink coverage analysis.
// Ignores near-white paper pixels and separates neutral gray/black ink from chromatic color ink.
export function analyzeColorCoverage(canvas) {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d');
  const data = ctx.getImageData(0, 0, W, H).data;
  const totalPixels = W * H;
  const stride = totalPixels > 250000 ? 4 : 1; // fast sampling for large canvases

  let sampled = 0;
  let colorPixels = 0;
  let inkPixels = 0;

  for (let i = 0; i < totalPixels; i += stride) {
    const n = i * 4;
    const r = data[n], g = data[n + 1], b = data[n + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const chroma = max - min;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const sat = max === 0 ? 0 : chroma / max;

    sampled++;
    // Non-white ink pixel
    if (lum < 238 || chroma > 20) inkPixels++;
    // True chromatic color pixel (ignores gray/black anti-aliasing)
    if (chroma > 28 && sat > 0.14 && lum > 15) {
      colorPixels++;
    }
  }

  const colorPct = sampled ? (100 * colorPixels) / sampled : 0;
  const inkPct = sampled ? (100 * inkPixels) / sampled : 0;
  const tier = colorPct < 0.25 ? 0 : colorPct <= 10 ? 1 : colorPct <= 45 ? 2 : 3;
  return { colorPct, inkPct, tier };
}

// Escapes HTML text safely.
function escHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function xmlGet(el, localName) {
  if (!el) return null;
  for (const child of el.childNodes) {
    if (child.nodeType === 1 && child.localName === localName) return child;
  }
  return null;
}

function xmlGetAll(el, localName) {
  const out = [];
  if (!el) return out;
  for (const child of el.childNodes) {
    if (child.nodeType === 1 && child.localName === localName) out.push(child);
  }
  return out;
}

function attrVal(el, localName) {
  if (!el || !el.attributes) return null;
  for (const a of el.attributes) {
    if (a.localName === localName) return a.value;
  }
  return null;
}

// Resolves Word highlight names to CSS colors.
const HIGHLIGHT_MAP = {
  yellow: '#fef08a', green: '#bbf7d0', cyan: '#a5f3fc', magenta: '#f5d0fe',
  blue: '#bfdbfe', red: '#fecaca', darkBlue: '#93c5fd', darkCyan: '#67e8f9',
  darkGreen: '#86efac', darkMagenta: '#e879f9', darkRed: '#fca5a5',
  darkYellow: '#fde047', darkGray: '#d1d5db', lightGray: '#e5e7eb',
};

// Lightweight, zero-dependency DOCX parser using JSZip + DOMParser.
// Produces realistic HTML preview pages AND approximate canvas renders for ink coverage pricing.
async function parseDocx(file) {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const docFile = zip.file('word/document.xml');
  if (!docFile) throw new Error('Invalid DOCX structure');

  const xmlText = await docFile.async('string');
  const parser = new DOMParser();
  const xml = parser.parseFromString(xmlText, 'application/xml');
  const body = xml.getElementsByTagNameNS('*', 'body')[0] || xml.documentElement;

  // Map image relationship IDs to data URLs
  const mediaMap = {};
  const relsFile = zip.file('word/_rels/document.xml.rels');
  if (relsFile) {
    const relsXml = parser.parseFromString(await relsFile.async('string'), 'application/xml');
    const rels = relsXml.getElementsByTagName('Relationship');
    for (const rel of rels) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target') || '';
      const type = rel.getAttribute('Type') || '';
      if (type.includes('/image') && target) {
        const path = target.startsWith('/') ? target.slice(1) : `word/${target.replace(/^\/?word\//, '')}`;
        const mediaEntry = zip.file(path);
        if (mediaEntry) {
          const ext = path.split('.').pop().toLowerCase();
          const mime = ext === 'png' ? 'image/png' : ext === 'gif' ? 'image/gif' : ext === 'webp' ? 'image/webp' : ext === 'svg' ? 'image/svg+xml' : 'image/jpeg';
          const b64 = await mediaEntry.async('base64');
          mediaMap[id] = `data:${mime};base64,${b64}`;
        }
      }
    }
  }

  // Extract page dimensions from sectPr if available (twips -> inches)
  let pageW = 8.5, pageH = 11;
  const sectPr = xmlGet(body, 'sectPr');
  if (sectPr) {
    const pgSz = xmlGet(sectPr, 'pgSz');
    const w = +(attrVal(pgSz, 'w') || 0);
    const h = +(attrVal(pgSz, 'h') || 0);
    if (w > 1000 && h > 1000) {
      pageW = +(w / 1440).toFixed(2);
      pageH = +(h / 1440).toFixed(2);
    }
  }

  // Collect blocks grouped by explicit page breaks or estimated page height
  const pages = [{ html: [], lines: [], hasColor: false, images: [] }];
  let cur = pages[0];
  let estHeight = 0;
  const maxPageHeight = pageH * 72 - 110; // approximate body pt height

  const newPage = () => {
    cur = { html: [], lines: [], hasColor: false, images: [] };
    pages.push(cur);
    estHeight = 0;
  };

  const renderRun = (r) => {
    const rPr = xmlGet(r, 'rPr');
    let style = '';
    let bold = false, italic = false, under = false, strike = false, color = null, bg = null, sizePt = 11;
    if (rPr) {
      if (xmlGet(rPr, 'b')) bold = true;
      if (xmlGet(rPr, 'i')) italic = true;
      if (xmlGet(rPr, 'u')) under = true;
      if (xmlGet(rPr, 'strike')) strike = true;
      const col = attrVal(xmlGet(rPr, 'color'), 'val');
      if (col && col !== 'auto' && /^[0-9a-fA-F]{6}$/.test(col)) {
        color = `#${col}`;
        const cr = parseInt(col.slice(0, 2), 16), cg = parseInt(col.slice(2, 4), 16), cb = parseInt(col.slice(4, 6), 16);
        if (Math.max(cr, cg, cb) - Math.min(cr, cg, cb) > 25) cur.hasColor = true;
      }
      const hi = attrVal(xmlGet(rPr, 'highlight'), 'val');
      if (hi && HIGHLIGHT_MAP[hi]) {
        bg = HIGHLIGHT_MAP[hi];
        cur.hasColor = true;
      }
      const shd = attrVal(xmlGet(rPr, 'shd'), 'fill');
      if (shd && shd !== 'auto' && /^[0-9a-fA-F]{6}$/.test(shd)) {
        bg = `#${shd}`;
      }
      const sz = +(attrVal(xmlGet(rPr, 'sz'), 'val') || 0);
      if (sz > 0) sizePt = sz / 2;
    }

    if (bold) style += 'font-weight:700;';
    if (italic) style += 'font-style:italic;';
    if (under && strike) style += 'text-decoration:underline line-through;';
    else if (under) style += 'text-decoration:underline;';
    else if (strike) style += 'text-decoration:line-through;';
    if (color) style += `color:${color};`;
    if (bg) style += `background:${bg};padding:0 2px;border-radius:2px;`;
    if (Math.abs(sizePt - 11) > 0.5) style += `font-size:${Math.min(34, Math.max(8, sizePt))}px;`;

    let html = '';
    let plain = '';
    for (const ch of r.childNodes) {
      if (ch.nodeType !== 1) continue;
      if (ch.localName === 't') {
        html += escHtml(ch.textContent);
        plain += ch.textContent;
      } else if (ch.localName === 'tab') {
        html += '&emsp;';
        plain += '    ';
      } else if (ch.localName === 'br') {
        if (attrVal(ch, 'type') === 'page') return { html, plain, pageBreak: true, sizePt, bold, color, bg };
        html += '<br/>';
        plain += '\n';
      } else if (ch.localName === 'drawing' || ch.localName === 'pict') {
        const blips = ch.getElementsByTagNameNS('*', 'blip');
        for (const blip of blips) {
          const rid = blip.getAttribute('r:embed') || blip.getAttribute('r:link') || attrVal(blip, 'embed');
          if (rid && mediaMap[rid]) {
            html += `<img src="${mediaMap[rid]}" alt="Document image" style="max-width:100%;height:auto;border-radius:4px;margin:6px 0;display:block;"/>`;
            cur.images.push(mediaMap[rid]);
            estHeight += 150;
          }
        }
      }
    }
    return {
      html: html ? (style ? `<span style="${style}">${html}</span>` : html) : '',
      plain,
      pageBreak: false,
      sizePt,
      bold,
      color,
      bg,
    };
  };

  for (const node of body.childNodes) {
    if (node.nodeType !== 1) continue;

    if (node.localName === 'p') {
      const pPr = xmlGet(node, 'pPr');
      const pStyle = (attrVal(xmlGet(pPr, 'pStyle'), 'val') || '').toLowerCase();
      const jc = attrVal(xmlGet(pPr, 'jc'), 'val') || 'left';
      const isList = !!xmlGet(pPr, 'numPr');
      const align = jc === 'center' ? 'center' : jc === 'right' ? 'right' : jc === 'both' ? 'justify' : 'left';

      let inner = '';
      let plainLine = '';
      let maxPt = 11;
      let lineColor = null;
      let lineBg = null;
      let hasExplicitBreak = false;

      for (const ch of node.childNodes) {
        if (ch.nodeType !== 1) continue;
        if (ch.localName === 'r') {
          const r = renderRun(ch);
          inner += r.html;
          plainLine += r.plain;
          if (r.sizePt > maxPt) maxPt = r.sizePt;
          if (r.color && !lineColor) lineColor = r.color;
          if (r.bg && !lineBg) lineBg = r.bg;
          if (r.pageBreak) hasExplicitBreak = true;
        } else if (ch.localName === 'hyperlink') {
          for (const hr of xmlGetAll(ch, 'r')) {
            const r = renderRun(hr);
            inner += `<span style="color:#1d4ed8;text-decoration:underline;">${r.html}</span>`;
            plainLine += r.plain;
            cur.hasColor = true;
          }
        }
      }

      if (hasExplicitBreak && cur.html.length) {
        newPage();
      }

      const isHeading = pStyle.includes('heading') || pStyle.includes('title');
      const tag = pStyle.includes('title') ? 'h1' : pStyle.includes('heading1') ? 'h1' : pStyle.includes('heading2') ? 'h2' : pStyle.includes('heading3') ? 'h3' : 'p';
      const pMargin = isHeading ? 'margin:10px 0 4px;line-height:1.25;' : 'margin:3px 0;line-height:1.45;';
      const bullet = isList ? '<span style="margin-right:8px;">•</span>' : '';

      if (inner) {
        cur.html.push(`<${tag} style="text-align:${align};${pMargin}">${bullet}${inner}</${tag}>`);
        cur.lines.push({ text: (isList ? '• ' : '') + plainLine, pt: isHeading ? Math.max(maxPt, 14) : maxPt, color: lineColor, bg: lineBg, align });
        estHeight += Math.max(15, maxPt * 1.45) * Math.max(1, Math.ceil(plainLine.length / 82));
      } else {
        cur.html.push('<div style="height:8px"></div>');
        estHeight += 8;
      }

      if (estHeight > maxPageHeight) newPage();
    } else if (node.localName === 'tbl') {
      const rows = xmlGetAll(node, 'tr');
      let tblHtml = '<table style="width:100%;border-collapse:collapse;margin:8px 0;font-size:11px;">';
      for (const tr of rows) {
        tblHtml += '<tr>';
        const cells = xmlGetAll(tr, 'tc');
        let rowPlain = [];
        for (const tc of cells) {
          const tcPr = xmlGet(tc, 'tcPr');
          const fill = attrVal(xmlGet(tcPr, 'shd'), 'fill');
          const bgStyle = fill && fill !== 'auto' && /^[0-9a-fA-F]{6}$/.test(fill) ? `background:#${fill};` : '';
          let cellInner = '';
          let cellPlain = '';
          for (const cp of xmlGetAll(tc, 'p')) {
            for (const cr of xmlGetAll(cp, 'r')) {
              const r = renderRun(cr);
              cellInner += r.html;
              cellPlain += r.plain;
            }
          }
          rowPlain.push(cellPlain.trim());
          tblHtml += `<td style="border:1px solid #cbd5e1;padding:5px 7px;vertical-align:top;${bgStyle}">${cellInner || '&nbsp;'}</td>`;
        }
        tblHtml += '</tr>';
        cur.lines.push({ text: rowPlain.join(' | '), pt: 10, color: null, bg: null, align: 'left' });
        estHeight += 20;
      }
      tblHtml += '</table>';
      cur.html.push(tblHtml);
      if (estHeight > maxPageHeight) newPage();
    }
  }

  // Remove trailing empty page
  const validPages = pages.filter((p) => p.html.length > 0);
  if (!validPages.length) validPages.push({ html: ['<p style="color:#64748b">(Empty document)</p>'], lines: [], hasColor: false, images: [] });

  // Render an approximate canvas per page for thumbnail & color coverage analysis.
  const outPages = [];
  for (let i = 0; i < validPages.length; i++) {
    const pg = validPages[i];
    const cw = 420;
    const ch = Math.round(cw * (pageH / pageW));
    const c = blankCanvas(cw, ch);
    const ctx = c.getContext('2d');
    const pad = 26;
    let y = pad + 10;

    // Draw embedded images into canvas so color coverage accurately reflects photos/logos in DOCX!
    for (const src of pg.images.slice(0, 4)) {
      try {
        const img = new Image();
        img.src = src;
        await img.decode();
        const iw = Math.min(cw - pad * 2, cw * 0.55);
        const ih = Math.min(110, iw * (img.height / Math.max(1, img.width)));
        ctx.drawImage(img, pad, Math.min(y, ch - ih - pad), iw, ih);
        y += ih + 8;
      } catch { /* skip broken embedded image */ }
    }

    for (const ln of pg.lines) {
      if (y > ch - pad) break;
      const fs = Math.min(16, Math.max(7, ln.pt * 0.72));
      ctx.font = `${ln.pt >= 13 ? 'bold ' : ''}${fs}px sans-serif`;
      if (ln.bg) {
        ctx.fillStyle = ln.bg;
        ctx.fillRect(pad, y - fs, Math.min(cw - pad * 2, ctx.measureText(ln.text).width + 4), fs + 4);
      }
      ctx.fillStyle = ln.color || '#1e293b';
      const clipped = (ln.text || '').slice(0, 74);
      ctx.fillText(clipped, pad, y, cw - pad * 2);
      y += fs * 1.45;
    }

    const cov = analyzeColorCoverage(c);
    outPages.push({
      pageNumber: i + 1,
      w: pageW,
      h: pageH,
      canvas: c,
      thumbDataUrl: c.toDataURL('image/jpeg', 0.8),
      htmlContent: pg.html.join(''),
      ...cov,
    });
  }

  return {
    kind: 'docx',
    pageCount: outPages.length,
    pages: outPages,
  };
}

// Parses plain text, markdown, or CSV into paginated previews.
async function parseTextFile(file) {
  const text = await file.text();
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const linesPerPage = 46;
  const pageChunks = [];
  for (let i = 0; i < lines.length; i += linesPerPage) {
    pageChunks.push(lines.slice(i, i + linesPerPage));
  }
  if (!pageChunks.length) pageChunks.push(['(Empty file)']);

  const pageW = 8.27, pageH = 11.69;
  const outPages = pageChunks.map((chunk, idx) => {
    const cw = 420, ch = Math.round(cw * (pageH / pageW));
    const c = blankCanvas(cw, ch);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1e293b';
    ctx.font = '8.5px ui-monospace, monospace';
    let y = 28;
    for (const ln of chunk) {
      if (y > ch - 20) break;
      ctx.fillText(ln.slice(0, 82), 22, y, cw - 44);
      y += 12;
    }
    const cov = analyzeColorCoverage(c);
    return {
      pageNumber: idx + 1,
      w: pageW,
      h: pageH,
      canvas: c,
      thumbDataUrl: c.toDataURL('image/jpeg', 0.8),
      htmlContent: `<pre style="margin:0;white-space:pre-wrap;word-break:break-word;font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:#1e293b;">${escHtml(chunk.join('\n'))}</pre>`,
      ...cov,
    };
  });

  return {
    kind: 'text',
    pageCount: outPages.length,
    pages: outPages,
  };
}

// Parses PDF files using pdfjs-dist and retains the pdf reference for crisp modal previews.
async function parsePdf(file) {
  const data = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const outPages = [];

  for (let n = 1; n <= pdf.numPages; n++) {
    const pg = await pdf.getPage(n);
    const baseVp = pg.getViewport({ scale: 1 });
    const thumbScale = Math.min(1.5, 420 / baseVp.width);
    const vp = pg.getViewport({ scale: thumbScale });
    const c = blankCanvas(vp.width, vp.height);
    await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    const cov = analyzeColorCoverage(c);
    outPages.push({
      pageNumber: n,
      w: +(baseVp.width / 72).toFixed(2),
      h: +(baseVp.height / 72).toFixed(2),
      canvas: c,
      thumbDataUrl: c.toDataURL('image/jpeg', 0.82),
      ...cov,
    });
  }

  return {
    kind: 'pdf',
    pdfDoc: pdf,
    pageCount: outPages.length,
    pages: outPages,
  };
}

// Renders a crisp high-res page of a loaded PDF into a canvas for the Preview Modal.
export async function renderPdfPageHighRes(pdfDoc, pageNumber, targetWidth = 900) {
  const pg = await pdfDoc.getPage(pageNumber);
  const baseVp = pg.getViewport({ scale: 1 });
  const scale = Math.min(2.5, targetWidth / baseVp.width);
  const vp = pg.getViewport({ scale });
  const c = blankCanvas(vp.width, vp.height);
  await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  return c;
}

// Parses image files into a single-page preview + ink coverage estimate.
async function parseImageFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const cw = 480;
    const ch = Math.max(1, Math.round(cw * (img.height / Math.max(1, img.width))));
    const c = blankCanvas(cw, ch);
    c.getContext('2d').drawImage(img, 0, 0, cw, ch);
    const cov = analyzeColorCoverage(c);
    // Estimate physical size based on orientation (defaults to A4 or 4R-friendly)
    const w = img.width >= img.height ? 11.69 : 8.27;
    const h = img.width >= img.height ? 8.27 : 11.69;
    return {
      kind: 'image',
      pageCount: 1,
      pages: [{
        pageNumber: 1,
        w,
        h,
        imgW: img.width,
        imgH: img.height,
        canvas: c,
        thumbDataUrl: c.toDataURL('image/jpeg', 0.85),
        fullUrl: await fileToDataUrl(file),
        ...cov,
      }],
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = reject;
    fr.readAsDataURL(file);
  });
}

// Main entry point: parses any supported document (PDF, DOCX, Image, TXT/MD/CSV).
export async function parseDocumentFile(file) {
  const name = file.name || 'Document';
  const ext = name.split('.').pop().toLowerCase();

  if (file.type === 'application/pdf' || ext === 'pdf') {
    return parsePdf(file);
  }
  if (
    ext === 'docx' ||
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return parseDocx(file);
  }
  if (file.type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) {
    return parseImageFile(file);
  }
  if (['txt', 'md', 'csv', 'log', 'json'].includes(ext) || file.type.startsWith('text/')) {
    return parseTextFile(file);
  }
  if (ext === 'doc') {
    throw new Error('Legacy .doc files are binary. Save it as .docx or .pdf to preview and price it.');
  }
  throw new Error(`Unsupported file type: .${ext || 'unknown'}. Try PDF, DOCX, PNG, JPG, or TXT.`);
}
