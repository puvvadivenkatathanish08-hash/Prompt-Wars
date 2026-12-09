import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { AlertCircle, ImagePlus, ShieldCheck, Trash2 } from 'lucide-react';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXT_RE = /\.(jpe?g|png|webp)$/i;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_FILES = 5;

export interface SelectedImageFile {
  id: string;
  file: File;
  previewUrl: string;
}

export function ImageUploadDropzone({
  files,
  onChange,
}: {
  files: SelectedImageFile[];
  onChange: (next: SelectedImageFile[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    return () => {
      files.forEach((f) => URL.revokeObjectURL(f.previewUrl));
    };
  }, []);

  const addFiles = (incoming: FileList | null) => {
    if (!incoming) return;
    setError(null);

    const next = [...files];
    for (const file of Array.from(incoming)) {
      if (next.length >= MAX_FILES) {
        setError(`Maximum ${MAX_FILES} images allowed per report.`);
        break;
      }
      if (!ALLOWED_TYPES.has(file.type) || !ALLOWED_EXT_RE.test(file.name)) {
        setError(`"${file.name}" rejected. Only JPG, PNG, and WebP images are allowed.`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        setError(`"${file.name}" exceeds the 5 MB file size limit.`);
        continue;
      }
      next.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }
    onChange(next);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    addFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    addFiles(e.dataTransfer.files);
  };

  const removeFile = (id: string) => {
    const target = files.find((f) => f.id === id);
    if (target) URL.revokeObjectURL(target.previewUrl);
    onChange(files.filter((f) => f.id !== id));
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${
          dragging
            ? 'border-violet-500 bg-violet-50/70 dark:bg-violet-950/30'
            : 'border-slate-300 bg-slate-50/70 hover:border-violet-400 dark:border-slate-700 dark:bg-navy-950/50 dark:hover:border-violet-600'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onChange={handleInputChange}
          className="hidden"
        />
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300">
          <ImagePlus className="h-5 w-5" />
        </div>
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          Drop up to 5 photos here, or click to browse
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          JPG, PNG, or WebP &bull; Max 5 MB per image &bull; {files.length}/{MAX_FILES} selected
        </p>
      </div>

      <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
        <ShieldCheck className="h-4 w-4 shrink-0" />
        <span>EXIF GPS &amp; device metadata are stripped automatically before storage.</span>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {files.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {files.map((item, idx) => (
            <div
              key={item.id}
              className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-navy-950"
            >
              <img
                src={item.previewUrl}
                alt={item.file.name}
                className="h-28 w-full object-cover"
              />
              {idx === 0 && (
                <span className="absolute top-1.5 left-1.5 rounded-md bg-navy-900/85 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  Primary
                </span>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  removeFile(item.id);
                }}
                aria-label={`Remove ${item.file.name}`}
                className="absolute top-1.5 right-1.5 rounded-lg bg-slate-900/75 p-1 text-white opacity-90 transition hover:bg-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <div className="truncate px-2 py-1 text-[10px] text-slate-500 dark:text-slate-400">
                {(item.file.size / 1024).toFixed(0)} KB
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
