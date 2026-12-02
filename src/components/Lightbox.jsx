import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, ChevronLeft, ChevronRight, Play, Pause, Maximize2 } from 'lucide-react';

/** Full-screen image/video viewer with keyboard control, slideshow and the browser Fullscreen API. */
export default function Lightbox({ items, index, onClose, onIndex }) {
  const [playing, setPlaying] = useState(false);
  const box = useRef(null);
  const open = index !== null && index >= 0;
  const item = open ? items[index] : null;

  const step = useCallback((d) => onIndex((i) => (i + d + items.length) % items.length), [items.length, onIndex]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    box.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose, step]);

  useEffect(() => {
    if (!open || !playing || item?.kind === 'video') return undefined;
    const t = setInterval(() => step(1), 3500);
    return () => clearInterval(t);
  }, [open, playing, item, step]);

  useEffect(() => { if (!open) setPlaying(false); }, [open]);

  return (
    <AnimatePresence>
      {open && item && (
        <motion.div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Image viewer" className="fixed inset-0 z-[100] flex flex-col bg-[#03080f]/95 text-white backdrop-blur-md"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="flex items-center justify-between gap-2 p-3 sm:p-4">
            <p className="text-sm text-blue-200">{index + 1} / {items.length}</p>
            <div className="flex gap-2">
              <button onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause slideshow' : 'Start slideshow'} className="btn btn-ghost !min-h-[40px] !w-10 !p-0 !text-white">{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
              <button onClick={() => (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen?.())} aria-label="Toggle full screen" className="btn btn-ghost !min-h-[40px] !w-10 !p-0 !text-white"><Maximize2 className="h-4 w-4" /></button>
              <button onClick={onClose} aria-label="Close viewer" className="btn btn-ghost !min-h-[40px] !w-10 !p-0 !text-white"><X className="h-5 w-5" /></button>
            </div>
          </div>
          <div className="relative flex flex-1 items-center justify-center px-2 sm:px-16">
            <button onClick={() => step(-1)} aria-label="Previous" className="btn btn-ghost absolute left-2 z-10 !h-11 !w-11 !rounded-full !p-0 !text-white sm:left-4"><ChevronLeft className="h-6 w-6" /></button>
            <AnimatePresence mode="wait">
              <motion.div key={item.id ?? index} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} className="flex max-h-full max-w-full items-center justify-center">
                {item.kind === 'video'
                  ? <video src={item.url} controls autoPlay className="max-h-[75vh] max-w-full rounded-xl" />
                  : <img src={item.url} alt={item.caption || ''} className="max-h-[75vh] max-w-full rounded-xl object-contain" />}
              </motion.div>
            </AnimatePresence>
            <button onClick={() => step(1)} aria-label="Next" className="btn btn-ghost absolute right-2 z-10 !h-11 !w-11 !rounded-full !p-0 !text-white sm:right-4"><ChevronRight className="h-6 w-6" /></button>
          </div>
          <div className="p-4 text-center">
            {item.caption && <p className="font-semibold">{item.caption}</p>}
            {item.is_placeholder ? <p className="mt-1 text-xs text-amber-300">Placeholder image — not an actual NEW LIFE COLLEGE photograph</p> : null}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
