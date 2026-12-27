// Editable 2026 Philippine Printing Price List & Pricing Rules Configuration.
// Kept as a standalone config object so rates can be updated without changing logic.

export const DEFAULT_PRICING_CONFIG = {
  pricing_config: {
    name: 'Philippine Printing Services Price Rules',
    version: '1.0',
    effective_year: 2026,
    currency: 'PHP',
    currency_symbol: '₱',
    market: 'Philippines',
    pricing_type: 'recommended_retail',
    general_rules: {
      prices_are_per: 'unit specified for each service',
      standard_bond_paper_included: true,
      standard_bond_paper: '70 GSM',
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
        '1x1': { quantity: 8, price: 30 },
        '2x2': { quantity: 6, price: 30 },
        passport: { quantity: 6, price: 30 },
      },
      rules: {
        custom_layout_not_included: true,
        retouching_not_included: true,
      },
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
    pvc_id_card: {
      unit: 'card',
      single_sided: 50,
      double_sided: 75,
      lanyard_not_included: true,
    },
    tarpaulin: {
      unit: 'square_foot',
      standard: 30,
      minimum_order: 300,
      premium_material_requires_quote: true,
      layout_fee_not_included: true,
    },
    binding: {
      unit: 'bound_document',
      coil_binding: {
        short_60_pages: 35,
        long_60_pages: 40,
        short_100_pages: 40,
        long_100_pages: 45,
        short_120_pages: 45,
        long_120_pages: 50,
      },
      additional_pages_require_quote: true,
      hard_binding_requires_quote: true,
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
  },
};

export const CONFIG_STORAGE_KEY = 'ph_pricing_config_2026_v1';

export function cloneConfig(cfg = DEFAULT_PRICING_CONFIG) {
  return JSON.parse(JSON.stringify(cfg));
}

export function loadPricingConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return cloneConfig(DEFAULT_PRICING_CONFIG);
    const parsed = JSON.parse(raw);
    if (parsed && parsed.pricing_config) return parsed;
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
