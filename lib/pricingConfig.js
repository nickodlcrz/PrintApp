// Editable 2026 Philippine Printing Price List & Pricing Rules Configuration.
// Core services: Print, Scan, Photocopy, and Laminate + Custom Packages.

export const DEFAULT_PRICING_CONFIG = {
  pricing_config: {
    name: 'Philippine Printing Services Price Rules',
    version: '2.0',
    effective_year: 2026,
    currency: 'PHP',
    currency_symbol: '₱',
    market: 'Philippines',
    pricing_type: 'recommended_retail',
    receipt_footer: 'Thank you for printing with us!',
    general_rules: {
      prices_are_per: 'unit specified for each service',
      standard_bond_paper_included: true,
      standard_bond_paper: 'Bond paper (Short, A4, Long)',
      photo_paper_included: true,
      design_and_layout_fee_included: false,
      delivery_fee_included: false,
      tax_included: false,
      rounding: 'round_up_to_nearest_1_peso',
      minimum_order_fee: 0,
    },
    paper_sizes: {
      short: { name: 'Short Bond / Letter', width_inches: 8.5, height_inches: 11 },
      a4: { name: 'A4', width_mm: 210, height_mm: 297 },
      long: { name: 'Long Bond / Legal', width_inches: 8.5, height_inches: 13 },
      a3: { name: 'A3', width_mm: 297, height_mm: 420 },
    },
    document_printing: {
      unit: 'printed_side',
      black_and_white: { short: 3, a4: 3, long: 4, a3: 10 },
      colored_text: { short: 5, a4: 5, long: 6, a3: 15 },
      colored_graphics: { short: 8, a4: 8, long: 10, a3: 20 },
      full_color_high_coverage: { short: 10, a4: 12, long: 14, a3: 25 },
    },
    photocopying: {
      unit: 'copy_per_side',
      black_and_white: { short: 2, a4: 2, long: 3, a3: 7 },
      colored: { short: 5, a4: 5, long: 7, a3: 15 },
    },
    scanning: {
      unit: 'scanned_page',
      short: 10,
      a4: 10,
      long: 15,
      a3: 25,
    },
    photo_printing: {
      unit: 'printed_photo',
      paper_types: ['glossy', 'matte'],
      prices: {
        wallet_2x3: 5,
        '3r_3.5x5': 10,
        '4r_4x6': 12,
        '5r_5x7': 20,
        '6r_6x8': 40,
        a5: 45,
        a4: 35,
        a3: 60,
      },
      rules: {
        glossy_and_matte_same_price: true,
        premium_photo_paper_requires_custom_quote: true,
        custom_cutting_not_included: true,
      },
    },
    photo_id_printing: {
      unit: 'printed_package',
      packages: {
        '1x1_8': { label: '1x1 ID (8 pcs)', quantity: 8, price: 30 },
        '1x1_12': { label: '1x1 ID (12 pcs)', quantity: 12, price: 35 },
        '1x1_16': { label: '1x1 ID (16 pcs)', quantity: 16, price: 40 },
        '1x1_20': { label: '1x1 ID (20 pcs)', quantity: 20, price: 45 },
        '1x1_24': { label: '1x1 ID (24 pcs)', quantity: 24, price: 50 },
        '2x2_6': { label: '2x2 ID (6 pcs)', quantity: 6, price: 30 },
        '2x2_8': { label: '2x2 ID (8 pcs)', quantity: 8, price: 40 },
        '2x2_10': { label: '2x2 ID (10 pcs)', quantity: 10, price: 50 },
        'passport_6': { label: 'Passport ID (6 pcs)', quantity: 6, price: 30 },
        'combo_4x2_4x1': { label: '4× 2x2 + 4× 1x1', quantity: 8, price: 35 },
        'combo_4x2_8x1': { label: '4× 2x2 + 8× 1x1', quantity: 12, price: 45 },
        'combo_2xp_4x1': { label: '2× Passport + 4× 1x1', quantity: 6, price: 35 },
        'combo_4xp_4x1': { label: '4× Passport + 4× 1x1', quantity: 8, price: 45 },
      },
      rules: {
        custom_layout_not_included: true,
        retouching_not_included: true,
      },
    },
    id_photo_pricing: {
      currency: 'PHP',
      pricing_method: 'quantity_and_sheet_based',
      packages: {
        '1x1': [
          { quantity: 8, price: 30 },
          { quantity: 12, price: 35 },
          { quantity: 16, price: 40 },
          { quantity: 20, price: 45 },
          { quantity: 24, price: 50 },
        ],
        '2x2': [
          { quantity: 6, price: 30 },
          { quantity: 8, price: 40 },
          { quantity: 10, price: 50 },
        ],
        passport: [
          { quantity: 6, price: 30 },
          { quantity: 8, price: 40 },
          { quantity: 10, price: 50 },
        ],
      },
      full_sheet_pricing: {
        paper_size: 'A4',
        photo_paper: true,
        base_price: 50,
        maximum_quantity: 'Determine from actual layout capacity',
        additional_sheet: 50,
      },
      mandatory_rules: [
        'Package prices apply only to their specified quantities.',
        'Never charge the 8-piece price for unlimited pictures.',
        'Increase the price when the requested quantity increases.',
        'Calculate the required number of physical photo paper sheets.',
        'Charge 50 pesos per full A4 ID photo sheet.',
        'If the order requires multiple A4 sheets, multiply the sheet price by the number of sheets.',
        'Do not charge for a second sheet if all pictures fit on the first sheet.',
        'Charge additional design, retouching, and special editing separately.',
        'Never reduce the price below the minimum profitable selling price.',
      ],
    },
    sticker_printing: {
      unit: 'a4_sheet',
      regular_non_waterproof: 40,
      regular_waterproof: 50,
      vinyl_white_matte: 55,
      vinyl_transparent: 55,
      rules: {
        cutting_not_included: true,
        custom_die_cut_requires_quote: true,
      },
    },
    lamination: {
      unit: 'laminated_sheet',
      short: 50,
      a4: 50,
      long: 60,
    },
    bulk_discount: {
      document_printing: {
        '100_or_more_pages': 'request_bulk_quote',
      },
      photo_printing: {
        '20_to_49_prints': 0.05,
        '50_to_99_prints': 0.1,
        '100_or_more_prints': 0.15,
      },
      rules: {
        apply_discount_after_subtotal: true,
        discount_applies_to_same_order: true,
        do_not_stack_discounts: true,
      },
    },
    mixed_size_id_printing: {
      pricing_method: 'physical_sheet_based',
      currency: 'PHP',
      standard_package_pricing: {
        '1x1': { quantity: 8, price: 30 },
        '2x2': { quantity: 6, price: 30 },
      },
      custom_sheet_pricing: {
        paper_size: 'A4',
        paper_type: 'glossy_photo_paper',
        price_per_sheet: 50,
        additional_sheet_price: 50,
      },
      rules: [
        'If the customer requests multiple photo sizes on the same A4 sheet, use mixed_size_id_printing pricing.',
        'Do not calculate each photo size as a separate package.',
        'Calculate the physical layout using the actual dimensions of every requested photo.',
        'Include spacing, cutting margins, and printer printable-area limitations.',
        'Determine the minimum number of A4 sheets needed.',
        'Charge 50 pesos for each A4 sheet consumed.',
        'If all requested pictures fit on one A4 sheet, charge 50 pesos.',
        'If the pictures require two A4 sheets, charge 100 pesos.',
        'Never charge twice for the same physical sheet.',
        'Charge additional editing and special cutting fees separately when applicable.',
        'Produce only the exact quantities requested.',
      ],
      calculation: {
        formula: 'required_sheets * price_per_sheet + additional_fees',
      },
    },
    custom_packages: [],
  },
};

