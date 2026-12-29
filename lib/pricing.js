// 2026 Philippine Printing Services Pricing Engine
// Core services: Print, Scan, Photocopy, and Laminate + Custom Packages.
import { DEFAULT_PRICING_CONFIG } from './pricingConfig.js';

export const TIER_NAMES = ['B&W', 'Colored Text', 'Colored Graphics', 'Full Color'];
export const TIER_LONG = ['Black & white', 'Colored text', 'Colored graphics', 'Full color (high coverage)'];

export const KIND_LABELS = {
  document: 'Document print (Bond paper)',
  photocopy: 'Photocopy (Xerox)',
  scan: 'Scan (digital copy)',
  photo: 'Photo paper (glossy/matte)',
  sticker_regular: 'Sticker A4 (regular)',
  sticker_waterproof: 'Sticker A4 (waterproof)',
  sticker_vinyl_matte: 'Sticker A4 (vinyl matte)',
  sticker_vinyl_clear: 'Sticker A4 (vinyl transparent)',
  lamination: 'Lamination',
};

export const PAPER_SIZE_LABELS = {
  short: 'Bond paper Short (8.5×11")',
  a4: 'Bond paper A4 (210×297 mm)',
  long: 'Bond paper Long (8.5×13")',
  a3: 'A3 (297×420 mm)',
};

export function roundPriceByConfig(val, mode = 'round_up_to_nearest_1_peso') {
  if (mode === 'round_up_to_nearest_1_peso') return Math.ceil(val - 1e-9);
  if (mode === 'nearest_0.50') return Math.round(val * 2) / 2;
  return Math.round(val * 100) / 100;
}

// Detects canonical document paper size key (short, a4, long, a3) from inch dimensions.
export function detectPaperSizeKey(wIn = 8.27, hIn = 11.69) {
  const shortSide = Math.min(wIn, hIn);
  const longSide = Math.max(wIn, hIn);
  if (longSide >= 15.5 || shortSide >= 11) return 'a3';
  if (longSide >= 12.4) return 'long';
  if (shortSide >= 8.38 && longSide <= 11.2) return 'short';
  return 'a4';
}

// Detects canonical photo paper key matching pricing_config.photo_printing.prices.
export function detectPhotoSizeKey(wIn = 8.27, hIn = 11.69) {
  const shortSide = Math.min(wIn, hIn);
  const longSide = Math.max(wIn, hIn);
  const area = shortSide * longSide;
  if (area <= 8.5) return { key: 'wallet_2x3', label: 'Wallet (2×3")' };
  if (area <= 19.5) return { key: '3r_3.5x5', label: '3R (3.5×5")' };
  if (area <= 27) return { key: '4r_4x6', label: '4R (4×6")' };
  if (area <= 38) return { key: '5r_5x7', label: '5R (5×7")' };
  if (area <= 52) return { key: '6r_6x8', label: '6R (6×8")' };
  if (area <= 72) return { key: 'a5', label: 'A5' };
  if (area <= 115) return { key: 'a4', label: 'A4' };
  return { key: 'a3', label: 'A3' };
}

