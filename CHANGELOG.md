# Changelog

All notable changes, bug fixes, logic corrections, and improvements to **Photo Layout Studio** are documented here.

## [2.1.0] — 2026-12-30

### Fixed (Bug & Logic Audit)
- **Double-charged photo paper sheet:** Fixed pricing so applying an ID package or choosing **Yes, separate payment** for multiple people excludes the `Photo layout (A4)` ₱35.00 sheet charge instead of double-charging (e.g., 2 separate 1x1 × 8 people = **₱60.00**, not ₱95.00).
- **Deleted person still charged:** When removing a photo while separate-person billing is active, `autoPerson` billing entries now automatically re-sync (or clear when fewer than 2 unique people remain).
- **Duplicate package suggestion while separated:** Package detection now skips suggesting an extra package charge when separate-person billing is already active.
- **Per-photo template change skipped detection:** `ptpl.onchange` now triggers `runSmartSuggestions()` so switching a photo's template immediately detects matching packages.
- **Price List modal showed A4 rate for Short:** Split `Short`, `A4`, `Long`, and `A3` into separate rows in the Price List modal so customized Short rates always display accurately.
- **Incomplete visual rate editor:** Added missing visual input fields for `Color Text Short/A3`, `Graphics Short/A3`, `Photocopy B&W/Color A3`, and all **7 ID Picture Package** prices.
- **Clear custom price list sync:** `cfg-apply` and `cfg-reset` now also refresh the custom price entries list (`#pr-list`).
- **Clear all left stale state:** `clearq` now resets `separatePeople` and `dismissedSuggestions` so future smart suggestions work cleanly.
- **Clearing background image kept white fill:** `bgimg-clear` now resets `sel.bgc = ''` and calls `syncSwatches('')`.
- **Silent no-op on arrow pad:** Clicking **↑ / ↓ / ← / →** when the photo fits the slot edge-to-edge now shows a friendly toast (`"Zoom in slightly to shift the photo"`).
- **Tray badge hid template name:** When both a per-photo template and quantity are set, the tray badge now shows both (e.g. `1x1 ×8`) instead of hiding the template name.
- **XSS safety in custom packages list:** Replaced `innerHTML` interpolation of user-entered package names with safe `textContent`.
- **Image card buttons layout:** Fixed `.doc-controls` spanning the full card width (`grid-column: 1 / -1`) on all screen sizes instead of being squished into the 76px thumbnail column.
- **Margin / Width / Height unit overlap:** Moved `.unit-tag` (`in`, `cm`, `mm`) inside the `.num-stepper` flex row before `+` so it never overlaps the `+` button.
- **Price List modal clipping:** Added `flex-shrink: 0` on `.modal-body > *` and `.price-card` so table cards scroll naturally in a responsive 2-column grid instead of collapsing vertically.

### Verified (Simulation Suite — 25/25 Passed)
- Paper size detection (`short`, `a4`, `long`, `a3`, `wallet_2x3`, `4r_4x6`, photo `a4`)
- Rounding rules (`round_up_to_nearest_1_peso`, exact integers, `nearest_0.50`)
- Document print (B&W A4/Long, Full Color A4, Duplex printed-side counting & sheet count)
- Photocopy (mixed B&W + colored per side)
- Scan (Long per page)
- Photo sheet rule (20 ID pics on 1 A4 sheet = ₱35.00)
- Stickers (A4 regular) & Lamination (A4)
- Double-charging guard (2 separate people ID packages = ₱60.00, no ₱35 sheet charge)
- Photo bulk discounts (`20–49` = 5%, `50–99` = 10%, `100+` = 15%)
- 100+ document sides triggers bulk quote notice
- Receipt contains no removed services (`coil`, `ring bind`, `tarpaulin`, `pvc`) and no `70 GSM`

## [2.0.0] — 2026-12-30

### Added
- **Pinned sidebar** on desktop (`position: sticky; height: 100dvh`) with `overflow-x: clip` layout.
- **Right-side Smart Suggestions panel** (different-people detection + automatic standard/custom ID package detection).
- **Add & delete custom price items** synced with the Price List modal, Quick Add dropdown, and `localStorage`.
- **Per-photo template & quantity controls** for mixing multiple people on a single printable sheet.
- **Arrow Position Pad** (`↑ ↓ ← →` + center reset + step size) replacing accidental canvas dragging on touch devices.
- **Quick Print dropzone** to drop any PDF or image and print directly without saving.
- **Visual Price Editor**, **Custom Packages** builder, and **Clean Price List Modal**.
- **Core services only:** Print, Scan, Photocopy, and Laminate (removed binding, ring binding, tarpaulin, PVC ID, and `70 GSM` wording).
- **Custom themed native controls:** Thin rounded scrollbars, `−`/`+` number steppers, custom `<select>` chevrons, sliders, checkboxes, and Sun/Moon SVG theme toggle.
- **GPU-composited spring animations** with `prefers-reduced-motion` support.
- **White transparent favicon** (`app/icon.svg`) and smaller borderless header logo.

## [1.0.0] — 2026-12-28

### Added
- Initial **Photo Layout Studio** with multi-file PDF/DOCX/image/text preview modal (`pdfjs-dist`, `jszip`), on-device AI background removal (`@mediapipe/selfie_segmentation` + smart wall/chroma fallback), 2026 Philippine pricing rules, simplified thermal receipt export, undo/redo, keyboard shortcuts, and responsive Android/iOS/desktop UI.
