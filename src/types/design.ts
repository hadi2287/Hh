export type CabinetStyleId =
  | 'modern-flat'
  | 'neoclassical'
  | 'classic-wood'
  | 'two-tone-gloss'
  | 'fluted-oak';

export type KitchenLayoutId = 'l-shape' | 'u-shape' | 'island' | 'galley';

export type CabinetColorId =
  | 'matte-white'
  | 'warm-greige'
  | 'sage-green'
  | 'natural-oak'
  | 'dark-walnut'
  | 'charcoal'
  | 'classic-navy';

export type CountertopId =
  | 'calacatta'
  | 'white-quartz'
  | 'nero-marquina'
  | 'terrazzo'
  | 'travertine';

export type FaucetStyleId =
  | 'spring-industrial'
  | 'classic-bridge'
  | 'modern-l'
  | 'waterfall'
  | 'high-arc';

export type FaucetFinishId =
  | 'chrome'
  | 'matte-black'
  | 'brushed-gold'
  | 'brushed-nickel';

export type SofaStyleId =
  | 'modern-l'
  | 'chesterfield'
  | 'boucle-curved'
  | 'neoclassical'
  | 'scandinavian';

export type SofaColorId =
  | 'boucle-cream'
  | 'stone-gray'
  | 'emerald-velvet'
  | 'navy-velvet'
  | 'cognac-leather'
  | 'warm-linen';

export type FloorFinishId =
  | 'oak-herringbone'
  | 'calacatta-tile'
  | 'walnut-plank'
  | 'microcement'
  | 'warm-travertine';

export type WallColorId =
  | 'plaster-white'
  | 'warm-ivory'
  | 'soft-gray'
  | 'pale-sage';

export type LightingMoodId = 'daylight' | 'golden' | 'evening';

export type CameraPresetId =
  | 'overview'
  | 'topdown'
  | 'living'
  | 'kitchen'
  | 'sink'
  | 'bedroom'
  | 'bathroom'
  | 'hallway';

export interface DesignConfig {
  cabinetStyle: CabinetStyleId;
  kitchenLayout: KitchenLayoutId;
  cabinetColor: CabinetColorId;
  countertop: CountertopId;
  faucetStyle: FaucetStyleId;
  faucetFinish: FaucetFinishId;
  sofaStyle: SofaStyleId;
  sofaColor: SofaColorId;
  floorFinish: FloorFinishId;
  wallColor: WallColorId;
  lightingMood: LightingMoodId;
  showDimensions: boolean;
  ceilingVisible: boolean;
}

export const DEFAULT_CONFIG: DesignConfig = {
  cabinetStyle: 'neoclassical',
  kitchenLayout: 'u-shape',
  cabinetColor: 'warm-greige',
  countertop: 'calacatta',
  faucetStyle: 'spring-industrial',
  faucetFinish: 'brushed-gold',
  sofaStyle: 'modern-l',
  sofaColor: 'boucle-cream',
  floorFinish: 'oak-herringbone',
  wallColor: 'plaster-white',
  lightingMood: 'daylight',
  showDimensions: false,
  ceilingVisible: false,
};

// Exact floor plan constants (meters) matching the hand-drawn blueprint:
// Blueprint coords: X = 0 (left/West) -> 13.0 (right/East), Y = 0 (bottom/South) -> 8.5 (top/North)
// Mapped to Three.js world space: worldX = x - 6.5, worldZ = 4.25 - y
export const PLAN = {
  totalW: 13.0,
  totalD: 8.5,
  wallH: 2.95,
  extWallT: 0.16,
  intWallT: 0.11,
  // Horizontal breakpoints (West -> East)
  xWest: 0.0,
  xBedRight: 3.4, // اتاق width = 3.4m, پذیرایی width = 3.4m
  xBathRight: 5.0, // سرویس بهداشتی width = 1.6m (3.4 -> 5.0)
  xKitchenRight: 8.2, // آشپزخانه width = 3.2m (5.0 -> 8.2)
  xEast: 13.0, // راه رو اول length = 4.8m (8.2 -> 13.0) => 3.4 + 1.6 + 3.2 + 4.8 = 13.0m
  // Vertical breakpoints (South -> North)
  ySouth: 0.0,
  yHallTop: 1.16, // ~1.1m entrance corridor (1.16 + 4.90 + 2.44 = 8.50m)
  yBathBottom: 2.82, // 6.06 - 3.24 = 2.82m
  yMidNorth: 6.06, // 8.50 - 2.44 = 6.06m (bedroom bottom, bath & kitchen top)
  yNorth: 8.5,
} as const;

