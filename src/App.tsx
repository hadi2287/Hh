import { useEffect, useRef, useState } from 'react';
import { Cpu, Eye, EyeOff, FileImage, Ruler } from 'lucide-react';
import { DesignDock } from './components/DesignDock';
import { FloorPlanRefModal } from './components/FloorPlanRefModal';
import { PathTracerModal } from './components/PathTracerModal';
import type { AddableItemKind } from './scene/furniture';
import {
  InteriorEngine,
  type EditableItemSummary,
  type TransformMode,
} from './scene/InteriorEngine';
import {
  CAMERA_PRESETS,
  DEFAULT_CONFIG,
  type CameraPresetId,
  type DesignConfig,
} from './types/design';

const STORAGE_KEY = 'arch-studio-plan-v1';

function loadInitialConfig(): DesignConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<DesignConfig>;
    return { ...DEFAULT_CONFIG, ...parsed };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<InteriorEngine | null>(null);

  const [config, setConfig] = useState<DesignConfig>(() => loadInitialConfig());
  const [activePreset, setActivePreset] = useState<CameraPresetId>('overview');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showRefModal, setShowRefModal] = useState(false);
  const [showPathTracer, setShowPathTracer] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [showerDoorReady, setShowerDoorReady] = useState(false);
  const [showerDoorOpen, setShowerDoorOpen] = useState(false);

  const [editMode, setEditMode] = useState(false);
  const [transformMode, setTransformMode] = useState<TransformMode>('translate');
  const [selectedItem, setSelectedItem] = useState<EditableItemSummary | null>(null);
  const [editableItems, setEditableItems] = useState<EditableItemSummary[]>([]);

  // Mount Three.js engine once in isolated ref container
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new InteriorEngine(el, config, {
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false),
      onShowerDoorReady: (ready) => setShowerDoorReady(ready),
      onShowerDoorChange: (open) => setShowerDoorOpen(open),
      onSelectionChange: (item) => {
        setSelectedItem(item);
        if (item) setEditMode(true);
      },
      onEditableListChange: (items) => setEditableItems(items),
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Intentionally run once on mount; live updates flow through engine.setConfig()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push config changes into active 3D scene & persist in localStorage
  useEffect(() => {
    engineRef.current?.setConfig(config);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota issues
    }
  }, [config]);

  // Keyboard shortcuts: H hide dock, G/R/S transform modes, Delete remove item, Escape deselect/close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if (key === 'h') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (showPathTracer) {
          setShowPathTracer(false);
        } else if (showRefModal) {
          setShowRefModal(false);
        } else if (selectedItem) {
          engineRef.current?.selectEditable(null);
        }
      } else if (editMode) {
        if (key === 'g') {
          setTransformMode('translate');
          engineRef.current?.setTransformMode('translate');
        } else if (key === 'r') {
          setTransformMode('rotate');
          engineRef.current?.setTransformMode('rotate');
        } else if (key === 's') {
          setTransformMode('scale');
          engineRef.current?.setTransformMode('scale');
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedItem?.removable) {
          e.preventDefault();
          engineRef.current?.deleteSelectedItem();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPathTracer, showRefModal, editMode, selectedItem]);

  const handlePatch = (patch: Partial<DesignConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleSelectPreset = (preset: CameraPresetId) => {
    setActivePreset(preset);
    const meta = CAMERA_PRESETS.find((p) => p.id === preset);
    if (meta) {
      setConfig((prev) => ({ ...prev, ceilingVisible: meta.ceilingDefault }));
    }
    engineRef.current?.setCameraPreset(preset);
  };

  const handleReset = () => {
    setConfig(DEFAULT_CONFIG);
    setActivePreset('overview');
    setEditMode(false);
    engineRef.current?.setEditMode(false);
    engineRef.current?.resetFurnitureTransforms();
    engineRef.current?.setCameraPreset('overview');
  };

  const handleToggleEditMode = () => {
    setEditMode((prev) => {
      const next = !prev;
      engineRef.current?.setEditMode(next);
      return next;
    });
  };

  const handleTransformModeChange = (mode: TransformMode) => {
    setTransformMode(mode);
    engineRef.current?.setTransformMode(mode);
  };

  const handleSelectEditable = (id: string | null) => {
    if (id) setEditMode(true);
    engineRef.current?.selectEditable(id);
  };

  const handleAddDecorItem = (kind: AddableItemKind) => {
    setEditMode(true);
    engineRef.current?.addDecorItem(kind);
  };

  const handleDeleteSelected = () => {
    engineRef.current?.deleteSelectedItem();
  };

  const handleResetLayout = () => {
    engineRef.current?.resetFurnitureTransforms();
  };

  const isCaptureMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('captureMode') === '1';

  return (
    <div dir="rtl" className="relative h-screen w-screen overflow-hidden bg-[#14161a]">
      {/* Isolated full-bleed WebGL container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Minimal Top Bar — solid/translucent rgba without backdrop-filter over WebGL */}
      {!isCaptureMode && (
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-4 px-4 py-3">
        <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-white/12 bg-[#16181c]/88 px-3.5 py-2 shadow-lg">
          <h1 className="whitespace-nowrap text-sm font-semibold text-[#f5f2eb]">
            طراحی سه‌بعدی منزل
          </h1>
          <span className="hidden h-3.5 w-px bg-white/15 sm:inline-block" aria-hidden="true" />
          <span className="hidden whitespace-nowrap text-[11px] text-[#c7c0b3] tabular-nums sm:inline">
            ۱۳ × ۸.۵ متر
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handlePatch({ showDimensions: !config.showDimensions })}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium shadow-lg transition-colors ${
              config.showDimensions
                ? 'border-[#d9b571] bg-[#16181c]/95 text-[#f7e7c4]'
                : 'border-white/12 bg-[#16181c]/88 text-[#ddd7cc] hover:bg-[#23262c]'
            }`}
          >
            <Ruler className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">ابعاد نقشه</span>
          </button>

          <button
            type="button"
            onClick={() => handlePatch({ ceilingVisible: !config.ceilingVisible })}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium shadow-lg transition-colors ${
              config.ceilingVisible
                ? 'border-[#d9b571] bg-[#16181c]/95 text-[#f7e7c4]'
                : 'border-white/12 bg-[#16181c]/88 text-[#ddd7cc] hover:bg-[#23262c]'
            }`}
          >
            {config.ceilingVisible ? (
              <Eye className="h-3.5 w-3.5" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {config.ceilingVisible ? 'سقف نمایش' : 'برش سقف'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowPathTracer(true)}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-400/50 bg-[#16181c]/92 px-3 py-2 text-xs font-semibold text-sky-100 shadow-lg transition-colors hover:bg-sky-500/20"
          >
            <Cpu className="h-3.5 w-3.5 text-sky-300" />
            <span>Path Tracing</span>
          </button>

          <button
            type="button"
            onClick={() => setShowRefModal(true)}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/12 bg-[#16181c]/88 px-3 py-2 text-xs font-medium text-[#ddd7cc] shadow-lg transition-colors hover:bg-[#23262c]"
          >
            <FileImage className="h-3.5 w-3.5 text-[#d9b571]" />
            <span>نقشه اصلی</span>
          </button>
        </div>
      </header>
      )}

      {/* Collapsible Bottom Control Dock */}
      {!isCaptureMode && (
      <DesignDock
        config={config}
        activePreset={activePreset}
        collapsed={dockCollapsed}
        showerDoorReady={showerDoorReady}
        showerDoorOpen={showerDoorOpen}
        editMode={editMode}
        transformMode={transformMode}
        selectedItem={selectedItem}
        editableItems={editableItems}
        onToggleShowerDoor={() => engineRef.current?.toggleShowerDoor()}
        onToggleCollapse={() => setDockCollapsed((c) => !c)}
        onChange={handlePatch}
        onSelectPreset={handleSelectPreset}
        onReset={handleReset}
        onToggleEditMode={handleToggleEditMode}
        onTransformModeChange={handleTransformModeChange}
        onSelectEditable={handleSelectEditable}
        onAddDecorItem={handleAddDecorItem}
        onDeleteSelected={handleDeleteSelected}
        onResetLayout={handleResetLayout}
      />
      )}

      {/* Original Floor Plan Comparison Modal */}
      <FloorPlanRefModal open={showRefModal} onClose={() => setShowRefModal(false)} />

      {/* Progressive WebGPUPathTracer Final Render Studio (three-gpu-pathtracer) */}
      <PathTracerModal
        open={showPathTracer}
        onClose={() => setShowPathTracer(false)}
        getSourceData={(ceilingVisible) =>
          engineRef.current?.getPathTracerExportData(ceilingVisible) ?? null
        }
      />

      {/* WebGL Context Lost Safe Overlay */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#14161a]/95 p-6 text-center">
          <div className="max-w-sm rounded-xl border border-white/15 bg-[#1b1e24] p-6">
            <h2 className="mb-2 text-sm font-semibold text-white">نمایشگر سه‌بعدی موقتاً متوقف شد</h2>
            <p className="text-xs leading-relaxed text-[#bdb7ab]">
              لطفاً چند لحظه صبر کنید یا صفحه را تازه‌سازی نمایید تا محیط سه‌بعدی مجدداً بارگذاری شود.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
