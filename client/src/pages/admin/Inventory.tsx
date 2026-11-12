import { useRef, useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, Camera, Loader2, Package, PackagePlus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Badge, Button, EmptyState, ErrorState, Input, Modal, PageHeader, SkeletonRows, Textarea, Toggle } from '../../components/ui';
import { confirmAction } from '../../components/confirm';
import { api, assetUrl, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { money } from '../../lib/format';
import type { Product } from '../../lib/types';

function ProductForm({ product, categories, onClose, onSaved }: { product?: Product; categories: string[]; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: product?.name ?? '',
    category: product?.category ?? '',
    description: product?.description ?? '',
    price: product ? String(Number(product.price)) : '',
    stock: String(product?.stock ?? 0),
    lowStockThreshold: String(product?.lowStockThreshold ?? 5),
    isActive: product?.isActive ?? true,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.category.trim()) return setError('Name and category are required');
    if (form.price === '' || Number(form.price) < 0) return setError('Enter a valid price');
    if (!Number.isInteger(Number(form.stock)) || Number(form.stock) < 0) return setError('Stock must be a whole number');
    setBusy(true);
    try {
      if (product) await api.put(`/admin/products/${product.id}`, form);
      else await api.post('/admin/products', form);
      toast.success(product ? 'Product updated' : 'Product added');
      onSaved();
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
      title={product ? 'Edit product' : 'New product'}
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="product-form" loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <form id="product-form" onSubmit={submit} className="grid grid-cols-2 gap-4">
        {error && <p className="col-span-2 rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
        <Input label="Name *" value={form.name} onChange={set('name')} className="col-span-2" />
        <div>
          <Input label="Category *" value={form.category} onChange={set('category')} list="categories" />
          <datalist id="categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <Input label="Price (₱) *" type="number" min="0" step="0.01" value={form.price} onChange={set('price')} />
        <Input label="Stock" type="number" min="0" value={form.stock} onChange={set('stock')} />
        <Input label="Low-stock alert at" type="number" min="0" value={form.lowStockThreshold} onChange={set('lowStockThreshold')} />
        <Textarea label="Description" value={form.description} onChange={set('description')} rows={2} className="col-span-2" />
        <div className="col-span-2">
          <Toggle checked={form.isActive} onChange={(v) => setForm((f) => ({ ...f, isActive: v }))} label="Available in POS" />
        </div>
      </form>
    </Modal>
  );
}

function Restock({ product, onClose, onSaved }: { product: Product; onClose: () => void; onSaved: () => void }) {
  const [qty, setQty] = useState('');
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<'in' | 'out'>('in');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = Number(qty);
    if (!Number.isInteger(n) || n <= 0) return setError('Enter a whole number greater than 0');
    if (mode === 'out' && n > product.stock) return setError(`Only ${product.stock} in stock`);
    setBusy(true);
    try {
      await api.post(`/admin/products/${product.id}/restock`, { quantity: mode === 'in' ? n : -n, note });
      toast.success(mode === 'in' ? `Added ${n} to stock` : `Removed ${n} from stock`);
      onSaved();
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
      title="Adjust stock"
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="restock" loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <form id="restock" onSubmit={submit} className="space-y-4">
        <p>
          <strong>{product.name}</strong> · currently <strong className="text-brand-deep">{product.stock}</strong> in stock
        </p>
        {error && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
        <div className="grid grid-cols-2 gap-2">
          <Button variant={mode === 'in' ? 'primary' : 'dark'} onClick={() => setMode('in')}>
            Restock (+)
          </Button>
          <Button variant={mode === 'out' ? 'primary' : 'dark'} onClick={() => setMode('out')}>
            Remove (−)
          </Button>
        </div>
        <Input label="Quantity" type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
        <Input label="Note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={mode === 'in' ? 'Supplier delivery…' : 'Damaged, expired…'} />
      </form>
    </Modal>
  );
}

/** Thumbnail that uploads a new photo when clicked; the small × removes it. */
function ProductPhoto({ product, onChanged }: { product: Product; onChanged: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const send = async (file?: File) => {
    if (file && file.size > 3 * 1024 * 1024) return toast.error('Image must be under 3 MB');
    const fd = new FormData();
    if (file) fd.append('image', file);
    setBusy(true);
    try {
      await api.post(`/admin/products/${product.id}/image`, fd);
      toast.success(file ? 'Photo updated' : 'Photo removed');
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  };
  const remove = async () => {
    if (await confirmAction({ title: 'Remove photo?', text: product.name, confirmText: 'Remove', danger: true })) void send();
  };
  return (
    <div className="relative h-12 w-12 shrink-0">
      <button
        type="button"
        onClick={() => ref.current?.click()}
        disabled={busy}
        className="group flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg border border-line bg-paper-3"
        aria-label={product.image ? `Change photo of ${product.name}` : `Add photo to ${product.name}`}
        title={product.image ? 'Change photo' : 'Add photo'}
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted" />
        ) : product.image ? (
          <img src={assetUrl(product.image)} alt="" className="h-full w-full object-cover transition-opacity group-hover:opacity-60" />
        ) : (
          <Camera className="h-4 w-4 text-muted group-hover:text-fg" />
        )}
      </button>
      {product.image && !busy && (
        <button type="button" onClick={remove} className="absolute -top-1.5 -right-1.5 rounded-full bg-ink p-0.5 text-white hover:bg-red-600" aria-label={`Remove photo of ${product.name}`}>
          <X className="h-3 w-3" />
        </button>
      )}
      <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => send(e.target.files?.[0])} />
    </div>
  );
}

export default function Inventory() {
  const { data, loading, error, reload } = useApi<Product[]>('/admin/products');
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [restocking, setRestocking] = useState<Product | null>(null);
  const categories = [...new Set((data ?? []).map((p) => p.category))];
  const low = (data ?? []).filter((p) => p.isActive && p.stock <= p.lowStockThreshold);
  const value = (data ?? []).reduce((s, p) => s + Number(p.price) * p.stock, 0);

  const remove = async (p: Product) => {
    if (!(await confirmAction({ title: 'Delete product?', text: `${p.name}. Products with sales history are hidden instead of deleted.`, confirmText: 'Delete', danger: true }))) return;
    try {
      const { data: r } = await api.delete<{ message?: string }>(`/admin/products/${p.id}`);
      toast.success(r.message ?? 'Product deleted');
      void reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="Inventory"
        subtitle={data ? `${data.length} products · stock value ${money(value)}` : undefined}
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" /> New product
          </Button>
        }
      />
      {!!low.length && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm">
          <AlertTriangle className="h-5 w-5 shrink-0 text-red-700" />
          <p>
            <strong>Low stock:</strong> {low.map((p) => `${p.name} (${p.stock})`).join(', ')}
          </p>
        </div>
      )}
      {loading && <SkeletonRows rows={5} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !data.length && <EmptyState icon={Package} title="No products yet" action={<Button onClick={() => setEditing('new')}>Add product</Button>} />}
      {data && !!data.length && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id} className={p.isActive ? '' : 'opacity-50'}>
                  <td>
                    <div className="flex items-center gap-3">
                      <ProductPhoto product={p} onChanged={reload} />
                      <span className="font-semibold">{p.name}</span>
                    </div>
                  </td>
                  <td className="text-muted">{p.category}</td>
                  <td>{money(p.price)}</td>
                  <td>
                    <span className={p.stock <= p.lowStockThreshold ? 'font-bold text-red-700' : ''}>{p.stock}</span>
                  </td>
                  <td>{p.isActive ? p.stock <= 0 ? <Badge tone="red">Out of stock</Badge> : p.stock <= p.lowStockThreshold ? <Badge tone="amber">Low</Badge> : <Badge tone="green">In stock</Badge> : <Badge tone="gray">Hidden</Badge>}</td>
                  <td className="text-right whitespace-nowrap">
                    <Button size="sm" variant="dark" onClick={() => setRestocking(p)}>
                      <PackagePlus className="h-4 w-4" /> Stock
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => remove(p)} aria-label={`Delete ${p.name}`}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <ProductForm product={editing === 'new' ? undefined : editing} categories={categories} onClose={() => setEditing(null)} onSaved={reload} />}
      {restocking && <Restock product={restocking} onClose={() => setRestocking(null)} onSaved={reload} />}
    </div>
  );
}
