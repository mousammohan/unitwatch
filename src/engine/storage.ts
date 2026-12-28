import type {
  PriceHoldEntry,
  RecipeEntry,
  SavedSnapshot,
  SkuMappingEntry,
  WorkspaceBackup,
} from './types';

const KEYS = {
  skuMap: 'unitwatch:skuMap:v1',
  priceHolds: 'unitwatch:priceHolds:v1',
  snapshots: 'unitwatch:snapshots:v1',
  recipes: 'unitwatch:recipes:v1',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadSkuMap(): SkuMappingEntry[] {
  const data = readJson<unknown>(KEYS.skuMap, []);
  return Array.isArray(data) ? (data as SkuMappingEntry[]) : [];
}

export function saveSkuMap(items: SkuMappingEntry[]): boolean {
  return writeJson(KEYS.skuMap, items);
}

export function loadPriceHolds(): PriceHoldEntry[] {
  const data = readJson<unknown>(KEYS.priceHolds, []);
  return Array.isArray(data) ? (data as PriceHoldEntry[]) : [];
}

export function savePriceHolds(items: PriceHoldEntry[]): boolean {
  return writeJson(KEYS.priceHolds, items);
}

export function loadSnapshots(): SavedSnapshot[] {
  const data = readJson<unknown>(KEYS.snapshots, []);
  return Array.isArray(data) ? (data as SavedSnapshot[]) : [];
}

export function saveSnapshots(items: SavedSnapshot[]): boolean {
  return writeJson(KEYS.snapshots, items.slice(0, 50));
}

export function loadRecipes(): RecipeEntry[] {
  const data = readJson<unknown>(KEYS.recipes, []);
  return Array.isArray(data) ? (data as RecipeEntry[]) : [];
}

export function saveRecipes(items: RecipeEntry[]): boolean {
  return writeJson(KEYS.recipes, items);
}

export function createWorkspaceBackup(
  skuMap: SkuMappingEntry[],
  priceHolds: PriceHoldEntry[],
  snapshots: SavedSnapshot[],
  recipes: RecipeEntry[] = []
): WorkspaceBackup {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    skuMap,
    priceHolds,
    snapshots,
    recipes,
  };
}

export function parseWorkspaceBackup(raw: string): WorkspaceBackup {
  const parsed = JSON.parse(raw) as Partial<WorkspaceBackup>;
  if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== 1) {
    throw new Error('Invalid UnitWatch backup file (expected schemaVersion 1).');
  }
  return {
    schemaVersion: 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    skuMap: Array.isArray(parsed.skuMap) ? parsed.skuMap : [],
    priceHolds: Array.isArray(parsed.priceHolds) ? parsed.priceHolds : [],
    snapshots: Array.isArray(parsed.snapshots) ? parsed.snapshots : [],
    recipes: Array.isArray(parsed.recipes) ? parsed.recipes : [],
  };
}
