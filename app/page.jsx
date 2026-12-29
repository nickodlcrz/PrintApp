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
        {/* Pinned Sidebar Controls */}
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
              <span>Print · Scan · Photocopy · Laminate</span>
            </div>
            <button id="theme" className="icon-only" style={{ marginLeft: 'auto' }} type="button" aria-label="Toggle theme" title="Toggle theme">
              <svg id="theme-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            </button>
          </header>

          {/* Workspace Tabs */}
          <nav className="tabs" role="tablist" aria-label="Workspace sections">
            <button className="tab-btn active" role="tab" aria-selected="true" data-tab="photos" type="button">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
              Photos <span className="tab-badge" id="badge-photos" hidden>0</span>
            </button>
            <button className="tab-btn" role="tab" aria-selected="false" data-tab="docs" type="button">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>
              Docs <span className="tab-badge" id="badge-docs" hidden>0</span>
            </button>
            <button className="tab-btn" role="tab" aria-selected="false" data-tab="rates" type="button">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8M8 11h8M8 15h5"/></svg>
              Receipt
            </button>
          </nav>

          {/* TAB 1: PHOTOS */}
          <div className="tab-panel" id="panel-photos" role="tabpanel">
            <div className="dropzone" id="photo-drop" role="button" tabIndex={0}>
              <strong>Add multiple ID or layout photos</strong>
              <span>Different people can each have their own template &amp; qty</span>
            </div>
            <input type="file" id="file" accept="image/*" multiple hidden />
            <div className="row" style={{ gap: '6px' }}>
              <button className="p" id="add" style={{ flex: 1 }} type="button">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M12 5v14M5 12h14"/></svg>
                Add photos
              </button>
              <button id="cam" type="button" className="icon-only" title="Take photo with camera" aria-label="Camera">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
              </button>
              <button id="undo" type="button" className="icon-only" title="Undo (Ctrl+Z)" aria-label="Undo">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>
              </button>
              <button id="redo" type="button" className="icon-only" title="Redo (Ctrl+Y)" aria-label="Redo">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13"/></svg>
              </button>
            </div>
            <input type="file" id="camf" accept="image/*" capture="user" hidden />

            <div id="tray" aria-label="Uploaded photos"></div>

            {/* Selected Photo Editor (Per-photo Template, Qty, Arrow Pad, AI Background) */}
            <div id="editor" hidden>
              <details className="section-card" open>
                <summary>Selected photo &amp; position</summary>

                <div className="grid-2">
                  <label>
                    Template for this photo
                    <select id="ptpl"></select>
                  </label>
                  <label>
                    Quantity (this photo)
                    <input type="number" id="pqty" defaultValue="0" min="0" max="200" title="0 = use global layout qty" />
                  </label>
                </div>
                <p style={{ fontSize: '11px', color: 'var(--mute)', margin: '4px 0 0' }}>
                  Tip: Set individual templates &amp; quantities per person to mix them on one sheet! (0 = auto)
                </p>

                {/* Arrow Position Pad (replaces canvas dragging on mobile/desktop) */}
                <label style={{ marginTop: '10px' }}>Move photo position (arrows)</label>
                <div className="dpad-wrap">
                  <div className="dpad" role="group" aria-label="Position arrows">
                    <button type="button" className="empty" tabIndex={-1}></button>
                    <button type="button" id="mv-up" title="Move up" aria-label="Move up">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="m18 15-6-6-6 6"/></svg>
                    </button>
                    <button type="button" className="empty" tabIndex={-1}></button>
                    <button type="button" id="mv-left" title="Move left" aria-label="Move left">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="m15 18-6-6 6-6"/></svg>
                    </button>
                    <button type="button" id="mv-center" title="Center photo" aria-label="Center photo">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>
                    </button>
                    <button type="button" id="mv-right" title="Move right" aria-label="Move right">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="m9 18 6-6-6-6"/></svg>
                    </button>
                    <button type="button" className="empty" tabIndex={-1}></button>
                    <button type="button" id="mv-down" title="Move down" aria-label="Move down">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="m6 9 6 6 6-6"/></svg>
                    </button>
                    <button type="button" className="empty" tabIndex={-1}></button>
                  </div>
                  <div className="dpad-meta">
                    <small>No accidental drags while scrolling on phones.</small>
                    <label style={{ marginTop: 0 }}>
                      Step size
                      <select id="mv-step" defaultValue="0.06">
                        <option value="0.02">Fine</option>
                        <option value="0.06">Normal</option>
                        <option value="0.14">Large</option>
                      </select>
                    </label>
                  </div>
                </div>

                <div className="slider-head"><span>Zoom</span><span className="slider-val" id="val-zoom">1.00×</span></div>
                <input type="range" id="zoom" min="1" max="3" step="0.01" defaultValue="1" />

                <label>
                  Background remover mode
                  <select id="bgmode" defaultValue="ai">
                    <option value="ai">Portrait AI (on-device)</option>
                    <option value="smart">Smart plain wall remover</option>
                    <option value="chroma">Solid color key</option>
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
                  <span className="swatch custom-color" title="Custom color">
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

                <div className="slider-head"><span>Edge smoothness</span><span className="slider-val" id="val-feather">2</span></div>
                <input type="range" id="feather" min="0" max="8" step="1" defaultValue="2" />

                <div className="slider-head"><span>Edge shrink / expand</span><span className="slider-val" id="val-choke">0</span></div>
                <input type="range" id="choke" min="-5" max="5" step="1" defaultValue="0" />

                <label className="inline-check">
                  <input type="checkbox" id="defringe" defaultChecked />
                  Remove halo on hair &amp; edges
                </label>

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

                <label style={{ marginTop: '10px' }}>Face guide (hold to see original)</label>
                <div className="prev-wrap">
                  <canvas id="prev"></canvas>
                </div>

                <div className="row" style={{ marginTop: '10px', gap: '6px' }}>
                  <button id="cutout" className="blue sm" type="button">Cut-out PNG</button>
                  <button id="auto" className="sm" type="button">Auto fix</button>
                  <button id="all" className="sm" type="button">Apply all</button>
                  <button id="rot" className="sm icon-only" type="button" title="Rotate 90°" aria-label="Rotate">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>
                  </button>
                  <button id="flip" className="sm icon-only" type="button" title="Flip horizontal" aria-label="Flip">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3M12 20v2M12 14v2M12 8v2M12 2v2"/></svg>
                  </button>
                  <button id="bw" className="sm" type="button">B&amp;W</button>
                  <button id="dup" className="sm icon-only" type="button" title="Duplicate photo" aria-label="Duplicate">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                  </button>
                  <button id="reset" className="sm" type="button">Reset</button>
                  <button id="del" className="sm danger icon-only" type="button" title="Remove photo" aria-label="Remove">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                  </button>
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
                    <option value="in">Inches (in)</option>
                    <option value="cm">Centimeters (cm)</option>
                    <option value="mm">Millimeters (mm)</option>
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

              <div className="grid-2">
                <label>
                  Template
                  <select id="tpl"></select>
                </label>
                <label>
                  Quantity (0 = fill page)
                  <input type="number" id="tqty" defaultValue="0" min="0" max="200" />
                </label>
              </div>

              <div id="custom" className="grid-2" hidden>
                <label>
                  Width
                  <div className="unit-input">
                    <input type="number" id="cw" defaultValue="1.5" step="any" />
                    <span className="unit-tag" data-unit-label>in</span>
                  </div>
                </label>
                <label>
                  Height
                  <div className="unit-input">
                    <input type="number" id="ch" defaultValue="1.5" step="any" />
                    <span className="unit-tag" data-unit-label>in</span>
                  </div>
                </label>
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
                  <div className="unit-input">
                    <input type="number" id="mar" min="0" step="any" placeholder="Auto" />
                    <span className="unit-tag" data-unit-label>in</span>
                  </div>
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
                  <option value="document">Bond paper (Short / A4 / Long)</option>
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
                <button id="print" className="blue" type="button" style={{ flex: '1 1 100%' }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                  Print layout
                </button>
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
                <button id="zip" className="sm" type="button">ZIP singles</button>
                <button id="cal" className="sm" type="button">1-in test page</button>
                <button id="psave" className="sm" type="button">Save project</button>
                <button id="popen" className="sm" type="button">Open project</button>
              </div>
              <input type="file" id="projf" accept=".json" hidden />
            </details>
          </div>

          {/* TAB 2: DOCUMENTS & SERVICES (Print, Scan, Photocopy, Laminate) */}
          <div className="tab-panel" id="panel-docs" role="tabpanel" hidden>
            <div className="dropzone" id="doc-drop" role="button" tabIndex={0}>
              <strong>Add multiple documents</strong>
              <span>PDF, DOCX, Images, TXT, or CSV</span>
            </div>
            <input type="file" id="doc" accept=".pdf,.docx,.txt,.md,.csv,image/*" multiple hidden />
            <button className="blue" id="add-doc-btn" type="button" style={{ width: '100%' }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M12 5v14M5 12h14"/></svg>
              Choose documents
            </button>

            <details className="section-card" open>
              <summary>Default settings for new docs</summary>
              <label>
                Service / paper type
                <select id="dk" defaultValue="document">
                  <option value="document">Print (Bond paper Short / A4 / Long)</option>
                  <option value="photocopy">Photocopy (Xerox)</option>
                  <option value="scan">Scan (digital copy)</option>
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

            <details className="section-card" open>
              <summary>Quick add service or package</summary>
              <label>
                Select service (Print · Scan · Photocopy · Laminate)
                <select id="svc-type"></select>
              </label>
              <label>
                Quantity
                <input type="number" id="svc-qty" defaultValue="1" min="1" step="1" />
              </label>
              <button id="svc-add" className="p sm" type="button" style={{ marginTop: '10px', width: '100%' }}>
                Add to estimate
              </button>
            </details>

            <details className="section-card">
              <summary>Create custom package</summary>
              <label>
                Package name
                <input type="text" id="cp-name" placeholder="e.g. Rush ID Combo" />
              </label>
              <div className="grid-2">
                <label>
                  Price (₱)
                  <input type="number" id="cp-price" defaultValue="40" min="0" step="1" />
                </label>
                <label>
                  Unit
                  <input type="text" id="cp-unit" defaultValue="package" placeholder="package / set" />
                </label>
              </div>
              <button id="cp-add" className="blue sm" type="button" style={{ marginTop: '8px', width: '100%' }}>
                Save custom package
              </button>
              <div id="cp-list" style={{ marginTop: '8px' }}></div>
            </details>
          </div>

          {/* TAB 3: RECEIPT & EASY PRICE CUSTOMIZATION */}
          <div className="tab-panel" id="panel-rates" role="tabpanel" hidden>
            <details className="section-card" open>
              <summary>Simple receipt (PHP ₱)</summary>
              <div className="grid-2">
                <label>
                  Shop name
                  <input type="text" id="shop" defaultValue="Print Shop" />
                </label>
                <label>
                  Receipt footer
                  <input type="text" id="shop-footer" defaultValue="Thank you for printing with us!" />
                </label>
              </div>
              <div style={{ marginTop: '10px' }}>
                <pre id="receipt" className="receipt-box" hidden></pre>
                <p id="receipt-empty" style={{ fontSize: '12.5px', color: 'var(--mute)', margin: '4px 0' }}>
                  Add photos, documents, or services to generate a receipt.
                </p>
              </div>
              <div className="row" style={{ marginTop: '10px', gap: '6px' }}>
                <button className="p" id="rpdf" type="button" style={{ flex: 1 }}>Save PDF</button>
                <button id="rcopy" type="button">Copy</button>
                <button id="open-pricelist" type="button" className="blue" style={{ flex: '1 1 100%' }}>
                  View clean price list
                </button>
              </div>
            </details>

            <details className="section-card" open>
              <summary>Customize prices (easy editor)</summary>
              <div id="visual-rates"></div>
              <div className="row" style={{ marginTop: '10px', gap: '6px' }}>
                <button id="rates-save" className="blue sm" type="button" style={{ flex: 1 }}>Save prices</button>
                <button id="cfg-reset" className="sm" type="button">Reset defaults</button>
              </div>
              <div className="rate-group" style={{ marginTop: '12px' }}>
                <h4>Add or delete custom prices</h4>
                <div className="grid-2">
                  <label>
                    Item name
                    <input type="text" id="pr-name" placeholder="e.g. Rush Scan" />
                  </label>
                  <label>
                    Price (₱)
                    <input type="number" id="pr-price" defaultValue="20" min="0" step="1" />
                  </label>
                </div>
                <div className="grid-2">
                  <label>
                    Category
                    <select id="pr-cat" defaultValue="Custom">
                      <option value="Document Print">Document Print</option>
                      <option value="Photocopy">Photocopy</option>
                      <option value="Scan">Scan</option>
                      <option value="Photo Paper">Photo Paper</option>
                      <option value="ID Package">ID Package</option>
                      <option value="Sticker / Lamination">Sticker / Lamination</option>
                      <option value="Custom">Custom</option>
                    </select>
                  </label>
                  <label>
                    Unit
                    <input type="text" id="pr-unit" defaultValue="piece" placeholder="piece / sheet" />
                  </label>
                </div>
                <button id="pr-add" className="p sm" type="button" style={{ marginTop: '8px', width: '100%' }}>
                  + Add price item
                </button>
                <div id="pr-list" style={{ marginTop: '6px' }}></div>
              </div>
            </details>

            <details className="section-card">
              <summary>Advanced JSON config</summary>
              <textarea id="cfg-json" className="config-editor" spellCheck={false} aria-label="Pricing configuration JSON"></textarea>
              <button id="cfg-apply" className="sm" type="button" style={{ marginTop: '8px', width: '100%' }}>
                Apply JSON
              </button>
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
                <button id="stage-pricelist" className="sm" type="button">Prices</button>
                <button id="pin" className="sm" type="button" aria-pressed="false">Pin</button>
              </div>
            </div>
            <div className="summary-chips" id="summary-chips"></div>
            <div className="progress-bar" id="busy-bar" hidden><div></div></div>
          </div>

          {/* Direct Quick Print Dropzone (print without saving) */}
          <div className="quick-print-zone" id="quick-print-drop" role="button" tabIndex={0}>
            <div className="quick-print-info">
              <div className="quick-print-icon" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
              </div>
              <div>
                <strong>Quick Print (drop without saving)</strong>
                <span>Drop any PDF or image here to send straight to your printer</span>
              </div>
            </div>
            <span className="btn sm">Choose file</span>
          </div>
          <input type="file" id="quick-print-file" accept=".pdf,image/*" hidden />

          {/* Multi-Document Individual Pricing Queue */}
          <div className="docs-grid" id="docs-list"></div>

          {/* Live Status Message */}
          <p id="msg" role="status"></p>

          {/* Photo Layout Canvas Stage */}
          <div id="pages"></div>

          <div className="empty-state" id="stage-empty">
            <strong>Your workspace is ready</strong>
            <span>Add ID photos (multiple people with different templates &amp; quantities supported), drop docs for instant preview &amp; pricing, or use Quick Print above.</span>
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
              <button id="pm-close" className="sm icon-only" type="button" aria-label="Close preview">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M18 6 6 18M6 6l12 12"/></svg>
              </button>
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

      {/* Clean Customer-Ready Price List Modal */}
      <div className="modal-backdrop" id="pricelist-modal" hidden role="dialog" aria-modal="true" aria-labelledby="pl-title">
        <div className="modal-card" style={{ width: 'min(680px, 100%)' }}>
          <div className="modal-head">
            <div style={{ minWidth: 0 }}>
              <h3 id="pl-title">Price List</h3>
              <span id="pl-sub" style={{ fontSize: '12px', color: 'var(--mute)' }}>Print · Scan · Photocopy · Laminate</span>
            </div>
            <button id="pl-close" className="sm icon-only" type="button" aria-label="Close price list">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </div>
          <div className="modal-body" id="pl-body" style={{ alignItems: 'stretch' }}></div>
        </div>
      </div>

      {/* Smart Suggestions Right-Side Panel */}
      <aside className="suggest-panel" id="suggest-panel" aria-live="polite" aria-label="Smart suggestions"></aside>

      {/* Drag & Drop Overlay */}
      <div className="drag-overlay" id="drag-overlay" hidden>
        Drop photos or documents to add them
      </div>

      {/* Toast Container */}
      <div id="toast-wrap" aria-live="polite"></div>

      {/* Print Areas */}
      <div id="printArea"></div>
      <iframe id="quickPrintFrame" title="Quick print frame"></iframe>
      <style id="pageCss" />
    </>
  );
}
