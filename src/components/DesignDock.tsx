import { useState } from 'react';
import {
  Armchair,
  Camera,
  ChevronDown,
  ChevronUp,
  DoorClosed,
  DoorOpen,
  Droplets,
  Maximize2,
  MousePointer2,
  Move,
  Palette,
  Plus,
  RotateCcw,
  RotateCw,
  Sofa,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  CABINET_COLORS,
  CABINET_STYLES,
  CAMERA_PRESETS,
  COUNTERTOP_OPTIONS,
  FAUCET_FINISHES,
  FAUCET_STYLES,
  FLOOR_FINISHES,
  KITCHEN_LAYOUTS,
  LIGHTING_MOODS,
  SOFA_COLORS,
  SOFA_STYLES,
  WALL_COLORS,
  type CameraPresetId,
  type DesignConfig,
} from '../types/design';

import type { AddableItemKind } from '../scene/furniture';
import type { EditableItemSummary, TransformMode } from '../scene/InteriorEngine';

type TabId = 'camera' | 'kitchen' | 'faucet' | 'sofa' | 'edit' | 'space';

interface DesignDockProps {
  config: DesignConfig;
  activePreset: CameraPresetId;
  collapsed: boolean;
  showerDoorReady: boolean;
  showerDoorOpen: boolean;
  editMode: boolean;
  transformMode: TransformMode;
  selectedItem: EditableItemSummary | null;
  editableItems: EditableItemSummary[];
  onToggleShowerDoor: () => void;
  onToggleCollapse: () => void;
  onChange: (patch: Partial<DesignConfig>) => void;
  onSelectPreset: (preset: CameraPresetId) => void;
  onReset: () => void;
  onToggleEditMode: () => void;
  onTransformModeChange: (mode: TransformMode) => void;
  onSelectEditable: (id: string | null) => void;
  onAddDecorItem: (kind: AddableItemKind) => void;
  onDeleteSelected: () => void;
  onResetLayout: () => void;
}

const TABS: { id: TabId; label: string; icon: typeof Camera }[] = [
  { id: 'camera', label: 'دوربین', icon: Camera },
  { id: 'kitchen', label: 'آشپزخانه و کابینت', icon: UtensilsCrossed },
  { id: 'faucet', label: 'شیرآلات', icon: Droplets },
  { id: 'sofa', label: 'مبلمان', icon: Sofa },
  { id: 'edit', label: 'چیدمان و ویرایش', icon: Armchair },
  { id: 'space', label: 'کف، دیوار و نور', icon: Palette },
];

const ADDABLE_ITEMS: { kind: AddableItemKind; label: string }[] = [
  { kind: 'armchair', label: 'صندلی تک‌نفره' },
  { kind: 'pouf', label: 'پوف چرمی' },
  { kind: 'plant', label: 'گلدان طبیعی' },
  { kind: 'side-table', label: 'میز کنارمبلی' },
  { kind: 'floor-lamp', label: 'آباژور ایستاده' },
  { kind: 'vase-cluster', label: 'گلدان دکوراتیو' },
];

const TRANSFORM_MODES: { id: TransformMode; label: string; icon: typeof Move }[] = [
  { id: 'translate', label: 'جابه‌جایی', icon: Move },
  { id: 'rotate', label: 'چرخش', icon: RotateCw },
  { id: 'scale', label: 'مقیاس', icon: Maximize2 },
];

