import { X } from 'lucide-react';
import { ROOM_LEGEND } from '../types/design';

interface FloorPlanRefModalProps {
  open: boolean;
  onClose: () => void;
}

export function FloorPlanRefModal({ open, onClose }: FloorPlanRefModalProps) {
  if (!open) return null;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-xl border border-white/15 bg-[#181a1f] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <div>
            <h2 className="text-sm font-semibold text-[#f5f2eb]">مقایسه با نقشه کاغذی اصلی</h2>
            <p className="text-[11px] text-[#aba496] tabular-nums">
              زیربنای کلی: ۱۳ × ۸.۵ متر · تطابق دقیق ابعادی فضاها
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="rounded-lg p-1.5 text-[#bdb7ab] transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-4 p-4 md:grid-cols-[1.5fr_1fr]">
          <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-[#0f1114]">
            <img
              src="/assets/aistudio/20261226_145037_773accd5.jpg"
              alt="نقشه کاغذی اصلی منزل"
              referrerPolicy="no-referrer"
              className="h-[125%] w-[80%] max-w-none -rotate-90 object-contain"
            />
          </div>

          <div className="flex flex-col justify-between gap-3">
            <div className="divide-y divide-white/8">
              {ROOM_LEGEND.map((item) => (
                <div key={item.name} className="flex items-center justify-between py-2 text-xs">
                  <span className="font-medium text-[#ede8de]">{item.name}</span>
                  <span className="tabular-nums text-[#d9b571]">{item.dims}</span>
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-white/10 bg-white/4 p-3 text-[11px] leading-relaxed text-[#bdb7ab]">
              تمامی دیوارها، درب‌های ورودی، حریم سرویس بهداشتی، اتاق خواب، فضای باز آشپزخانه و راهروهای اول و دوم دقیقاً منطبق با اندازه‌های ثبت‌شده روی نقشه طراحی شده‌اند.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
