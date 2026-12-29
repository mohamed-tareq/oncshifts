import { ChevronLeft, ChevronRight, RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getSignedPhotoUrl } from '../lib/sync';
import { formatBytes } from '../lib/dates';
import type { ReportPhoto } from '../types/clinical';

interface PhotoViewerModalProps {
  photos: ReportPhoto[];
  initialIndex: number;
  title: string;
  onClose: () => void;
}

export function PhotoViewerModal({
  photos,
  initialIndex,
  title,
  onClose,
}: PhotoViewerModalProps) {
  const [index, setIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [srcUrl, setSrcUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const photo = photos[index];

  useEffect(() => {
    setZoom(1);
    setRotation(0);
    setLoading(true);
    let revoke: string | null = null;
    let cancelled = false;

    (async () => {
      if (!photo) return;
      if (photo.local_blob) {
        const u = URL.createObjectURL(photo.local_blob);
        revoke = u;
        if (!cancelled) {
          setSrcUrl(u);
          setLoading(false);
        }
        return;
      }
      if (photo.storage_path) {
        const signed = await getSignedPhotoUrl(photo.storage_path);
        if (!cancelled) {
          setSrcUrl(signed);
          setLoading(false);
        }
        return;
      }
      if (!cancelled) {
        setSrcUrl(null);
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [photo]);

  if (!photo) return null;

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-slate-950 text-white">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{title}</div>
          <div className="text-[11px] text-slate-400">
            Page {index + 1} of {photos.length} · {formatBytes(photo.size_bytes)}
            {photo.ocr_status !== 'none' ? ` · OCR: ${photo.ocr_status}` : ''}
          </div>
        </div>
        <button
          onClick={onClose}
          className="rounded-full bg-white/10 p-2 hover:bg-white/20"
          aria-label="Close viewer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Image Canvas */}
      <div className="relative flex flex-1 items-center justify-center overflow-auto p-3">
        {loading ? (
          <div className="text-sm text-slate-400">Loading photo…</div>
        ) : srcUrl ? (
          <img
            src={srcUrl}
            alt={`Report page ${index + 1}`}
            onDoubleClick={() => setZoom((z) => (z > 1 ? 1 : 2.2))}
            style={{
              transform: `scale(${zoom}) rotate(${rotation}deg)`,
              transformOrigin: 'center center',
            }}
            className="max-h-full max-w-full rounded transition-transform duration-150 select-none"
          />
        ) : (
          <div className="rounded-xl bg-white/10 px-4 py-3 text-center text-xs text-slate-300">
            Photo unavailable offline. Connect to internet to load from private storage.
          </div>
        )}

        {photos.length > 1 && (
          <>
            <button
              disabled={index === 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 disabled:opacity-30"
              aria-label="Previous page"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              disabled={index === photos.length - 1}
              onClick={() => setIndex((i) => Math.min(photos.length - 1, i + 1))}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 disabled:opacity-30"
              aria-label="Next page"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      {/* Controls */}
      <div className="safe-pb flex items-center justify-center gap-3 border-t border-white/10 bg-slate-900/90 px-4 pt-2.5">
        <button
          onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
          className="flex items-center gap-1 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold hover:bg-white/20"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <span className="min-w-[44px] text-center font-mono text-xs">{Math.round(zoom * 100)}%</span>
        <button
          onClick={() => setZoom((z) => Math.min(4, Number((z + 0.5).toFixed(1))))}
          className="flex items-center gap-1 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold hover:bg-white/20"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <button
          onClick={() => setRotation((r) => (r + 90) % 360)}
          className="flex items-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold hover:bg-teal-600"
        >
          <RotateCw className="h-4 w-4" />
          Rotate
        </button>
      </div>
    </div>
  );
}
