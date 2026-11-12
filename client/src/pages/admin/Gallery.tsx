import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowDown, ArrowUp, Eye, EyeOff, ExternalLink, ImagePlus, Images, Link2, Pencil, Trash2, Upload } from 'lucide-react';
import Lightbox, { thumb } from '../../components/Lightbox';
import { Badge, Button, EmptyState, ErrorState, Input, Modal, PageHeader, SkeletonRows } from '../../components/ui';
import { confirmAction } from '../../components/confirm';
import { api, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';

interface GalleryImage {
  id: string;
  url: string;
  caption?: string | null;
  category: string;
  sortOrder: number;
  isPublished: boolean;
}

const SUGGESTED = ['Facility', 'Training', 'Classes', 'Community', 'Events'];
const MAX_FILES = 12;
const MAX_BYTES = 3 * 1024 * 1024;

function CategoryInput({ value, onChange, categories }: { value: string; onChange: (v: string) => void; categories: string[] }) {
  return (
    <div>
      <Input label="Category *" value={value} onChange={(e) => onChange(e.target.value)} list="gallery-categories" maxLength={40} />
      <datalist id="gallery-categories">
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </div>
  );
}

function UploadModal({ categories, onClose, onDone }: { categories: string[]; onClose: () => void; onDone: () => void }) {
  const [mode, setMode] = useState<'file' | 'url'>('file');
  const [files, setFiles] = useState<File[]>([]);
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('Facility');
  const [caption, setCaption] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const picked = [...list].filter((f) => /^image\/(jpeg|png|webp|gif)$/.test(f.type));
    const tooBig = picked.filter((f) => f.size > MAX_BYTES);
    if (picked.length < list.length) toast.error('Only JPG, PNG, WEBP or GIF images can be added');
    if (tooBig.length) toast.error(`${tooBig.length} image(s) over 3 MB were skipped`);
    setFiles((cur) => [...cur, ...picked.filter((f) => f.size <= MAX_BYTES)].slice(0, MAX_FILES));
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    addFiles(e.dataTransfer.files);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!category.trim()) return setError('Choose a category');
    setError('');
    setBusy(true);
    try {
      if (mode === 'file') {
        if (!files.length) throw new Error('Add at least one photo');
        const fd = new FormData();
        files.forEach((f) => fd.append('images', f));
        fd.append('category', category.trim());
        if (caption.trim()) fd.append('caption', caption.trim());
        const { data } = await api.post<GalleryImage[]>('/admin/gallery', fd);
        toast.success(`${data.length} photo${data.length > 1 ? 's' : ''} added to the gallery`);
      } else {
        if (!/^https:\/\//i.test(url.trim())) throw new Error('Enter a full image URL starting with https://');
        await api.post('/admin/gallery/url', { url: url.trim(), category: category.trim(), caption: caption.trim() || null });
        toast.success('Photo added to the gallery');
      }
      onDone();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Add photos"
      size="max-w-2xl"
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="gallery-upload" loading={busy}>
            <Upload className="h-4 w-4" /> {mode === 'file' ? `Upload ${files.length || ''}`.trim() : 'Add photo'}
          </Button>
        </>
      }
    >
      <form id="gallery-upload" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <Button variant={mode === 'file' ? 'primary' : 'outline'} size="sm" onClick={() => setMode('file')}>
            <ImagePlus className="h-4 w-4" /> Upload files
          </Button>
          <Button variant={mode === 'url' ? 'primary' : 'outline'} size="sm" onClick={() => setMode('url')}>
            <Link2 className="h-4 w-4" /> From URL
          </Button>
        </div>
        {error && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}

        {mode === 'file' ? (
          <>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => input.current?.click()}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
              role="button"
              tabIndex={0}
              className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
                dragging ? 'border-brand bg-brand-soft' : 'border-paper-4 hover:border-brand hover:bg-brand-soft/50'
              }`}
            >
              <ImagePlus className="h-8 w-8 text-brand-deep" />
              <p className="font-semibold">Drop photos here or click to choose</p>
              <p className="text-xs text-muted">Up to {MAX_FILES} at a time · JPG, PNG, WEBP or GIF · max 3 MB each</p>
              <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={(e) => (addFiles(e.target.files), (e.target.value = ''))} />
            </div>
            {!!files.length && (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {files.map((f, i) => (
                  <div key={i} className="group relative aspect-square overflow-hidden rounded-lg bg-paper-3">
                    <img src={previews[i]} alt={f.name} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}
                      className="absolute top-1 right-1 rounded-full bg-ink p-1 text-white opacity-80 hover:bg-red-600 hover:opacity-100"
                      aria-label={`Remove ${f.name}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <Input label="Image URL *" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" hint="Use a direct link to an image you have the rights to use" />
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <CategoryInput value={category} onChange={setCategory} categories={categories} />
          <Input label="Caption" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={200} hint={mode === 'file' && files.length > 1 ? 'Applied to every photo in this upload' : undefined} />
        </div>
      </form>
    </Modal>
  );
}