// Prices one physical printed page/side strictly according to the 2026 PH rules.
export function priceSinglePage(page, docOpts, cfg = DEFAULT_PRICING_CONFIG) {
  const pc = cfg.pricing_config;
  const roundMode = pc.general_rules?.rounding || 'round_up_to_nearest_1_peso';
  const kind = docOpts.kind || 'document';
  const colorMode = docOpts.colorMode || 'auto';
  const effectiveTier =
    colorMode === 'bw' ? 0
    : colorMode === 'light' ? 1
    : colorMode === 'moderate' ? 2
    : colorMode === 'heavy' ? 3
    : (page.tier ?? 0);

  const paperKey = detectPaperSizeKey(page.w, page.h);
  let unitPrice = 0;
  let serviceDesc = '';
  let simpleReason = '';

  if (kind === 'photo') {
    const info = detectPhotoSizeKey(page.w, page.h);
    unitPrice = pc.photo_printing.prices[info.key] ?? pc.photo_printing.prices.a4;
    serviceDesc = `Photo paper (${info.label})`;
    simpleReason = docOpts.isLayout
      ? `1 ${info.label} photo sheet (all photos on sheet included)`
      : `Photo print · ${info.label} (glossy/matte)`;
  } else if (kind === 'scan') {
    unitPrice = pc.scanning?.[paperKey] ?? pc.scanning?.a4 ?? 10;
    serviceDesc = `Scan (${paperKey.toUpperCase()})`;
    simpleReason = `Digital scan · Bond paper ${paperKey.toUpperCase()} size`;
  } else if (kind === 'sticker_regular') {
    unitPrice = pc.sticker_printing.regular_non_waterproof;
    serviceDesc = 'Sticker A4 (regular)';
    simpleReason = 'Per A4 sticker sheet (cutting not included)';
  } else if (kind === 'sticker_waterproof') {
    unitPrice = pc.sticker_printing.regular_waterproof;
    serviceDesc = 'Sticker A4 (waterproof)';
    simpleReason = 'Per A4 sticker sheet (cutting not included)';
  } else if (kind === 'sticker_vinyl_matte') {
    unitPrice = pc.sticker_printing.vinyl_white_matte;
    serviceDesc = 'Sticker A4 (vinyl matte)';
    simpleReason = 'Per A4 vinyl sheet (cutting not included)';
  } else if (kind === 'sticker_vinyl_clear') {
    unitPrice = pc.sticker_printing.vinyl_transparent;
    serviceDesc = 'Sticker A4 (vinyl transparent)';
    simpleReason = 'Per A4 vinyl sheet (cutting not included)';
  } else if (kind === 'lamination') {
    const lamKey = paperKey === 'long' ? 'long' : paperKey === 'short' ? 'short' : 'a4';
    unitPrice = pc.lamination[lamKey] ?? pc.lamination.a4;
    serviceDesc = `Lamination (${lamKey.toUpperCase()})`;
    simpleReason = paperKey === 'a3' ? 'A3 lamination requires custom quote (A4 shown)' : `Per laminated ${lamKey.toUpperCase()} sheet`;
  } else if (kind === 'photocopy') {
    const isColor = effectiveTier > 0;
    const tbl = isColor ? pc.photocopying.colored : pc.photocopying.black_and_white;
    unitPrice = tbl[paperKey] ?? tbl.a4;
    serviceDesc = `Photocopy ${isColor ? 'Colored' : 'B&W'} (${paperKey.toUpperCase()})`;
    simpleReason = `${isColor ? 'Colored' : 'B&W'} copy · ${paperKey.toUpperCase()} · per side`;
  } else {
    const tierKeys = ['black_and_white', 'colored_text', 'colored_graphics', 'full_color_high_coverage'];
    const tierKey = tierKeys[effectiveTier] || 'black_and_white';
    const tbl = pc.document_printing[tierKey];
    unitPrice = tbl[paperKey] ?? tbl.a4;
    serviceDesc = `Doc print ${TIER_NAMES[effectiveTier]} (${paperKey.toUpperCase()})`;
    simpleReason = `${TIER_LONG[effectiveTier]} · ${paperKey.toUpperCase()} (${(page.colorPct || 0).toFixed(1)}% color)`;
  }

  return {
    unitPrice: roundPriceByConfig(unitPrice, roundMode),
    tier: effectiveTier,
    paperKey,
    serviceDesc,
    simpleReason,
  };
}