export function toWorldX(planX: number): number {
  return planX - PLAN.totalW / 2;
}

export function toWorldZ(planY: number): number {
  return PLAN.totalD / 2 - planY;
}

export interface CatalogItem<T extends string> {
  id: T;
  label: string;
  swatch?: string;
  accent?: string;
  sub?: string;
}

export const CABINET_STYLES: CatalogItem<CabinetStyleId>[] = [
  { id: 'modern-flat', label: 'مدرن فلت', sub: 'دستگیره مخفی' },
  { id: 'neoclassical', label: 'نئوکلاسیک', sub: 'قاب CNC' },
  { id: 'classic-wood', label: 'کلاسیک چوب', sub: 'تاج و ستون' },
  { id: 'two-tone-gloss', label: 'هایگلاس دو رنگ', sub: 'براق آینه‌ای' },
  { id: 'fluted-oak', label: 'چوب اسلت', sub: 'راه‌راه مینیمال' },
];

export const KITCHEN_LAYOUTS: CatalogItem<KitchenLayoutId>[] = [
  { id: 'u-shape', label: 'U + کانتر', sub: 'نیم‌جزیره و صندلی' },
  { id: 'l-shape', label: 'شکل L', sub: 'باز و جادار' },
  { id: 'island', label: 'جزیره مرکزی', sub: 'مدرن لوکس' },
  { id: 'galley', label: 'دو ردیفه', sub: 'موازی حرفه‌ای' },
];

export const CABINET_COLORS: CatalogItem<CabinetColorId>[] = [
  { id: 'matte-white', label: 'سفید مات', swatch: '#eeece6', accent: '#dcd8cf' },
  { id: 'warm-greige', label: 'کرم طوسی', swatch: '#b9b0a2', accent: '#8e8475' },
  { id: 'sage-green', label: 'سبز مریم‌گلی', swatch: '#7e8f7c', accent: '#5e6d5c' },
  { id: 'natural-oak', label: 'بلوط طبیعی', swatch: '#b89062', accent: '#8b6840' },
  { id: 'dark-walnut', label: 'گردویی تیره', swatch: '#5e4332', accent: '#3d2a1e' },
  { id: 'charcoal', label: 'ذغالی مدرن', swatch: '#3d4147', accent: '#272a2f' },
  { id: 'classic-navy', label: 'سرمه‌ای', swatch: '#2e4157', accent: '#1e2c3d' },
];

export const COUNTERTOP_OPTIONS: CatalogItem<CountertopId>[] = [
  { id: 'calacatta', label: 'مرمر کلکته', swatch: '#f2f0ec' },
  { id: 'white-quartz', label: 'کوارتز سفید', swatch: '#e8e6e1' },
  { id: 'nero-marquina', label: 'گرانیت مشکی', swatch: '#25272a' },
  { id: 'terrazzo', label: 'ترازو روشن', swatch: '#ddd9d0' },
  { id: 'travertine', label: 'تراورتن گرم', swatch: '#cbbca5' },
];

export const FAUCET_STYLES: CatalogItem<FaucetStyleId>[] = [
  { id: 'spring-industrial', label: 'فنری صنعتی', sub: 'شلنگ‌دار حرفه‌ای' },
  { id: 'classic-bridge', label: 'قو کلاسیک', sub: 'دو دسته اهرمی' },
  { id: 'modern-l', label: 'مدرن زاویه‌دار', sub: 'خطوط L صاف' },
  { id: 'waterfall', label: 'آبشاری کوتاه', sub: 'خروجی تخت' },
  { id: 'high-arc', label: 'قوسی مینیمال', sub: 'مگنتی بلند' },
];

export const FAUCET_FINISHES: CatalogItem<FaucetFinishId>[] = [
  { id: 'brushed-gold', label: 'طلایی برس', swatch: '#c9a45c' },
  { id: 'matte-black', label: 'مشکی مات', swatch: '#242527' },
  { id: 'chrome', label: 'کروم براق', swatch: '#d8dde2' },
  { id: 'brushed-nickel', label: 'استیل مات', swatch: '#a7adb3' },
];