function EditModal({ image, categories, onClose, onDone }: { image: GalleryImage; categories: string[]; onClose: () => void; onDone: () => void }) {
  const [category, setCategory] = useState(image.category);
  const [caption, setCaption] = useState(image.caption ?? '');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!category.trim()) return toast.error('Choose a category');
    setBusy(true);
    try {
      await api.put(`/admin/gallery/${image.id}`, { category: category.trim(), caption: caption.trim() || null });
      toast.success('Photo updated');
      onDone();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Edit photo"
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="gallery-edit" loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <form id="gallery-edit" onSubmit={submit} className="space-y-4">
        <img src={thumb(image.url)} alt="" className="max-h-64 w-full rounded-lg object-cover" />
        <CategoryInput value={category} onChange={setCategory} categories={categories} />
        <Input label="Caption" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={200} />
      </form>
    </Modal>
  );
}

export default function GalleryAdmin() {
  const { data, setData, loading, error, reload } = useApi<GalleryImage[]>('/admin/gallery');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<GalleryImage | null>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const [filter, setFilter] = useState('All');

  const images = data ?? [];
  const categories = useMemo(() => [...new Set([...SUGGESTED, ...images.map((g) => g.category)])], [images]);
  const used = useMemo(() => ['All', ...new Set(images.map((g) => g.category))], [images]);
  const shown = images.filter((g) => filter === 'All' || g.category === filter);
  const published = images.filter((g) => g.isPublished).length;

  const togglePublish = async (g: GalleryImage) => {
    setData((d) => d?.map((x) => (x.id === g.id ? { ...x, isPublished: !x.isPublished } : x)));
    try {
      await api.put(`/admin/gallery/${g.id}`, { isPublished: !g.isPublished });
      toast.success(g.isPublished ? 'Hidden from the website' : 'Now visible on the website');
    } catch (err) {
      toast.error(errorMessage(err));
      void reload();
    }
  };

  // Swap with the neighbour in the full list, then save the whole order.
  const move = async (g: GalleryImage, dir: -1 | 1) => {
    const i = images.findIndex((x) => x.id === g.id);
    const j = i + dir;
    if (j < 0 || j >= images.length) return;
    const next = [...images];
    [next[i], next[j]] = [next[j], next[i]];
    setData(next);
    try {
      await api.post('/admin/gallery/reorder', { ids: next.map((x) => x.id) });
    } catch (err) {
      toast.error(errorMessage(err));
      void reload();
    }
  };

  const remove = async (g: GalleryImage) => {
    if (!(await confirmAction({ title: 'Delete photo?', text: g.caption || 'This photo will be removed from the gallery.', confirmText: 'Delete', danger: true }))) return;
    try {
      await api.delete(`/admin/gallery/${g.id}`);
      setData((d) => d?.filter((x) => x.id !== g.id));
      toast.success('Photo deleted');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="Gallery"
        subtitle={data ? `${images.length} photos · ${published} visible on the website` : 'Photos shown on the public Gallery page.'}
        actions={
          <>
            <Link to="/gallery" target="_blank" className="btn btn-dark">
              <ExternalLink className="h-4 w-4" /> View gallery
            </Link>
            <Button onClick={() => setAdding(true)}>
              <ImagePlus className="h-4 w-4" /> Add photos
            </Button>
          </>
        }
      />

      {used.length > 2 && (
        <div className="mb-5 flex flex-wrap gap-2">
          {used.map((c) => (
            <button key={c} onClick={() => setFilter(c)} aria-pressed={filter === c} className={`btn btn-sm ${filter === c ? 'btn-primary' : 'btn-outline'}`}>
              {c}
            </button>
          ))}
        </div>
      )}
      {filter !== 'All' && <p className="mb-3 text-xs text-muted">Reordering moves photos within the full gallery order.</p>}

      {loading && <SkeletonRows rows={4} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !images.length && (
        <EmptyState icon={Images} title="No photos yet" action={<Button onClick={() => setAdding(true)}>Add photos</Button>}>
          Upload photos of your facility, classes and events to show them on the website.
        </EmptyState>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
        {shown.map((g) => {
          const pos = images.findIndex((x) => x.id === g.id);
          return (
            <div key={g.id} className={`card overflow-hidden ${g.isPublished ? '' : 'opacity-60'}`}>
              <button onClick={() => setPreview(shown.indexOf(g))} className="relative block aspect-[4/3] w-full overflow-hidden bg-paper-3" aria-label="Preview photo">
                <img src={thumb(g.url)} alt={g.caption ?? ''} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 hover:scale-105" />
                <span className="absolute top-2 left-2 rounded-full bg-white shadow-sm">
                  <Badge tone="gray">{g.category}</Badge>
                </span>
                {!g.isPublished && (
                  <span className="absolute top-2 right-2 rounded-full bg-white shadow-sm">
                    <Badge tone="red">Hidden</Badge>
                  </span>
                )}
              </button>
              <div className="p-3">
                <p className="truncate text-sm font-semibold" title={g.caption ?? ''}>
                  {g.caption || <span className="font-normal text-muted italic">No caption</span>}
                </p>
                <div className="mt-2 flex items-center justify-between">
                  <div className="flex">
                    <button onClick={() => move(g, -1)} disabled={pos === 0} className="rounded-md p-1.5 text-muted hover:bg-fg/5 hover:text-fg disabled:opacity-30" aria-label="Move earlier">
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button onClick={() => move(g, 1)} disabled={pos === images.length - 1} className="rounded-md p-1.5 text-muted hover:bg-fg/5 hover:text-fg disabled:opacity-30" aria-label="Move later">
                      <ArrowDown className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex">
                    <button onClick={() => togglePublish(g)} className="rounded-md p-1.5 text-muted hover:bg-fg/5 hover:text-fg" aria-label={g.isPublished ? 'Hide from website' : 'Show on website'} title={g.isPublished ? 'Hide from website' : 'Show on website'}>
                      {g.isPublished ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </button>
                    <button onClick={() => setEditing(g)} className="rounded-md p-1.5 text-muted hover:bg-fg/5 hover:text-fg" aria-label="Edit photo">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => remove(g)} className="rounded-md p-1.5 text-muted hover:bg-red-500/10 hover:text-red-700" aria-label="Delete photo">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {adding && <UploadModal categories={categories} onClose={() => setAdding(false)} onDone={reload} />}
      {editing && <EditModal image={editing} categories={categories} onClose={() => setEditing(null)} onDone={reload} />}
      {preview !== null && <Lightbox images={shown} index={preview} onIndex={setPreview} onClose={() => setPreview(null)} />}
    </div>
  );
}