// Quantity & sheet-based ID photo pricing engine (enforces new id_photo_pricing rules).
export function priceIdPhotoQty(tplName = '', qty = 0, sheetCount = 1, cfg = DEFAULT_PRICING_CONFIG) {
  const idCfg = cfg.pricing_config?.id_photo_pricing || DEFAULT_PRICING_CONFIG.pricing_config.id_photo_pricing;
  const baseSheet = Number(idCfg.full_sheet_pricing?.base_price ?? 50);
  const addSheet = Number(idCfg.full_sheet_pricing?.additional_sheet ?? baseSheet);
  const sheets = Math.max(1, Math.floor(sheetCount || 1));
  const fullSheetPrice = sheets === 1 ? baseSheet : baseSheet + (sheets - 1) * addSheet;
  const name = String(tplName || '').toLowerCase();

  // Fill-page / full sheet (qty = 0 or unset)
  if (!qty || qty <= 0) {
    return {
      price: fullSheetPrice,
      label: `${sheets} full A4 ID sheet${sheets > 1 ? 's' : ''}`,
      isFullSheet: true,
    };
  }

  // Match 1x1 or 2x2 tiered package tables
  const sizeKey = name.includes('1x1') ? '1x1' : name.includes('2x2') ? '2x2' : name.includes('passport') ? 'passport' : null;
  if (sizeKey && Array.isArray(idCfg.packages?.[sizeKey])) {
    const tiers = [...idCfg.packages[sizeKey]].sort((a, b) => a.quantity - b.quantity);
    // The editable "Passport 6 pcs" rate drives the first passport tier
    const p6 = cfg.pricing_config?.photo_id_printing?.packages?.passport_6?.price;
    if (sizeKey === 'passport' && p6 != null && tiers[0]?.quantity === 6) tiers[0] = { quantity: 6, price: p6 };
    const match = tiers.find((t) => qty <= t.quantity);
    if (match) {
      return {
        // A package never costs more than printing the full sheet(s)
        price: Math.min(Number(match.price), fullSheetPrice),
        label: `${sizeKey} ID (${qty} pcs${match.quantity !== qty ? ` → ${match.quantity}-pc tier` : ''})`,
        tierQty: match.quantity,
        isFullSheet: false,
      };
    }
    // Above the largest package: keep adding that size's last price step
    // (1x1: +₱5 per 4 pcs, 2x2 and passport: +₱10 per 2 pcs)
    const top = tiers[tiers.length - 1];
    const prev = tiers[tiers.length - 2];
    if (top) {
      const stepQty = prev ? top.quantity - prev.quantity : top.quantity;
      const stepPrice = prev ? top.price - prev.price : Number(top.price);
      return {
        price: Number(top.price) + Math.ceil((qty - top.quantity) / stepQty) * stepPrice,
        label: `${sizeKey} ID (${qty} pcs)`,
        isFullSheet: false,
      };
    }
  }

  return {
    price: fullSheetPrice,
    label: `${tplName || 'ID photo'} (${qty} pcs, ${sheets} A4 sheet${sheets > 1 ? 's' : ''})`,
    isFullSheet: true,
  };
}

// Mixed-size ID printing: required_sheets * price_per_sheet + additional_fees.
// Never charges each photo size as a separate package or double-charges a physical sheet.
export function priceMixedSizeIdSheets(requiredSheets = 1, additionalFees = 0, cfg = DEFAULT_PRICING_CONFIG) {
  const mix = cfg.pricing_config?.mixed_size_id_printing || DEFAULT_PRICING_CONFIG.pricing_config.mixed_size_id_printing;
  const perSheet = Number(mix?.custom_sheet_pricing?.price_per_sheet ?? 50);
  const addSheet = Number(mix?.custom_sheet_pricing?.additional_sheet_price ?? perSheet);
  const sheets = Math.max(1, Math.floor(requiredSheets || 1));
  const fees = Math.max(0, Number(additionalFees || 0));
  const sheetTotal = sheets === 1 ? perSheet : perSheet + (sheets - 1) * addSheet;
  const total = sheetTotal + fees;
  return {
    sheets,
    pricePerSheet: perSheet,
    additionalFees: fees,
    total,
    label: `Mixed-size ID sheet (${sheets} A4 sheet${sheets > 1 ? 's' : ''})`,
  };
}