export const SOFA_STYLES: CatalogItem<SofaStyleId>[] = [
  { id: 'modern-l', label: 'راحتی ال', sub: 'شزلوژ مدرن' },
  { id: 'chesterfield', label: 'چسترفیلد', sub: 'لمسه‌دوزی کلاسیک' },
  { id: 'boucle-curved', label: 'مدولار بوکله', sub: 'منحنی نرم' },
  { id: 'neoclassical', label: 'نئوکلاسیک', sub: 'قاب چوبی' },
  { id: 'scandinavian', label: 'اسکاندیناوی', sub: 'پایه بلوط کج' },
];

export const SOFA_COLORS: CatalogItem<SofaColorId>[] = [
  { id: 'boucle-cream', label: 'کرم بوکله', swatch: '#e5ddd0' },
  { id: 'stone-gray', label: 'طوسی سنگی', swatch: '#8b8e91' },
  { id: 'emerald-velvet', label: 'سبز زمردی', swatch: '#2f5a4a' },
  { id: 'navy-velvet', label: 'سرمه‌ای مخمل', swatch: '#283d58' },
  { id: 'cognac-leather', label: 'چرم کنیاک', swatch: '#92522d' },
  { id: 'warm-linen', label: 'کتان بژ', swatch: '#c2b098' },
];

export const FLOOR_FINISHES: CatalogItem<FloorFinishId>[] = [
  { id: 'oak-herringbone', label: 'پارکت بلوط', swatch: '#b99364' },
  { id: 'calacatta-tile', label: 'سرامیک مرمر', swatch: '#eae7e1' },
  { id: 'walnut-plank', label: 'پارکت گردویی', swatch: '#6d4c36' },
  { id: 'microcement', label: 'میکروسمنت', swatch: '#a7a49e' },
  { id: 'warm-travertine', label: 'سنگ تراورتن', swatch: '#cbb79a' },
];

export const WALL_COLORS: CatalogItem<WallColorId>[] = [
  { id: 'plaster-white', label: 'سفید گچی', swatch: '#f0ece4' },
  { id: 'warm-ivory', label: 'کرم عاجی', swatch: '#e8decb' },
  { id: 'soft-gray', label: 'طوسی روشن', swatch: '#d5d6d4' },
  { id: 'pale-sage', label: 'سبز ملایم', swatch: '#d1d8ce' },
];

export const LIGHTING_MOODS: CatalogItem<LightingMoodId>[] = [
  { id: 'daylight', label: 'روز روشن' },
  { id: 'golden', label: 'عصر طلایی' },
  { id: 'evening', label: 'شب دنج' },
];

export const CAMERA_PRESETS: {
  id: CameraPresetId;
  label: string;
  ceilingDefault: boolean;
}[] = [
  { id: 'overview', label: 'نمای کلی', ceilingDefault: false },
  { id: 'topdown', label: 'پلان بالا', ceilingDefault: false },
  { id: 'living', label: 'پذیرایی', ceilingDefault: true },
  { id: 'kitchen', label: 'آشپزخانه', ceilingDefault: true },
  { id: 'sink', label: 'شیرآلات و سینک', ceilingDefault: true },
  { id: 'bedroom', label: 'اتاق خواب', ceilingDefault: true },
  { id: 'bathroom', label: 'سرویس بهداشتی', ceilingDefault: true },
  { id: 'hallway', label: 'راهرو ورودی', ceilingDefault: true },
];

export const ROOM_LEGEND = [
  { name: 'پذیرایی', dims: '۳.۴ × ۶.۰۶ متر' },
  { name: 'اتاق خواب', dims: '۳.۴ × ۲.۴۴ متر' },
  { name: 'سرویس بهداشتی', dims: '۱.۶ × ۳.۲۴ متر' },
  { name: 'آشپزخانه', dims: '۳.۲ × ۴.۹ متر' },
  { name: 'راه رو دوم', dims: '۴.۸ × ۲.۸۲ متر' },
  { name: 'راه رو اول', dims: '۴.۸ × ۱.۱ متر' },
];
