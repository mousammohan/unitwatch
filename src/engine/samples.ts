import type { PriceHoldEntry, RecipeEntry, SkuMappingEntry } from './types';

export const BLANK_CSV_TEMPLATE = [
  'SKU,Barcode,Item Name,Pack Size,Cost,Currency,Selling Price,Monthly Qty',
  'ITEM-001,004123456789,Example Item,25 kg sack,50.00,USD,75.00,4',
].join('\r\n');

/**
 * 100% synthetic test fixtures designed ONLY for testing UnitWatch edge cases
 * (shrinkflation, renamed vendor SKU, barcode leading zero / 1.23E+11, price-hold breach,
 * big jump case-vs-each, fuzzy name match, and CSV formula injection).
 * Never auto-loaded on app startup.
 */
export const SYNTHETIC_PREV_CSV = [
  'Supplier Price List - SYNTHETIC TEST DATA',
  'Effective: 2026-11-01',
  'SKU,Barcode,Item Name,Pack Size,Unit Cost,Currency,Selling Price,Monthly Qty',
  'FLR-25,004123456789,Organic Bread Flour,25 kg sack,50.00,USD,79.00,8',
  'OLV-12,008765432101,Extra Virgin Olive Oil,case of 12,42.00,USD,68.00,10',
  'COF-10,007111222333,House Espresso Beans,10 x 1 kg,140.00,USD,220.00,5',
  'SUG-10,006555444333,Raw Cane Sugar,10 kg bag,22.00,USD,35.00,12',
  'MLK-06,005111999888,Barista Oat Milk,6 x 1 L,18.00,USD,30.00,20',
  'VAN-01,009998887776,Madagascar Vanilla Extract,500 ml bottle,28.00,USD,45.00,3',
  'CUP-500,001234567890,12oz Compostable Cups,box of 500,36.00,USD,58.00,6',
  'SEA-05,003332221114,Flaky Sea Salt,5 kg tub,15.00,USD,24.00,2',
  'COC-02,002223334445,Dutch Cocoa Powder,2 kg tin,32.00,USD,52.00,4',
  'OLD-99,004445556667,Seasonal Pumpkin Syrup,750 ml bottle,11.00,USD,18.00,2',
].join('\r\n');

export const SYNTHETIC_CURR_CSV = [
  'Updated Price List - SYNTHETIC TEST DATA',
  'Effective: 2026-12-15',
  'Code,UPC,Description,Pack,Price,Curr,Retail,Est Qty',
  'FLR-25,4123456789,Organic Bread Flour,20 kg bag,45.00,USD,79.00,8',
  'OLV-12,008765432101,Extra Virgin Olive Oil,10/cs,38.00,USD,68.00,10',
  'COF-10-V2,7.11E+10,House Espresso Beans,10 x 1 kg,149.00,USD,220.00,5',
  'SUG-10,006555444333,Raw Cane Sugar,10 kg bag,24.50,USD,35.00,12',
  'MLK-06,005111999888,Barista Oat Milk,6 x 1 L,17.40,USD,30.00,20',
  'VAN-01,009998887776,Madagascar Vanilla Extract,500 ml bottle,28.00,USD,45.00,3',
  'CUP-500,001234567890,12oz Compostable Cups,box of 500,72.00,USD,58.00,6',
  'SEA-05-NEW,,Flaky Sea Salt Fine,5 kg tub,16.20,USD,24.00,2',
  'COC-02,002223334445,Dutch Cocoa Powder,2 kg tin,32.00,USD,52.00,4',
  'COC-02,002223334445,Dutch Cocoa Powder Promo,2 kg tin,31.00,USD,52.00,4',
  'NEW-01,008887776665,"=SUM(1,2) Caramel Syrup",750 ml bottle,12.50,USD,22.00,3',
  'Total,,,,,463.60,,',
].join('\r\n');

export const SYNTHETIC_SKU_MAP: SkuMappingEntry[] = [
  {
    id: 'syn-map-1',
    supplier: 'Synthetic Foods Co',
    vendorSku: 'COF-10-V2',
    internalSku: 'COF-10',
    packOverride: '',
    notes: 'Supplier renamed SKU for holiday roast',
  },
];

export const SYNTHETIC_PRICE_HOLDS: PriceHoldEntry[] = [
  {
    id: 'syn-hold-1',
    supplier: 'Synthetic Foods Co',
    sku: 'SUG-10',
    agreedMaxPrice: 22.0,
    currency: 'USD',
    unit: 'pack',
    validUntil: '2027-06-30',
    notes: 'Signed 6-month cane sugar rate lock',
  },
  {
    id: 'syn-hold-2',
    supplier: 'Synthetic Foods Co',
    sku: 'VAN-01',
    agreedMaxPrice: 28.5,
    currency: 'USD',
    unit: 'pack',
    validUntil: '2027-01-15',
    notes: 'Expiring soon — renegotiate next week',
  },
];

export const SYNTHETIC_RECIPES: RecipeEntry[] = [
  {
    id: 'syn-rec-1',
    name: 'House Oat Latte (12oz)',
    menuPrice: 5.5,
    targetFoodCostPct: 22,
    monthlySold: 1200,
    ingredients: [
      { sku: 'COF-10', qty: 0.02, unit: 'kg' },
      { sku: 'MLK-06', qty: 0.24, unit: 'L' },
      { sku: 'CUP-500', qty: 1, unit: 'ea' },
    ],
  },
  {
    id: 'syn-rec-2',
    name: 'Artisan Sourdough Loaf',
    menuPrice: 8.5,
    targetFoodCostPct: 20,
    monthlySold: 600,
    ingredients: [
      { sku: 'FLR-25', qty: 0.55, unit: 'kg' },
      { sku: 'SUG-10', qty: 0.02, unit: 'kg' },
    ],
  },
  {
    id: 'syn-rec-3',
    name: 'Olive Oil Focaccia Slab',
    menuPrice: 12.0,
    targetFoodCostPct: 24,
    monthlySold: 320,
    ingredients: [
      { sku: 'FLR-25', qty: 0.45, unit: 'kg' },
      { sku: 'OLV-12', qty: 0.15, unit: 'ea' },
    ],
  },
];