// Calculates combined estimate across Documents, Photo Layouts, and Extra Services.
export function calculateEstimate(docItems, extraServices = [], cfg = DEFAULT_PRICING_CONFIG) {
  const pc = cfg.pricing_config;
  const roundMode = pc.general_rules?.rounding || 'round_up_to_nearest_1_peso';

  let subtotal = 0;
  let totalDocSides = 0;
  let totalPhotoPrints = 0;
  let totalPrintedSheets = 0;
  let totalUniquePages = 0;
  let colorSum = 0;
  const tierCounts = [0, 0, 0, 0];

  const items = docItems.map((doc) => {
    const copies = Math.max(1, Math.floor(doc.copies || 1));
    const pageResults = doc.pages.map((pg) => {
      const pr = priceSinglePage(pg, doc, cfg);
      tierCounts[pr.tier]++;
      colorSum += pg.colorPct || 0;
      return { pageNumber: pg.pageNumber, colorPct: pg.colorPct || 0, ...pr };
    });

    const perSet = roundPriceByConfig(
      pageResults.reduce((s, p) => s + p.unitPrice, 0),
      roundMode
    );
    const itemSubtotal = roundPriceByConfig(perSet * copies, roundMode);

    const isDuplex = !!doc.duplex && doc.pages.length > 1 && (doc.kind === 'document' || doc.kind === 'photocopy');
    const printedSides = doc.pages.length * copies;
    const physicalSheets = (isDuplex ? Math.ceil(doc.pages.length / 2) : doc.pages.length) * copies;

    if (doc.kind === 'photo') totalPhotoPrints += printedSides;
    if (doc.kind === 'document') totalDocSides += printedSides;

    subtotal += itemSubtotal;
    totalPrintedSheets += physicalSheets;
    totalUniquePages += doc.pages.length;

    const docTiers = [0, 0, 0, 0];
    pageResults.forEach((r) => docTiers[r.tier]++);
    const tierSummary = docTiers
      .map((c, i) => (c ? `${c} ${TIER_NAMES[i]}` : ''))
      .filter(Boolean)
      .join(', ');

    return {
      id: doc.id,
      name: doc.name,
      kind: doc.kind,
      kindLabel: KIND_LABELS[doc.kind] || doc.kind,
      copies,
      duplex: isDuplex,
      pageCount: doc.pages.length,
      printedSides,
      physicalSheets,
      perSet,
      itemTotal: itemSubtotal,
      avgColorPct: doc.pages.length ? doc.pages.reduce((s, p) => s + (p.colorPct || 0), 0) / doc.pages.length : 0,
      tierSummary,
      pageResults,
      isLayout: !!doc.isLayout,
    };
  });

  // Extra printing services (ID packages, Scan, Lamination, Custom Packages)
  const serviceResults = extraServices.map((svc) => {
    const qty = Math.max(1, Number(svc.qty || 1));
    const unitPrice = Number(svc.unitPrice || 0);
    const itemTotal = roundPriceByConfig(unitPrice * qty, roundMode);
    subtotal += itemTotal;
    return { ...svc, qty, unitPrice, itemTotal, note: svc.note || '' };
  });

  // Bulk discount rules (non-stacking, applied after subtotal).
  let discountRate = 0;
  let discountLabel = '';
  const photoBulk = pc.bulk_discount?.photo_printing || {};
  if (totalPhotoPrints >= 100) {
    discountRate = photoBulk['100_or_more_prints'] ?? 0.15;
    discountLabel = 'Photo bulk discount (100+ prints)';
  } else if (totalPhotoPrints >= 50) {
    discountRate = photoBulk['50_to_99_prints'] ?? 0.1;
    discountLabel = 'Photo bulk discount (50–99 prints)';
  } else if (totalPhotoPrints >= 20) {
    discountRate = photoBulk['20_to_49_prints'] ?? 0.05;
    discountLabel = 'Photo bulk discount (20–49 prints)';
  }

  const photoSubtotal = items
    .filter((it) => it.kind === 'photo')
    .reduce((s, it) => s + it.itemTotal, 0);
  let discountAmount = discountRate > 0 ? Math.floor(photoSubtotal * discountRate) : 0;
  // Ordering more must not cost less than the largest order in the tier below
  if (discountAmount > 0) {
    const [min, prevRate] = totalPhotoPrints >= 100
      ? [100, photoBulk['50_to_99_prints'] ?? 0.1]
      : totalPhotoPrints >= 50
        ? [50, photoBulk['20_to_49_prints'] ?? 0.05]
        : [20, 0];
    const floor = (photoSubtotal / totalPhotoPrints) * (min - 1) * (1 - prevRate);
    discountAmount = Math.max(0, Math.min(discountAmount, Math.floor(photoSubtotal - floor)));
  }
  const bulkQuoteNeeded = totalDocSides >= 100;

  const grandTotal = Math.max(0, roundPriceByConfig(subtotal - discountAmount, roundMode));

  return {
    items,
    serviceResults,
    totalFiles: items.length + serviceResults.length,
    totalUniquePages,
    totalPrintedSheets,
    totalDocSides,
    totalPhotoPrints,
    avgColorPct: totalUniquePages ? colorSum / totalUniquePages : 0,
    tierCounts,
    subtotalBeforeBulk: subtotal,
    bulkApplied: discountAmount > 0,
    discountRate,
    discountLabel,
    discountAmount,
    bulkQuoteNeeded,
    grandTotal,
  };
}

