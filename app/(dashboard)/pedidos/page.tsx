'use client'
import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase'

interface Order {
  id: string
  order_number: string
  pdv_name: string | null
  client_name: string | null
  created_by_name: string
  status: string
  payment_method: string | null
  payment_term: string | null
  subtotal: number
  discount: number
  total: number
  notes: string | null
  delivery_date: string | null
  created_at: string
  item_count?: number
}

interface OrderItem {
  id: string
  product_id: string
  product_name: string
  product_sku: string | null
  qty: number
  unit_price: number
  discount_pct: number
  total: number
  unit: string
}

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  draft:      { label: 'Rascunho',    color: 'bg-gray-100 text-gray-600' },
  confirmed:  { label: 'Confirmado',  color: 'bg-blue-100 text-blue-700' },
  processing: { label: 'Em preparo',  color: 'bg-yellow-100 text-yellow-700' },
  delivered:  { label: 'Entregue',    color: 'bg-green-100 text-green-700' },
  cancelled:  { label: 'Cancelado',   color: 'bg-red-100 text-red-600' },
}

const PAYMENT_METHODS = ['Dinheiro', 'PIX', 'Boleto', 'Cartão', 'Prazo', 'Cheque']

export default function PedidosPage() {
  const supabase = createClient()
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [pdvs, setPdvs] = useState<{ id: string; name: string }[]>([])
  const [clients, setClients] = useState<{ id: string; name: string }[]>([])
  const [products, setProducts] = useState<{ id: string; name: string; sku: string | null; unit: string; price_trade: number | null }[]>([])
  const [form, setForm] = useState({ pdv_id: '', client_id: '', payment_method: '', payment_term: '', delivery_date: '', notes: '' })
  const [items, setItems] = useState<{ product_id: string; qty: number; unit_price: number; discount_pct: number }[]>([])
  const [saving, setSaving] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [orderItems, setOrderItems] = useState<OrderItem[]>([])
  const [loadingItems, setLoadingItems] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    let q = supabase.from('orders')
      .select('id, order_number, status, payment_method, payment_term, subtotal, discount, total, notes, delivery_date, created_at, pdvs(name), clients(name), profiles(full_name), order_items(count)')
      .order('created_at', { ascending: false })
      .limit(50)
    if (filterStatus) q = q.eq('status', filterStatus)
    const { data } = await q
    setOrders((data ?? []).map((o: any) => ({
      id: o.id, order_number: o.order_number, pdv_name: o.pdvs?.name ?? null, client_name: o.clients?.name ?? null,
      created_by_name: o.profiles?.full_name ?? '—', status: o.status,
      payment_method: o.payment_method, payment_term: o.payment_term,
      subtotal: o.subtotal, discount: o.discount, total: o.total, notes: o.notes,
      delivery_date: o.delivery_date, created_at: o.created_at, item_count: o.order_items?.[0]?.count ?? 0,
    })))
    setLoading(false)
  }, [filterStatus])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    supabase.from('pdvs').select('id, name').eq('active', true).order('name').then(({ data }) => setPdvs(data ?? []))
    supabase.from('clients').select('id, name').eq('active', true).order('name').then(({ data }) => setClients(data ?? []))
    supabase.from('products').select('id, name, sku, unit, price_trade').eq('active', true).order('name').then(({ data }) => setProducts(data ?? []))
  }, [])

  async function loadOrderItems(orderId: string) {
    setLoadingItems(true)
    const { data } = await supabase.from('order_items')
      .select('id, qty, unit_price, discount_pct, total, product_id, products(name, sku, unit)')
      .eq('order_id', orderId)
    setOrderItems((data ?? []).map((i: any) => ({
      id: i.id, product_id: i.product_id, product_name: i.products?.name ?? '—',
      product_sku: i.products?.sku ?? null, qty: i.qty, unit_price: i.unit_price,
      discount_pct: i.discount_pct, total: i.total, unit: i.products?.unit ?? 'un',
    })))
    setLoadingItems(false)
  }

  function addItem() {
    setItems(prev => [...prev, { product_id: '', qty: 1, unit_price: 0, discount_pct: 0 }])
  }
  function removeItem(idx: number) {
    setItems(prev => prev.filter((_, i) => i !== idx))
  }
  function updateItem(idx: number, field: string, value: string | number) {
    setItems(prev => prev.map((item, i) => {
      if (i !== idx) return item
      const updated = { ...item, [field]: value }
      // Auto-fill price when product is selected
      if (field === 'product_id') {
        const p = products.find(p => p.id === value)
        if (p?.price_trade) updated.unit_price = p.price_trade
      }
      return updated
    }))
  }

  const itemsTotal = items.reduce((acc, item) => {
    return acc + (item.qty * item.unit_price * (1 - item.discount_pct / 100))
  }, 0)

  async function createOrder() {
    if (!form.pdv_id && !form.client_id) return
    setSaving(true)
    const { data: user } = await supabase.auth.getUser()
    const { data: order } = await supabase.from('orders').insert({
      pdv_id: form.pdv_id || null, client_id: form.client_id || null,
      created_by: user.user!.id, status: 'draft',
      payment_method: form.payment_method || null, payment_term: form.payment_term || null,
      delivery_date: form.delivery_date || null, notes: form.notes || null,
    }).select().single()

    if (order && items.length > 0) {
      const validItems = items.filter(i => i.product_id && i.qty > 0)
      if (validItems.length > 0) {
        await supabase.from('order_items').insert(
          validItems.map(i => ({ order_id: order.id, product_id: i.product_id, qty: i.qty, unit_price: i.unit_price, discount_pct: i.discount_pct }))
        )
      }
    }

    setSaving(false); setShowNew(false); setForm({ pdv_id: '', client_id: '', payment_method: '', payment_term: '', delivery_date: '', notes: '' }); setItems([]); load()
  }

  async function updateStatus(id: string, status: string) {
    await supabase.from('orders').update({ status }).eq('id', id); load()
    if (selectedOrder?.id === id) setSelectedOrder(prev => prev ? { ...prev, status } : null)
  }

  const fmtCurrency = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  const fmtDate = (d: string | null) => d ? new Date(d + 'T00:00').toLocaleDateString('pt-BR') : '—'

  const totals = {
    draft: orders.filter(o => o.status === 'draft').length,
    confirmed: orders.filter(o => o.status === 'confirmed').length,
    total: orders.reduce((a, o) => a + (o.status !== 'cancelled' ? o.total : 0), 0),
    delivered: orders.filter(o => o.status === 'delivered').reduce((a, o) => a + o.total, 0),
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pedidos</h1>
          <p className="text-sm text-gray-500">Solicitações e pedidos registrados nas visitas</p>
        </div>
        <button onClick={() => setShowNew(true)}
          className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
          + Novo Pedido
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Rascunhos', value: totals.draft, icon: '📝', color: 'bg-gray-400' },
          { label: 'Confirmados', value: totals.confirmed, icon: '✅', color: 'bg-blue-500' },
          { label: 'Volume Total', value: fmtCurrency(totals.total), icon: '💰', color: 'bg-orange-500' },
          { label: 'Entregues (R$)', value: fmtCurrency(totals.delivered), icon: '🚛', color: 'bg-green-500' },
        ].map(c => (
          <div key={c.label} className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl ${c.color} flex items-center justify-center shrink-0`}>{c.icon}</div>
            <div className="min-w-0">
              <p className="text-lg font-bold text-gray-900 truncate">{loading ? '...' : c.value}</p>
              <p className="text-xs text-gray-400">{c.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filter */}
      <div className="flex gap-2 flex-wrap">
        {(['', ...Object.keys(STATUS_CONFIG)] as const).map((s, i) => (
          <button key={s} onClick={() => setFilterStatus(s)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${filterStatus === s ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            {i === 0 ? 'Todos' : STATUS_CONFIG[s]?.label}
          </button>
        ))}
      </div>

      {/* Orders List */}
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="animate-pulse h-16 bg-gray-50 rounded" />)}</div>
        ) : orders.length === 0 ? (
          <div className="p-16 text-center text-gray-400">
            <p className="text-4xl mb-3">📦</p>
            <p className="font-medium">Nenhum pedido encontrado</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {orders.map(o => (
              <div key={o.id} onClick={() => { setSelectedOrder(o); loadOrderItems(o.id) }}
                className="flex items-center gap-4 px-5 py-4 hover:bg-gray-50 transition-colors cursor-pointer">
                <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-xs font-bold text-orange-600 shrink-0">
                  📦
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-gray-900">{o.order_number}</p>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_CONFIG[o.status]?.color}`}>
                      {STATUS_CONFIG[o.status]?.label}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {o.pdv_name ?? o.client_name ?? '—'} · {o.item_count ?? 0} itens · {new Date(o.created_at).toLocaleDateString('pt-BR')}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-orange-600">{fmtCurrency(o.total)}</p>
                  {o.delivery_date && <p className="text-xs text-gray-400">Entrega: {fmtDate(o.delivery_date)}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* New Order Modal */}
      {showNew && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowNew(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Novo Pedido</h2>
              <button onClick={() => setShowNew(false)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">PDV</label>
                  <select value={form.pdv_id} onChange={e => setForm(f => ({ ...f, pdv_id: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
                    <option value="">Selecione o PDV</option>
                    {pdvs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Cliente</label>
                  <select value={form.client_id} onChange={e => setForm(f => ({ ...f, client_id: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
                    <option value="">Selecione o Cliente</option>
                    {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Forma de Pagamento</label>
                  <select value={form.payment_method} onChange={e => setForm(f => ({ ...f, payment_method: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
                    <option value="">Selecione</option>
                    {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Condição</label>
                  <input value={form.payment_term} onChange={e => setForm(f => ({ ...f, payment_term: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="Ex: 30 dias" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Entrega prevista</label>
                  <input type="date" value={form.delivery_date} onChange={e => setForm(f => ({ ...f, delivery_date: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
                </div>
              </div>

              {/* Items */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Itens do Pedido</p>
                  <button onClick={addItem}
                    className="flex items-center gap-1 text-xs text-orange-500 hover:text-orange-600 font-semibold">
                    + Adicionar item
                  </button>
                </div>
                {items.length === 0 ? (
                  <div className="bg-gray-50 rounded-xl border border-dashed border-gray-200 p-6 text-center">
                    <p className="text-sm text-gray-400">Clique em "Adicionar item" para incluir produtos</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {items.map((item, idx) => {
                      const prod = products.find(p => p.id === item.product_id)
                      return (
                        <div key={idx} className="bg-gray-50 rounded-xl p-3">
                          <div className="grid grid-cols-12 gap-2 items-end">
                            <div className="col-span-5">
                              <label className="block text-xs text-gray-500 mb-1">Produto</label>
                              <select value={item.product_id} onChange={e => updateItem(idx, 'product_id', e.target.value)}
                                className="w-full px-2 py-2 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-orange-300 bg-white">
                                <option value="">Selecione</option>
                                {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                              </select>
                            </div>
                            <div className="col-span-2">
                              <label className="block text-xs text-gray-500 mb-1">Qtd ({prod?.unit ?? 'un'})</label>
                              <input type="number" min="0.001" step="any" value={item.qty}
                                onChange={e => updateItem(idx, 'qty', parseFloat(e.target.value) || 0)}
                                className="w-full px-2 py-2 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-orange-300" />
                            </div>
                            <div className="col-span-2">
                              <label className="block text-xs text-gray-500 mb-1">Preço (R$)</label>
                              <input type="number" step="0.01" value={item.unit_price}
                                onChange={e => updateItem(idx, 'unit_price', parseFloat(e.target.value) || 0)}
                                className="w-full px-2 py-2 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-orange-300" />
                            </div>
                            <div className="col-span-2">
                              <label className="block text-xs text-gray-500 mb-1">Desc. %</label>
                              <input type="number" min="0" max="100" value={item.discount_pct}
                                onChange={e => updateItem(idx, 'discount_pct', parseFloat(e.target.value) || 0)}
                                className="w-full px-2 py-2 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-orange-300" />
                            </div>
                            <div className="col-span-1 flex items-center justify-end">
                              <button onClick={() => removeItem(idx)} className="text-red-400 hover:text-red-600 text-lg">🗑️</button>
                            </div>
                          </div>
                          <div className="mt-2 text-right">
                            <span className="text-xs font-semibold text-orange-600">
                              = {fmtCurrency(Math.round(item.qty * item.unit_price * (1 - item.discount_pct / 100) * 100) / 100)}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                    <div className="bg-orange-50 rounded-xl p-3 flex items-center justify-between">
                      <span className="text-sm font-semibold text-gray-700">Total do Pedido</span>
                      <span className="text-lg font-bold text-orange-600">{fmtCurrency(Math.round(itemsTotal * 100) / 100)}</span>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Observações</label>
                <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 resize-none" />
              </div>
            </div>
            <div className="sticky bottom-0 bg-white px-6 py-4 border-t border-gray-100 flex gap-3">
              <button onClick={() => setShowNew(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={createOrder} disabled={saving || (!form.pdv_id && !form.client_id)}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold">
                {saving ? 'Criando...' : 'Criar Pedido'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSelectedOrder(null)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-gray-900">{selectedOrder.order_number}</h2>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_CONFIG[selectedOrder.status]?.color}`}>
                  {STATUS_CONFIG[selectedOrder.status]?.label}
                </span>
              </div>
              <button onClick={() => setSelectedOrder(null)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><p className="text-xs text-gray-400">PDV</p><p className="font-medium">{selectedOrder.pdv_name ?? '—'}</p></div>
                <div><p className="text-xs text-gray-400">Cliente</p><p className="font-medium">{selectedOrder.client_name ?? '—'}</p></div>
                <div><p className="text-xs text-gray-400">Pagamento</p><p className="font-medium">{selectedOrder.payment_method ?? '—'}</p></div>
                <div><p className="text-xs text-gray-400">Condição</p><p className="font-medium">{selectedOrder.payment_term ?? '—'}</p></div>
                <div><p className="text-xs text-gray-400">Entrega</p><p className="font-medium">{fmtDate(selectedOrder.delivery_date)}</p></div>
                <div><p className="text-xs text-gray-400">Criado por</p><p className="font-medium">{selectedOrder.created_by_name}</p></div>
              </div>

              {/* Items */}
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Itens</p>
                {loadingItems ? (
                  <div className="animate-pulse h-24 bg-gray-50 rounded-xl" />
                ) : orderItems.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-4">Sem itens</p>
                ) : (
                  <div className="divide-y divide-gray-50 border border-gray-100 rounded-xl overflow-hidden">
                    {orderItems.map(item => (
                      <div key={item.id} className="flex items-center gap-3 px-4 py-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{item.product_name}</p>
                          <p className="text-xs text-gray-400">{item.product_sku ?? ''} · {item.qty} {item.unit} × {fmtCurrency(item.unit_price)}{item.discount_pct > 0 ? ` (${item.discount_pct}% desc.)` : ''}</p>
                        </div>
                        <p className="text-sm font-bold text-orange-600 shrink-0">{fmtCurrency(item.total)}</p>
                      </div>
                    ))}
                    <div className="flex items-center justify-between px-4 py-3 bg-orange-50">
                      <span className="text-sm font-semibold text-gray-700">Total</span>
                      <span className="text-base font-bold text-orange-600">{fmtCurrency(selectedOrder.total)}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Status Actions */}
              <div>
                <p className="text-xs text-gray-400 mb-2">Avançar status:</p>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(STATUS_CONFIG)
                    .filter(([k]) => k !== selectedOrder.status)
                    .map(([k, v]) => (
                      <button key={k} onClick={() => updateStatus(selectedOrder.id, k)}
                        className={`text-xs px-3 py-1.5 rounded-full font-medium transition-colors ${v.color} hover:opacity-80`}>
                        → {v.label}
                      </button>
                    ))
                  }
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
