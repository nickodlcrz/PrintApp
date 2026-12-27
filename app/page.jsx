'use client';
import { useEffect, useRef } from 'react';

export default function Page() {
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    import('../lib/studio').then((m) => m.default());
  }, []);

  return (
    <>
      <div className="studio-shell">
        {/* Sidebar Controls */}
        <aside className="sidebar" aria-label="Studio controls">
          <header className="app-header">
            <div className="brand-logo" aria-hidden="true">
              <svg viewBox="0 0 1428.35 737.17" width="22" role="img" aria-label="Logo">
                <polygon
                  fill="currentColor"
                  points="741.19 737.17 485.69 350.45 356.36 546.8 487.84 548.54 612.07 736.82 0 736.88 485.57 0 841.6 540.04 1195.96 2.13 1428.35 2.17 944.57 736.69"
                />
              </svg>
            </div>
            <div className="brand-title">
              <h1>Photo Layout Studio</h1>
              <span>ID Photos · Docs · PH 2026 Rates</span>
            </div>
            <button id="theme" className="icon-btn" style={{ marginLeft: 'auto' }} type="button">
              Dark
            </button>
          </header>

          {/* Workspace Tabs */}
          <nav className="tabs" role="tablist" aria-label="Workspace sections">
            <button className="tab-btn active" role="tab" aria-selected="true" data-tab="photos" type="button">
              Photos <span className="tab-badge" id="badge-photos" hidden>0</span>
            </button>
            <button className="tab-btn" role="tab" aria-selected="false" data-tab="docs" type="button">
              Docs <span className="tab-badge" id="badge-docs" hidden>0</span>
            </button>
            <button className="tab-btn" role="tab" aria-selected="false" data-tab="rates" type="button">
              Receipt
            </button>
          </nav>

          {/* TAB 1: PHOTOS */}
          <div className="tab-panel" id="panel-photos" role="tabpanel">
            <div className="dropzone" id="photo-drop" role="button" tabIndex={0}>
              <strong>Add ID or layout photos</strong>
              <span>Tap to browse, drag &amp; drop, or paste</span>
            </div>
            <input type="file" id="file" accept="image/*" multiple hidden />
            <div className="row" style={{ gap: '6px' }}>
              <button className="p" id="add" style={{ flex: 1 }} type="button">Add photos</button>
              <button id="cam" type="button">Camera</button>
            </div>
            <input type="file" id="camf" accept="image/*" capture="user" hidden />

            <div id="tray" aria-label="Uploaded photos"></div>

            {/* AI Photo Editor */}
            <div id="editor" hidden>
              <details className="section-card" open>
                <summary>Edit photo &amp; AI background</summary>

                <label>
                  Background remover mode
                  <select id="bgmode" defaultValue="ai">
                    <option value="ai">Portrait AI (on-device, best for people)</option>
                    <option value="smart">Smart plain wall remover</option>
                    <option value="chroma">Solid color key (green/blue/flat)</option>
                  </select>
                </label>

                <label>Background color / replace</label>
                <div className="swatches" id="bg-swatches" role="group" aria-label="Background presets">
                  <button type="button" className="swatch active" data-bg="" title="Keep original" style={{ background: 'var(--panel-2)', fontSize: '10px', fontWeight: 700, color: 'var(--mute)' }}>Off</button>
                  <button type="button" className="swatch checker" data-bg="none" title="Transparent cutout"></button>
                  <button type="button" className="swatch" data-bg="#ffffff" title="White" style={{ background: '#ffffff' }}></button>
                  <button type="button" className="swatch" data-bg="#c8102e" title="Red" style={{ background: '#c8102e' }}></button>
                  <button type="button" className="swatch" data-bg="#1d4ed8" title="Royal Blue" style={{ background: '#1d4ed8' }}></button>
                  <button type="button" className="swatch" data-bg="#38bdf8" title="Sky Blue" style={{ background: '#38bdf8' }}></button>
                  <button type="button" className="swatch" data-bg="#e2e8f0" title="Light Gray" style={{ background: '#e2e8f0' }}></button>
                  <button type="button" className="swatch" data-bg="#fef3c7" title="Cream" style={{ background: '#fef3c7' }}></button>
                  <span className="swatch custom-color" title="Custom background color">
                    <input type="color" id="bgcustom" defaultValue="#2563eb" aria-label="Custom background color" />
                  </span>
                </div>
                <select id="bgc" defaultValue="" hidden aria-hidden="true">
                  <option value="">Keep original</option>
                  <option value="none">Transparent</option>
                  <option value="#ffffff">White</option>
                  <option value="#c8102e">Red</option>
                  <option value="#1d4ed8">Blue</option>
                  <option value="#38bdf8">Sky Blue</option>
                  <option value="#e2e8f0">Light Gray</option>
                  <option value="#fef3c7">Cream</option>
                  <option value="custom">Custom</option>
                </select>

                <div className="row" style={{ marginTop: '8px' }}>
                  <button type="button" id="bgimg-btn" className="sm" style={{ flex: 1 }}>Custom BG image</button>
                  <button type="button" id="bgimg-clear" className="sm" hidden>Clear BG</button>
                </div>
                <input type="file" id="bgimg-file" accept="image/*" hidden />

                <div className="slider-head"><span>Sensitivity</span><span className="slider-val" id="val-tol">45</span></div>
                <input type="range" id="tol" min="10" max="120" defaultValue="45" />

                <div className="slider-head"><span>Edge smoothness (feather)</span><span className="slider-val" id="val-feather">2</span></div>
                <input type="range" id="feather" min="0" max="8" step="1" defaultValue="2" />

                <div className="slider-head"><span>Edge shrink / expand</span><span className="slider-val" id="val-choke">0</span></div>
                <input type="range" id="choke" min="-5" max="5" step="1" defaultValue="0" />

                <label className="inline-check">
                  <input type="checkbox" id="defringe" defaultChecked />
                  Remove color halo on hair &amp; edges
                </label>

                <div className="slider-head"><span>Zoom</span><span className="slider-val" id="val-zoom">1.00×</span></div>
                <input type="range" id="zoom" min="1" max="3" step="0.01" defaultValue="1" />

                <div className="grid-2">
                  <div>
                    <div className="slider-head"><span>Brightness</span><span className="slider-val" id="val-bri">100</span></div>
                    <input type="range" id="bri" min="60" max="150" defaultValue="100" />
                  </div>
                  <div>
                    <div className="slider-head"><span>Contrast</span><span className="slider-val" id="val-con">100</span></div>
                    <input type="range" id="con" min="60" max="150" defaultValue="100" />
                  </div>
                </div>

                <div className="grid-2">
                  <div>
                    <div className="slider-head"><span>Warmth</span><span className="slider-val" id="val-warm">0</span></div>
                    <input type="range" id="warm" min="-30" max="30" defaultValue="0" />
                  </div>
                  <div>
                    <div className="slider-head"><span>Sharpness</span><span className="slider-val" id="val-sharp">0</span></div>
                    <input type="range" id="sharp" min="0" max="1" step="0.1" defaultValue="0" />
                  </div>
                </div>

                <div className="slider-head"><span>Straighten</span><span className="slider-val" id="val-ang">0°</span></div>
                <input type="range" id="ang" min="-15" max="15" step="0.5" defaultValue="0" />

                <label>
                  Name for this photo only
                  <input type="text" id="label" placeholder="Optional label" />
                </label>

                <label style={{ marginTop: '12px' }}>Face guide (hold preview to see original)</label>
                <div className="prev-wrap">
                  <canvas id="prev"></canvas>
                </div>

                <div className="row" style={{ marginTop: '10px', gap: '6px' }}>
                  <button id="cutout" className="blue sm" type="button">Save cut-out PNG</button>
                  <button id="auto" className="sm" type="button">Auto enhance</button>
                  <button id="all" className="sm" type="button">Apply to all</button>
                  <button id="rot" className="sm" type="button">Rotate 90°</button>
                  <button id="flip" className="sm" type="button">Flip H</button>
                  <button id="bw" className="sm" type="button">B&amp;W</button>
                  <button id="dup" className="sm" type="button">Duplicate</button>
                  <button id="reset" className="sm" type="button">Reset</button>
                  <button id="del" className="sm danger" type="button">Remove</button>
                </div>
              </details>
            </div>

            {/* Layout Settings */}
            <details className="section-card" open>
              <summary>Layout &amp; paper size</summary>
              <div className="grid-2">
                <label>
                  Unit
                  <select id="unit" defaultValue="in">
                    <option value="in">Inches</option>
                    <option value="cm">Centimeters</option>
                    <option value="mm">Millimeters</option>
                  </select>
                </label>
                <label>
                  Orientation
                  <select id="orient" defaultValue="auto">
                    <option value="auto">Auto (best fit)</option>
                    <option value="p">Portrait</option>
                    <option value="l">Landscape</option>
                  </select>
                </label>
              </div>
              <p id="dims" style={{ fontSize: '12px', color: 'var(--mute)', margin: '6px 0 0' }}></p>
              <label>Template<select id="tpl"></select></label>
              <div id="custom" className="grid-2" hidden>
                <label>Width<input type="number" id="cw" defaultValue="1.5" step="any" /></label>
                <label>Height<input type="number" id="ch" defaultValue="1.5" step="any" /></label>
              </div>
              <div id="mix" className="grid-3" hidden>
                <label>2x2 qty<input type="number" id="m2" defaultValue="4" min="0" max="50" /></label>
                <label>1x1 qty<input type="number" id="m1" defaultValue="6" min="0" max="50" /></label>
                <label>Passport<input type="number" id="mp" defaultValue="0" min="0" max="50" /></label>
              </div>
              <label>Paper<select id="paper"></select></label>
              <div className="grid-2">
                <label>
                  Spacing
                  <select id="gap" defaultValue="0.06">
                    <option value="0">None</option>
                    <option value="0.06">Small</option>
                    <option value="0.15">Wide</option>
                  </select>
                </label>
                <label>
                  Margin (auto if blank)
                  <input type="number" id="mar" min="0" step="any" placeholder="Auto" />
                </label>
              </div>
              <label>
                Photo position
                <select id="pos" defaultValue="c">
                  <option value="c">Center</option>
                  <option value="t">Top left (exact margin)</option>
                </select>
              </label>
              <label className="inline-check">
                <input type="checkbox" id="cut" defaultChecked />
                Show cut lines
              </label>
              <label>
                Name under each photo (optional)
                <input type="text" id="name" placeholder="JUAN D. DELA CRUZ" />
              </label>
              <label>
                Photo layout prints on
                <select id="lk" defaultValue="photo">
                  <option value="photo">Photo paper (glossy/matte)</option>
                  <option value="sticker_regular">Sticker A4 (regular)</option>
                  <option value="sticker_waterproof">Sticker A4 (waterproof)</option>
                  <option value="sticker_vinyl_matte">Sticker A4 (vinyl matte)</option>
                  <option value="sticker_vinyl_clear">Sticker A4 (vinyl transparent)</option>
                  <option value="document">Document bond paper (70 GSM)</option>
                </select>
              </label>
            </details>

            {/* Export & Tools */}
            <details className="section-card" open>
              <summary>Save or print layout</summary>
              <div className="row" style={{ gap: '6px' }}>
                <button className="p" id="pdf" type="button" style={{ flex: 1 }}>PDF</button>
                <button id="docx" type="button" style={{ flex: 1 }}>Word</button>
                <button id="png" type="button">PNG</button>
                <button id="jpg" type="button">JPG</button>
                <button id="print" className="blue" type="button" style={{ flex: '1 1 100%' }}>Print layout</button>
              </div>
              <label>
                Export quality
                <select id="dpi" defaultValue="300">
                  <option value="300">300 DPI (Recommended)</option>
                  <option value="600">600 DPI (Large file)</option>
                </select>
              </label>
            </details>

            <details className="section-card">
              <summary>Tools &amp; project</summary>
              <div className="row" style={{ gap: '6px' }}>
                <button id="undo" className="sm" type="button">Undo</button>
                <button id="redo" className="sm" type="button">Redo</button>
                <button id="zip" className="sm" type="button">ZIP singles</button>
                <button id="cal" className="sm" type="button">1-in test page</button>
                <button id="psave" className="sm" type="button">Save project</button>
                <button id="popen" className="sm" type="button">Open project</button>
              </div>
              <input type="file" id="projf" accept=".json" hidden />
            </details>
          </div>

          {/* TAB 2: DOCUMENTS & SERVICES */}
          <div className="tab-panel" id="panel-docs" role="tabpanel" hidden>
            <div className="dropzone" id="doc-drop" role="button" tabIndex={0}>
              <strong>Add multiple documents</strong>
              <span>PDF, DOCX, Images, TXT, or CSV</span>
            </div>
            <input type="file" id="doc" accept=".pdf,.docx,.txt,.md,.csv,image/*" multiple hidden />
            <button className="blue" id="add-doc-btn" type="button" style={{ width: '100%' }}>
              Choose documents
            </button>

            <details className="section-card" open>
              <summary>Default settings for new docs</summary>
              <label>
                Service / paper type
                <select id="dk" defaultValue="document">
                  <option value="document">Document print (70 GSM bond)</option>
                  <option value="photocopy">Photocopy (Xerox)</option>
                  <option value="photo">Photo paper (glossy/matte)</option>
                  <option value="sticker_regular">Sticker A4 (regular)</option>
                  <option value="sticker_waterproof">Sticker A4 (waterproof)</option>
                  <option value="sticker_vinyl_matte">Sticker A4 (vinyl matte)</option>
                  <option value="sticker_vinyl_clear">Sticker A4 (vinyl transparent)</option>
                  <option value="lamination">Lamination</option>
                </select>
              </label>
              <label>
                Default copies per document
                <input type="number" id="copies" defaultValue="1" min="1" max="500" />
              </label>
              <div className="row" style={{ marginTop: '10px', gap: '6px' }}>
                <button id="apply-docs" className="sm" type="button" style={{ flex: 1 }}>Apply to all docs</button>
                <button id="clearq" className="sm danger" type="button">Clear all</button>
              </div>
            </details>

            <details className="section-card">
              <summary>Add shop service (ID, binding, tarp)</summary>
              <label>
                Select service
                <select id="svc-type">
                  <option value="id_1x1">ID Package: 1x1 (8 pcs) — ₱30</option>
                  <option value="id_2x2">ID Package: 2x2 (6 pcs) — ₱30</option>
                  <option value="id_passport">ID Package: Passport (6 pcs) — ₱30</option>
                  <option value="lam_short">Lamination: Short — ₱50/sheet</option>
                  <option value="lam_a4">Lamination: A4 — ₱50/sheet</option>
                  <option value="lam_long">Lamination: Long — ₱60/sheet</option>
                  <option value="pvc_single">PVC ID Card (single-sided) — ₱50</option>
                  <option value="pvc_double">PVC ID Card (double-sided) — ₱75</option>
                  <option value="tarp">Tarpaulin (sq ft, min ₱300) — ₱30/sq ft</option>
                  <option value="bind_s60">Coil Binding: Short ≤60 pgs — ₱35</option>
                  <option value="bind_l60">Coil Binding: Long ≤60 pgs — ₱40</option>
                  <option value="bind_s100">Coil Binding: Short ≤100 pgs — ₱40</option>
                  <option value="bind_l100">Coil Binding: Long ≤100 pgs — ₱45</option>
                  <option value="bind_s120">Coil Binding: Short ≤120 pgs — ₱45</option>
                  <option value="bind_l120">Coil Binding: Long ≤120 pgs — ₱50</option>
                </select>
              </label>
              <label>
                Quantity (or sq ft for tarpaulin)
                <input type="number" id="svc-qty" defaultValue="1" min="1" step="1" />
              </label>
              <button id="svc-add" className="p sm" type="button" style={{ marginTop: '10px', width: '100%' }}>
                Add service to estimate
              </button>
            </details>
          </div>

          {/* TAB 3: RECEIPT & EDITABLE 2026 PH CONFIG */}
          <div className="tab-panel" id="panel-rates" role="tabpanel" hidden>
            <details className="section-card" open>
              <summary>Simple receipt (PHP ₱)</summary>
              <label>
                Shop name
                <input type="text" id="shop" defaultValue="Print Shop" />
              </label>
              <div style={{ marginTop: '10px' }}>
                <pre id="receipt" className="receipt-box" hidden></pre>
                <p id="receipt-empty" style={{ fontSize: '12.5px', color: 'var(--mute)', margin: '4px 0' }}>
                  Add photos, documents, or services to generate a receipt.
                </p>
              </div>
              <div className="row" style={{ marginTop: '10px', gap: '6px' }}>
                <button className="p" id="rpdf" type="button" style={{ flex: 1 }}>Save PDF</button>
                <button id="rcopy" type="button">Copy text</button>
              </div>
            </details>

            <details className="section-card">
              <summary>Edit 2026 PH price rules (JSON)</summary>
              <p style={{ fontSize: '11.5px', color: 'var(--mute)', margin: '4px 0' }}>
                Edit any rate below (rounded up to nearest ₱1 by default). Changes apply immediately and save in your browser.
              </p>
              <textarea id="cfg-json" className="config-editor" spellCheck={false} aria-label="Pricing configuration JSON"></textarea>
              <div className="row" style={{ marginTop: '8px', gap: '6px' }}>
                <button id="cfg-apply" className="blue sm" type="button" style={{ flex: 1 }}>Apply JSON</button>
                <button id="cfg-reset" className="sm" type="button">Reset 2026 PH</button>
              </div>
            </details>
          </div>
        </aside>

        {/* Main Workspace Stage */}
        <section className="stage" aria-label="Workspace preview">
          {/* Live Grand Total Card */}
          <div className="summary-card" id="card">
            <div className="summary-top">
              <div>
                <span className="summary-label">Total Estimate (PHP)</span>
                <strong id="total" role="status">₱0.00</strong>
                <p className="summary-meta" id="meta">Add photos or documents to calculate your price.</p>
              </div>
              <div className="summary-actions">
                <label htmlFor="doc" className="btn blue sm">Add docs</label>
                <button id="jump-receipt" className="sm" type="button">Receipt</button>
                <button id="pin" className="sm" type="button" aria-pressed="false">Pin</button>
              </div>
            </div>
            <div className="summary-chips" id="summary-chips"></div>
            <div className="progress-bar" id="busy-bar" hidden><div></div></div>
          </div>

          {/* Multi-Document Individual Pricing Queue */}
          <div className="docs-grid" id="docs-list"></div>

          {/* Live Status Message */}
          <p id="msg" role="status"></p>

          {/* Photo Layout Canvas Stage */}
          <div id="pages"></div>

          <div className="empty-state" id="stage-empty">
            <strong>Your workspace is ready</strong>
            <span>Add ID photos to build printable sheets (charged per sheet size, e.g. 20 ID pics on 1 A4 = ₱35), or add PDF, DOCX, images, and text files for instant previews.</span>
          </div>
        </section>
      </div>

      {/* Mobile Sticky Bottom Bar (Android & iOS) */}
      <div className="mobile-bar" aria-label="Quick summary">
        <div className="mb-total">
          <small>Total estimate</small>
          <strong id="mb-total">₱0.00</strong>
        </div>
        <div className="row" style={{ gap: '6px' }}>
          <label htmlFor="doc" className="btn sm" style={{ margin: 0 }}>+ Docs</label>
          <button id="mb-receipt" className="blue sm" type="button">Receipt</button>
        </div>
      </div>

      {/* Interactive Document Preview Modal */}
      <div className="modal-backdrop" id="preview-modal" hidden role="dialog" aria-modal="true" aria-labelledby="pm-title">
        <div className="modal-card">
          <div className="modal-head">
            <div style={{ minWidth: 0 }}>
              <h3 id="pm-title">Document Preview</h3>
              <span id="pm-sub" style={{ fontSize: '12px', color: 'var(--mute)' }}></span>
            </div>
            <div className="row" style={{ gap: '6px', alignItems: 'center' }}>
              <span className="chip blue" id="pm-badge">Page 1</span>
              <span className="chip green" id="pm-price">₱0.00</span>
              <button id="pm-close" className="sm" type="button" aria-label="Close preview">Close</button>
            </div>
          </div>
          <div className="modal-body" id="pm-body"></div>
          <div className="modal-foot">
            <div className="row" style={{ gap: '6px' }}>
              <button id="pm-prev" className="sm" type="button">← Prev</button>
              <button id="pm-next" className="sm" type="button">Next →</button>
            </div>
            <div className="modal-thumbs" id="pm-thumbs"></div>
          </div>
        </div>
      </div>

      {/* Drag & Drop Overlay */}
      <div className="drag-overlay" id="drag-overlay" hidden>
        Drop photos or documents to add them
      </div>

      {/* Toast Container */}
      <div id="toast-wrap" aria-live="polite"></div>

      {/* Print Area */}
      <div id="printArea"></div>
      <style id="pageCss" />
    </>
  );
}