export function DesignDock({
  config,
  activePreset,
  collapsed,
  showerDoorReady,
  showerDoorOpen,
  editMode,
  transformMode,
  selectedItem,
  editableItems,
  onToggleShowerDoor,
  onToggleCollapse,
  onChange,
  onSelectPreset,
  onReset,
  onToggleEditMode,
  onTransformModeChange,
  onSelectEditable,
  onAddDecorItem,
  onDeleteSelected,
  onResetLayout,
}: DesignDockProps) {
  const [tab, setTab] = useState<TabId>('kitchen');

  return (
    <div
      dir="rtl"
      className="pointer-events-none fixed inset-x-0 bottom-3 z-20 flex flex-col items-center px-3"
    >
      {/* Collapse / Expand toggle handle attached above dock */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        className="pointer-events-auto mb-1.5 flex items-center gap-1.5 rounded-full border border-white/15 bg-[#16181c]/92 px-3.5 py-1 text-xs font-medium text-[#e9e4db] shadow-lg transition-colors hover:bg-[#23262c] focus-visible:outline-2 focus-visible:outline-[#d9b571]"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5 text-[#d9b571]" />
            <span>نمایش کنترل‌ها</span>
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5 text-[#d9b571]" />
            <span>مخفی‌سازی پنل</span>
          </>
        )}
      </button>

      {/* Main Dock Container — zero backdrop-filter over WebGL for silky software-GL speed */}
      <div
        className={`pointer-events-auto w-full max-w-[min(980px,96vw)] overflow-hidden rounded-xl border border-white/12 bg-[#16181c]/92 shadow-2xl transition-all duration-200 ${
          collapsed ? 'pointer-events-none translate-y-[120%] opacity-0 max-h-0' : 'translate-y-0 opacity-100'
        }`}
      >
        {/* Tab Bar */}
        <div className="flex items-center justify-between border-b border-white/10 px-2.5 py-1.5">
          <div className="dock-scroll flex items-center gap-1 overflow-x-auto">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#d9b571] ${
                    active
                      ? 'bg-[#d9b571] text-[#17181b]'
                      : 'text-[#d2ccc0] hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onReset}
            title="بازنشانی تنظیمات"
            className="mr-2 flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] text-[#aba498] transition-colors hover:bg-white/8 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden sm:inline">بازنشانی</span>
          </button>
        </div>

        {/* Active Tab Controls */}
        <div className="dock-scroll overflow-x-auto px-3.5 py-2.5">
          {tab === 'camera' && (
            <div className="flex items-center gap-2">
              {CAMERA_PRESETS.map((p) => {
                const active = activePreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPreset(p.id)}
                    className={`shrink-0 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#d9b571] bg-[#d9b571]/18 text-[#f7e7c4]'
                        : 'border-white/10 bg-white/4 text-[#d9d3c8] hover:border-white/25 hover:bg-white/8'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
              {showerDoorReady && (
                <button
                  type="button"
                  onClick={onToggleShowerDoor}
                  className={`mr-1 flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                    showerDoorOpen
                      ? 'border-[#d9b571] bg-[#d9b571]/20 text-[#f7e7c4]'
                      : 'border-white/15 bg-white/6 text-[#e4dfd5] hover:bg-white/12'
                  }`}
                >
                  {showerDoorOpen ? (
                    <DoorOpen className="h-3.5 w-3.5" />
                  ) : (
                    <DoorClosed className="h-3.5 w-3.5" />
                  )}
                  <span>{showerDoorOpen ? 'بستن درب دوش' : 'باز کردن درب دوش'}</span>
                </button>
              )}
            </div>
          )}

          {tab === 'kitchen' && (
            <div className="flex flex-col gap-2.5">
              {/* Row 1: Cabinet Style + Kitchen Layout */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <div className="flex items-center gap-1.5">
                  <span className="ml-1 shrink-0 text-[11px] font-medium text-[#a9a296]">مدل کابینت:</span>
                  {CABINET_STYLES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onChange({ cabinetStyle: s.id })}
                      className={`shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs transition-colors ${
                        config.cabinetStyle === s.id
                          ? 'border-[#d9b571] bg-[#d9b571]/20 text-[#f7e7c4]'
                          : 'border-white/10 bg-white/4 text-[#d4cec3] hover:bg-white/10'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="ml-1 shrink-0 text-[11px] font-medium text-[#a9a296]">چیدمان:</span>
                  {KITCHEN_LAYOUTS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => onChange({ kitchenLayout: l.id })}
                      className={`shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs transition-colors ${
                        config.kitchenLayout === l.id
                          ? 'border-[#d9b571] bg-[#d9b571]/20 text-[#f7e7c4]'
                          : 'border-white/10 bg-white/4 text-[#d4cec3] hover:bg-white/10'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Row 2: Cabinet Color + Countertop Swatches */}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/8 pt-2">
                <div className="flex items-center gap-1.5">
                  <span className="ml-1 shrink-0 text-[11px] font-medium text-[#a9a296]">رنگ کابینت:</span>
                  {CABINET_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onChange({ cabinetColor: c.id })}
                      title={c.label}
                      className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] transition-colors ${
                        config.cabinetColor === c.id
                          ? 'border-[#d9b571] bg-white/12 text-white'
                          : 'border-white/10 bg-white/4 text-[#cdc7bc] hover:bg-white/8'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-white/25"
                        style={{ backgroundColor: c.swatch }}
                      />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="ml-1 shrink-0 text-[11px] font-medium text-[#a9a296]">صفحه سنگ:</span>
                  {COUNTERTOP_OPTIONS.map((ct) => (
                    <button
                      key={ct.id}
                      type="button"
                      onClick={() => onChange({ countertop: ct.id })}
                      title={ct.label}
                      className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] transition-colors ${
                        config.countertop === ct.id
                          ? 'border-[#d9b571] bg-white/12 text-white'
                          : 'border-white/10 bg-white/4 text-[#cdc7bc] hover:bg-white/8'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-white/25"
                        style={{ backgroundColor: ct.swatch }}
                      />
                      <span>{ct.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'faucet' && (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="ml-1 shrink-0 text-[11px] font-medium text-[#a9a296]">مدل شیرآلات:</span>
                {FAUCET_STYLES.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      onChange({ faucetStyle: f.id });
                      if (activePreset !== 'sink' && activePreset !== 'bathroom') {
                        onSelectPreset('sink');
                      }
                    }}
                    className={`shrink-0 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs transition-colors ${
                      config.faucetStyle === f.id
                        ? 'border-[#d9b571] bg-[#d9b571]/20 text-[#f7e7c4]'
                        : 'border-white/10 bg-white/4 text-[#d4cec3] hover:bg-white/10'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="ml-1 shrink-0 text-[11px] font-medium text-[#a9a296]">رنگ آبکاری:</span>
                {FAUCET_FINISHES.map((ff) => (
                  <button
                    key={ff.id}
                    type="button"
                    onClick={() => onChange({ faucetFinish: ff.id })}
                    className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
                      config.faucetFinish === ff.id
                        ? 'border-[#d9b571] bg-white/12 text-white'
                        : 'border-white/10 bg-white/4 text-[#d4cec3] hover:bg-white/8'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/30"
                      style={{ backgroundColor: ff.swatch }}
                    />
                    <span>{ff.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'sofa' && (
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="ml-1 shrink-0 text-[11px] font-medium text-[#a9a296]">مدل مبل پذیرایی:</span>
                {SOFA_STYLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onChange({ sofaStyle: s.id })}
                    className={`shrink-0 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs transition-colors ${
                      config.sofaStyle === s.id
                        ? 'border-[#d9b571] bg-[#d9b571]/20 text-[#f7e7c4]'
                        : 'border-white/10 bg-white/4 text-[#d4cec3] hover:bg-white/10'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 border-t border-white/8 pt-2">
                <span className="ml-1 shrink-0 text-[11px] font-medium text-[#a9a296]">رنگ و پارچه:</span>
                {SOFA_COLORS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => onChange({ sofaColor: sc.id })}
                    className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs transition-colors ${
                      config.sofaColor === sc.id
                        ? 'border-[#d9b571] bg-white/12 text-white'
                        : 'border-white/10 bg-white/4 text-[#d4cec3] hover:bg-white/8'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/25"
                      style={{ backgroundColor: sc.swatch }}
                    />
                    <span>{sc.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'edit' && (
            <div className="flex flex-col gap-2.5">
              {/* Row 1: Edit toggle, transform modes, selection actions */}
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleEditMode}
                    className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                      editMode
                        ? 'border-[#d9b571] bg-[#d9b571] text-[#17181b]'
                        : 'border-white/15 bg-white/6 text-[#e4dfd5] hover:bg-white/12'
                    }`}
                  >
                    <MousePointer2 className="h-3.5 w-3.5" />
                    <span>{editMode ? 'ویرایش آزاد فعال' : 'انتخاب و ویرایش آزاد'}</span>
                  </button>

                  <span className="mx-1 hidden h-4 w-px bg-white/15 sm:inline-block" aria-hidden="true" />

                  {TRANSFORM_MODES.map((m) => {
                    const Icon = m.icon;
                    const active = transformMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onTransformModeChange(m.id)}
                        className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
                          active
                            ? 'border-[#d9b571] bg-[#d9b571]/20 text-[#f7e7c4]'
                            : 'border-white/10 bg-white/4 text-[#d4cec3] hover:bg-white/10'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  {selectedItem && (
                    <>
                      <span className="rounded-md bg-white/8 px-2.5 py-1 text-[11px] font-medium text-[#f5ecd9]">
                        {selectedItem.label}
                      </span>
                      {selectedItem.removable && (
                        <button
                          type="button"
                          onClick={onDeleteSelected}
                          className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-red-400/35 bg-red-500/15 px-2.5 py-1 text-xs text-red-200 transition-colors hover:bg-red-500/25"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>حذف وسیله</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectEditable(null)}
                        title="لغو انتخاب"
                        className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-white/10 bg-white/4 px-2 py-1 text-xs text-[#cfc8bc] transition-colors hover:bg-white/10"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>لغو</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={onResetLayout}
                    className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-white/10 bg-white/4 px-2.5 py-1 text-xs text-[#d4cec3] transition-colors hover:bg-white/10"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>بازنشانی چیدمان</span>
                  </button>
                </div>
              </div>

              {/* Row 2: Quick object selector strip */}
              <div className="flex items-center gap-1.5 border-t border-white/8 pt-2">
                <span className="ml-1 shrink-0 text-[11px] font-medium text-[#a9a296]">انتخاب سریع:</span>
                <div className="dock-scroll flex items-center gap-1.5 overflow-x-auto">
                  {editableItems.map((item) => {
                    const active = selectedItem?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectEditable(item.id)}
                        className={`shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] transition-colors ${
                          active
                            ? 'border-[#d9b571] bg-[#d9b571]/22 text-[#f7e7c4]'
                            : 'border-white/10 bg-white/4 text-[#cdc7bc] hover:bg-white/10'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row 3: Add new furniture / decor items */}
              <div className="flex flex-wrap items-center gap-1.5 border-t border-white/8 pt-2">
                <span className="ml-1 shrink-0 text-[11px] font-medium text-[#a9a296]">افزودن وسیله:</span>
                {ADDABLE_ITEMS.map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => onAddDecorItem(item.kind)}
                    className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-white/12 bg-white/5 px-2.5 py-1 text-[11px] text-[#e4dfd5] transition-colors hover:border-[#d9b571]/60 hover:bg-[#d9b571]/12"
                  >
                    <Plus className="h-3 w-3 text-[#d9b571]" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'space' && (
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <div className="flex items-center gap-1.5">
                  <span className="ml-1 shrink-0 text-[11px] font-medium text-[#a9a296]">کف‌پوش:</span>
                  {FLOOR_FINISHES.map((fl) => (
                    <button
                      key={fl.id}
                      type="button"
                      onClick={() => onChange({ floorFinish: fl.id })}
                      className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs transition-colors ${
                        config.floorFinish === fl.id
                          ? 'border-[#d9b571] bg-white/12 text-white'
                          : 'border-white/10 bg-white/4 text-[#d4cec3] hover:bg-white/8'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-white/25"
                        style={{ backgroundColor: fl.swatch }}
                      />
                      <span>{fl.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/8 pt-2">
                <div className="flex items-center gap-1.5">
                  <span className="ml-1 shrink-0 text-[11px] font-medium text-[#a9a296]">رنگ دیوار:</span>
                  {WALL_COLORS.map((wc) => (
                    <button
                      key={wc.id}
                      type="button"
                      onClick={() => onChange({ wallColor: wc.id })}
                      className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs transition-colors ${
                        config.wallColor === wc.id
                          ? 'border-[#d9b571] bg-white/12 text-white'
                          : 'border-white/10 bg-white/4 text-[#d4cec3] hover:bg-white/8'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-white/25"
                        style={{ backgroundColor: wc.swatch }}
                      />
                      <span>{wc.label}</span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="ml-1 shrink-0 text-[11px] font-medium text-[#a9a296]">نورپردازی:</span>
                  {LIGHTING_MOODS.map((lm) => (
                    <button
                      key={lm.id}
                      type="button"
                      onClick={() => onChange({ lightingMood: lm.id })}
                      className={`shrink-0 whitespace-nowrap rounded-md border px-3 py-1 text-xs transition-colors ${
                        config.lightingMood === lm.id
                          ? 'border-[#d9b571] bg-[#d9b571]/20 text-[#f7e7c4]'
                          : 'border-white/10 bg-white/4 text-[#d4cec3] hover:bg-white/8'
                      }`}
                    >
                      {lm.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