export const CONFIG_STORAGE_KEY = 'ph_pricing_config_2026_v4';

export function cloneConfig(cfg = DEFAULT_PRICING_CONFIG) {
  return JSON.parse(JSON.stringify(cfg));
}

export function loadPricingConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return cloneConfig(DEFAULT_PRICING_CONFIG);
    const parsed = JSON.parse(raw);
    if (parsed && parsed.pricing_config) {
      // Ensure newer keys exist if loaded from an older save
      const base = cloneConfig(DEFAULT_PRICING_CONFIG);
      base.pricing_config = {
        ...base.pricing_config,
        ...parsed.pricing_config,
        general_rules: { ...base.pricing_config.general_rules, ...(parsed.pricing_config.general_rules || {}) },
        document_printing: { ...base.pricing_config.document_printing, ...(parsed.pricing_config.document_printing || {}) },
        photocopying: { ...base.pricing_config.photocopying, ...(parsed.pricing_config.photocopying || {}) },
        scanning: { ...base.pricing_config.scanning, ...(parsed.pricing_config.scanning || {}) },
        photo_printing: {
          ...base.pricing_config.photo_printing,
          ...(parsed.pricing_config.photo_printing || {}),
          prices: { ...base.pricing_config.photo_printing.prices, ...(parsed.pricing_config.photo_printing?.prices || {}) },
        },
        photo_id_printing: {
          ...base.pricing_config.photo_id_printing,
          ...(parsed.pricing_config.photo_id_printing || {}),
          packages: { ...base.pricing_config.photo_id_printing.packages, ...(parsed.pricing_config.photo_id_printing?.packages || {}) },
        },
        id_photo_pricing: {
          ...base.pricing_config.id_photo_pricing,
          ...(parsed.pricing_config.id_photo_pricing || {}),
          packages: {
            ...base.pricing_config.id_photo_pricing.packages,
            ...(parsed.pricing_config.id_photo_pricing?.packages || {}),
          },
          full_sheet_pricing: {
            ...base.pricing_config.id_photo_pricing.full_sheet_pricing,
            ...(parsed.pricing_config.id_photo_pricing?.full_sheet_pricing || {}),
          },
        },
        sticker_printing: { ...base.pricing_config.sticker_printing, ...(parsed.pricing_config.sticker_printing || {}) },
        lamination: { ...base.pricing_config.lamination, ...(parsed.pricing_config.lamination || {}) },
        bulk_discount: {
          ...base.pricing_config.bulk_discount,
          ...(parsed.pricing_config.bulk_discount || {}),
          photo_printing: { ...base.pricing_config.bulk_discount.photo_printing, ...(parsed.pricing_config.bulk_discount?.photo_printing || {}) },
        },
        custom_packages: Array.isArray(parsed.pricing_config.custom_packages) ? parsed.pricing_config.custom_packages : [],
      };
      return base;
    }
  } catch {}
  return cloneConfig(DEFAULT_PRICING_CONFIG);
}

export function savePricingConfig(cfg) {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(cfg));
  } catch {}
}

export function resetPricingConfig() {
  const fresh = cloneConfig(DEFAULT_PRICING_CONFIG);
  savePricingConfig(fresh);
  return fresh;
}
