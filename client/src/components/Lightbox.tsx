import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { assetUrl } from '../lib/api';

export interface LightboxImage {
  id: string;
  url: string;
  caption?: string | null;
  category?: string;
}

/** Full-screen photo viewer: arrow keys / swipe / buttons to move, Esc or backdrop to close. */
export default function Lightbox({ images, index, onIndex, onClose }: { images: LightboxImage[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const img = images[index];
  const touchX = useRef<number | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const go = (d: number) => onIndex((index + d + images.length) % images.length);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') onIndex((index + 1) % images.length);
      else if (e.key === 'ArrowLeft') onIndex((index - 1 + images.length) % images.length);
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [index, images.length, onIndex, onClose]);

  useEffect(() => {
    closeBtn.current?.focus();
  }, []);

  // Preload neighbours so moving through the gallery feels instant.
  useEffect(() => {
    [index - 1, index + 1].forEach((i) => {
      const n = images[(i + images.length) % images.length];
      if (n) new Image().src = full(n.url);
    });
  }, [index, images]);

  if (!img) return null;

  return createPortal(
    <div
      className="anim-fade-in fixed inset-0 z-[100] flex flex-col bg-black/95"
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        touchX.current = null;
      }}
    >
      <div className="flex items-center justify-between px-4 py-3 text-white sm:px-6">
        <span className="font-display text-sm font-bold tracking-widest text-white/70 uppercase">
          {index + 1} / {images.length}
          {img.category && <span className="ml-3 text-brand">{img.category}</span>}
        </span>
        <button ref={closeBtn} onClick={onClose} className="rounded-full p-2 text-white/80 hover:bg-white/10 hover:text-white" aria-label="Close">
          <X className="h-6 w-6" />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-16" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <img key={img.id} src={full(img.url)} alt={img.caption ?? 'Gym photo'} className="anim-scale-in max-h-full max-w-full rounded-lg object-contain shadow-2xl" />
        {images.length > 1 && (
          <>
            <button onClick={() => go(-1)} className="absolute left-2 hidden rounded-full bg-white/10 p-3 text-white backdrop-blur hover:bg-brand hover:text-ink sm:block" aria-label="Previous photo">
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button onClick={() => go(1)} className="absolute right-2 hidden rounded-full bg-white/10 p-3 text-white backdrop-blur hover:bg-brand hover:text-ink sm:block" aria-label="Next photo">
              <ChevronRight className="h-6 w-6" />
            </button>
          </>
        )}
      </div>
      <div className="min-h-16 px-4 py-4 text-center text-white sm:px-6">
        {img.caption && <p className="text-lg">{img.caption}</p>}
        {images.length > 1 && <p className="mt-1 text-xs text-white/40 sm:hidden">Swipe to browse</p>}
      </div>
    </div>,
    document.body,
  );
}

/** Larger rendition for the viewer (Unsplash URLs accept a width param; uploads are served as-is). */
export const full = (url: string) => (url.includes('images.unsplash.com') ? url.replace(/([?&])w=\d+/, '$1w=1600') : assetUrl(url)!);
export const thumb = (url: string) => (url.includes('images.unsplash.com') ? url.replace(/([?&])w=\d+/, '$1w=600') : assetUrl(url)!);