// Simple thermal receipt displaying service, qty, unit price, subtotal, discount, final total in ₱.
export function formatSimpleReceipt(estimate, shopName = 'Print Shop', cfg = DEFAULT_PRICING_CONFIG) {
  const W = 38;
  const line = '-'.repeat(W);
  const doubleLine = '='.repeat(W);
  const cur = 'P';
  const row = (left, right) => {
    const r = String(right);
    const maxL = Math.max(1, W - r.length - 1);
    return String(left).slice(0, maxL).padEnd(W - r.length) + r;
  };
  const mid = (s) => {
    const str = String(s || '').slice(0, W);
    const pad = Math.max(0, (W - str.length) >> 1);
    return ' '.repeat(pad) + str;
  };

  const footer = cfg.pricing_config?.receipt_footer || 'Thank you for printing with us!';
  const out = [
    mid(shopName || 'Print Shop'),
    mid(`PRINT ESTIMATE (${cfg.pricing_config?.effective_year || 2026})`),
    mid(new Date().toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })),
    doubleLine,
  ];

  let idx = 0;
  estimate.items.forEach((item) => {
    idx++;
    out.push(row(`${idx}. ${item.name}`, `${cur}${item.itemTotal.toFixed(2)}`));
    const qtyLabel = item.copies === 1
      ? `${item.pageCount} pg`
      : `${item.pageCount} pg x ${item.copies} (${item.printedSides} sides)`;
    out.push(`   ${item.kindLabel}`);
    out.push(`   ${qtyLabel} | ${cur}${item.perSet.toFixed(2)}/set`);
    if (item.duplex) {
      out.push(`   Double-sided (${item.physicalSheets} paper sheets)`);
    }
    if (item.kind !== 'photo' && item.kind !== 'scan' && item.tierSummary) {
      out.push(`   ${item.tierSummary}`);
    }
  });

  estimate.serviceResults.forEach((svc) => {
    idx++;
    out.push(row(`${idx}. ${svc.label}`, `${cur}${svc.itemTotal.toFixed(2)}`));
    out.push(`   ${svc.qty} ${svc.unit} x ${cur}${svc.unitPrice.toFixed(2)}`);
    if (svc.note) out.push(`   ${svc.note}`);
  });

  out.push(line);
  out.push(row('Subtotal', `${cur}${estimate.subtotalBeforeBulk.toFixed(2)}`));
  if (estimate.bulkApplied) {
    out.push(row(`Photo disc (-${Math.round(estimate.discountRate * 100)}%)`, `-${cur}${estimate.discountAmount.toFixed(2)}`));
  }
  if (estimate.bulkQuoteNeeded) {
    out.push(mid('* 100+ doc pgs: ask for bulk quote'));
  }
  out.push(doubleLine);
  out.push(row('FINAL TOTAL', `PHP ${estimate.grandTotal.toFixed(2)}`));
  out.push(doubleLine);
  out.push(mid(footer));

  return out.join('\n');
}
