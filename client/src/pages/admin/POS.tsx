import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Minus, Package, Plus, Receipt, Search, ShoppingCart, Trash2, Undo2 } from 'lucide-react';
import { Badge, Button, EmptyState, ErrorState, Input, Modal, PageHeader, Pagination, Select, SkeletonRows, Tabs } from '../../components/ui';
import { confirmAction } from '../../components/confirm';
import { useAuth } from '../../context/AuthContext';
import { api, assetUrl, errorMessage } from '../../lib/api';
import { useApi, useAction } from '../../lib/useApi';
import { dateTime, label, money, toDateInput } from '../../lib/format';
import type { Paged, Product } from '../../lib/types';
import { paymentMethods } from './Members';

interface Sale {
  id: string;
  totalAmount: string;
  method: string;
  status: string;
  notes?: string | null;
  createdAt: string;
  items: { id: string; quantity: number; price: string; product: Product }[];
}

function Register() {
  const products = useApi<Product[]>('/admin/products?active=true');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [method, setMethod] = useState('CASH');
  const [tendered, setTendered] = useState('');
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Sale | null>(null);

  const list = useMemo(() => products.data ?? [], [products.data]);
  const categories = useMemo(() => ['All', ...new Set(list.map((p) => p.category))], [list]);
  const shown = list.filter((p) => (category === 'All' || p.category === category) && p.name.toLowerCase().includes(search.toLowerCase()));
  const lines = Object.entries(cart)
    .map(([id, qty]) => ({ p: list.find((x) => x.id === id)!, qty }))
    .filter((l) => l.p);
  const total = lines.reduce((s, l) => s + Number(l.p.price) * l.qty, 0);
  const change = tendered ? Number(tendered) - total : 0;

  const add = (p: Product, d = 1) =>
    setCart((c) => {
      const q = Math.max(0, Math.min(p.stock, (c[p.id] ?? 0) + d));
      if ((c[p.id] ?? 0) + d > p.stock) toast.error(`Only ${p.stock} ${p.name} in stock`);
      const next = { ...c, [p.id]: q };
      if (!q) delete next[p.id];
      return next;
    });

  const checkout = async () => {
    if (!lines.length) return;
    if (method === 'CASH' && tendered && change < 0) return toast.error('Cash tendered is less than the total');
    setBusy(true);
    try {
      const { data } = await api.post<Sale>('/admin/pos/checkout', { items: lines.map((l) => ({ productId: l.p.id, quantity: l.qty })), method });
      setReceipt(data);
      setCart({});
      setTendered('');
      void products.reload();
      toast.success(`Sale completed · ${money(data.totalAmount)}`);
    } catch (err) {
      toast.error(errorMessage(err));
      void products.reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-5">
      <div className="xl:col-span-3">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
            <input className="input pl-9" placeholder="Search products" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search products" />
          </div>
          <div className="flex gap-1 overflow-x-auto">
            {categories.map((c) => (
              <button key={c} onClick={() => setCategory(c)} aria-pressed={category === c} className={`btn btn-sm ${category === c ? 'btn-primary' : 'btn-dark'}`}>
                {c}
              </button>
            ))}
          </div>
        </div>
        {products.loading && <SkeletonRows rows={4} />}
        {products.error && <ErrorState message={products.error} onRetry={products.reload} />}
        {products.data && !shown.length && <EmptyState icon={Package} title="No products">Add products in Inventory to sell them here.</EmptyState>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {shown.map((p) => {
            const out = p.stock <= 0;
            return (
              <button
                key={p.id}
                onClick={() => add(p)}
                disabled={out}
                className="card card-hover flex flex-col items-start p-4 text-left disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
              >
                {p.image && <img src={assetUrl(p.image)} alt="" loading="lazy" className="mb-2 aspect-[4/3] w-full rounded-md object-cover" />}
                <span className="text-xs text-muted">{p.category}</span>
                <span className="mt-1 line-clamp-2 font-semibold">{p.name}</span>
                <span className="mt-auto pt-3 font-display text-2xl font-extrabold text-brand-deep">{money(p.price)}</span>
                <span className={`text-xs ${p.stock <= p.lowStockThreshold ? 'text-red-700' : 'text-muted'}`}>{out ? 'Out of stock' : `${p.stock} in stock`}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="xl:col-span-2">
        <div className="card sticky top-20 p-5">
          <h2 className="mb-4 flex items-center gap-2 text-2xl font-extrabold uppercase italic">
            <ShoppingCart className="h-6 w-6 text-brand-deep" /> Cart
          </h2>
          {!lines.length && <p className="py-8 text-center text-sm text-muted">Tap products to add them.</p>}
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {lines.map(({ p, qty }) => (
              <li key={p.id} className="flex items-center gap-2 rounded-lg bg-paper-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{p.name}</p>
                  <p className="text-xs text-muted">{money(p.price)} each</p>
                </div>
                <button onClick={() => add(p, -1)} className="rounded-md bg-paper-4 p-1.5 hover:bg-fg/10" aria-label={`Remove one ${p.name}`}>
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-6 text-center font-semibold tabular-nums">{qty}</span>
                <button onClick={() => add(p, 1)} className="rounded-md bg-paper-4 p-1.5 hover:bg-fg/10" aria-label={`Add one ${p.name}`}>
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <span className="w-20 text-right text-sm font-semibold">{money(Number(p.price) * qty)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 space-y-3 border-t border-line pt-4">
            <div className="flex items-end justify-between">
              <span className="text-muted">Total</span>
              <span className="font-display text-4xl font-extrabold text-brand-deep">{money(total)}</span>
            </div>
            <Select label="Payment method" value={method} onChange={(e) => setMethod(e.target.value)}>
              {paymentMethods.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
            {method === 'CASH' && (
              <Input
                label="Cash tendered"
                type="number"
                min="0"
                step="0.01"
                value={tendered}
                onChange={(e) => setTendered(e.target.value)}
                hint={tendered ? (change >= 0 ? `Change: ${money(change)}` : `Short by ${money(-change)}`) : undefined}
              />
            )}
            <div className="flex gap-2">
              <Button variant="dark" onClick={() => setCart({})} disabled={!lines.length || busy} aria-label="Clear cart">
                <Trash2 className="h-4 w-4" />
              </Button>
              <Button className="flex-1" size="lg" loading={busy} disabled={!lines.length} onClick={checkout}>
                Charge {money(total)}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {receipt && (
        <Modal open onClose={() => setReceipt(null)} title="Sale complete" footer={<Button onClick={() => setReceipt(null)}>New sale</Button>}>
          <div className="space-y-2 text-sm">
            <p className="text-muted">
              {dateTime(receipt.createdAt)} · {label(receipt.method)} · #{receipt.id.slice(0, 8).toUpperCase()}
            </p>
            {receipt.items.map((i) => (
              <div key={i.id} className="flex justify-between">
                <span>
                  {i.quantity} × {i.product.name}
                </span>
                <span>{money(Number(i.price) * i.quantity)}</span>
              </div>
            ))}
            <div className="flex justify-between border-t border-line pt-2 font-display text-2xl font-extrabold">
              <span>Total</span>
              <span className="text-brand-deep">{money(receipt.totalAmount)}</span>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Sales() {
  const { can } = useAuth();
  const [from, setFrom] = useState(toDateInput(new Date()));
  const [to, setTo] = useState(toDateInput(new Date()));
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useApi<Paged<Sale> & { revenue: number }>(`/admin/pos/transactions?page=${page}&from=${from}&to=${to}`);
  const { busy, run } = useAction();

  const refund = (s: Sale) =>
    run(s.id, async () => {
      if (!(await confirmAction({ title: 'Refund sale?', text: `${money(s.totalAmount)} will be refunded and items returned to stock.`, confirmText: 'Refund', danger: true }))) return;
      try {
        await api.post(`/admin/pos/transactions/${s.id}/refund`);
        toast.success('Sale refunded');
        void reload();
      } catch (err) {
        toast.error(errorMessage(err));
      }
    });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Input label="From" type="date" value={from} onChange={(e) => (setFrom(e.target.value), setPage(1))} />
        <Input label="To" type="date" value={to} onChange={(e) => (setTo(e.target.value), setPage(1))} />
        {data && (
          <div className="card ml-auto px-4 py-2">
            <p className="text-xs text-muted uppercase">Revenue ({data.total} sales)</p>
            <p className="font-display text-2xl font-extrabold text-brand-deep">{money(data.revenue)}</p>
          </div>
        )}
      </div>
      {loading && <SkeletonRows rows={4} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !data.items.length && <EmptyState icon={Receipt} title="No sales in this period" />}
      {data && !!data.items.length && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Items</th>
                <th>Total</th>
                <th>Method</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.items.map((s) => (
                <tr key={s.id}>
                  <td className="whitespace-nowrap">{dateTime(s.createdAt)}</td>
                  <td className="text-muted">{s.items.map((i) => `${i.quantity}× ${i.product.name}`).join(', ')}</td>
                  <td className="font-semibold">{money(s.totalAmount)}</td>
                  <td>{label(s.method)}</td>
                  <td>
                    <Badge status={s.status} />
                  </td>
                  <td className="text-right">
                    {s.status === 'PAID' && can('payments.refund') && (
                      <Button size="sm" variant="ghost" loading={busy === s.id} onClick={() => refund(s)}>
                        <Undo2 className="h-4 w-4" /> Refund
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}
    </div>
  );
}

export default function POS() {
  const [tab, setTab] = useState<'register' | 'sales'>('register');
  return (
    <div>
      <PageHeader title="Point of Sale" subtitle="Sell drinks, supplements and merch. Stock updates automatically." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'register', label: 'Register' },
          { value: 'sales', label: 'Sales history' },
        ]}
      />
      {tab === 'register' ? <Register /> : <Sales />}
    </div>
  );
}
