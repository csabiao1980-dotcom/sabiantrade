'use client'
import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase'

interface Client {
  id: string
  code: string | null
  name: string
  trade_name: string | null
  client_type: string
  cnpj: string | null
  contact_name: string | null
  contact_phone: string | null
  contact_email: string | null
  address: string | null
  city: string | null
  state: string | null
  zip_code: string | null
  credit_limit: number | null
  payment_term: string | null
  notes: string | null
  active: boolean
}

interface ClientStats {
  id: string
  pdv_count: number
  order_count: number
  total_orders: number
}

const EMPTY: Omit<Client, 'id'> = {
  code: '', name: '', trade_name: '', client_type: 'retailer', cnpj: '',
  contact_name: '', contact_phone: '', contact_email: '', address: '',
  city: '', state: '', zip_code: '', credit_limit: null, payment_term: '', notes: '', active: true,
}

const TYPE_CONFIG: Record<string, { label: string; icon: string; color: string }> = {
  retailer:    { label: 'Varejo',        icon: '🏪', color: 'bg-blue-100 text-blue-700' },
  wholesale:   { label: 'Atacado',       icon: '🏭', color: 'bg-orange-100 text-orange-700' },
  distributor: { label: 'Distribuidor',  icon: '🚛', color: 'bg-green-100 text-green-700' },
  foodservice: { label: 'Food Service',  icon: '🍽️', color: 'bg-purple-100 text-purple-700' },
  other:       { label: 'Outro',         icon: '📋', color: 'bg-gray-100 text-gray-600' },
}

export default function ClientesPage() {
  const supabase = createClient()
  const [clients, setClients] = useState<Client[]>([])
  const [stats, setStats] = useState<Record<string, ClientStats>>({})
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterType, setFilterType] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Client | null>(null)
  const [form, setForm] = useState<Omit<Client, 'id'>>(EMPTY)
  const [saving, setSaving] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null)
  const [selected, setSelected] = useState<Client | null>(null)
  const [clientPdvs, setClientPdvs] = useState<{ id: string; name: string; city: string }[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    let q = supabase.from('clients').select('*').order('name')
    if (search) q = q.ilike('name', `%${search}%`)
    if (filterType) q = q.eq('client_type', filterType)
    const { data } = await q
    setClients(data ?? [])

    // Load stats
    const ids = (data ?? []).map(c => c.id)
    if (ids.length > 0) {
      const [{ data: pdvData }, { data: orderData }] = await Promise.all([
        supabase.from('pdvs').select('client_id').in('client_id', ids),
        supabase.from('orders').select('client_id, total').in('client_id', ids),
      ])
      const s: Record<string, ClientStats> = {}
      ids.forEach(id => { s[id] = { id, pdv_count: 0, order_count: 0, total_orders: 0 } })
      ;(pdvData ?? []).forEach((p: any) => { if (s[p.client_id]) s[p.client_id].pdv_count++ })
      ;(orderData ?? []).forEach((o: any) => {
        if (s[o.client_id]) { s[o.client_id].order_count++; s[o.client_id].total_orders += o.total ?? 0 }
      })
      setStats(s)
    }
    setLoading(false)
  }, [search, filterType])

  useEffect(() => { load() }, [load])

  async function loadClientPdvs(clientId: string) {
    const { data } = await supabase.from('pdvs').select('id, name, city').eq('client_id', clientId).order('name')
    setClientPdvs(data ?? [])
  }

  function openNew() { setEditing(null); setForm(EMPTY); setShowModal(true) }
  function openEdit(c: Client) {
    setEditing(c)
    setForm({ code: c.code, name: c.name, trade_name: c.trade_name, client_type: c.client_type, cnpj: c.cnpj, contact_name: c.contact_name, contact_phone: c.contact_phone, contact_email: c.contact_email, address: c.address, city: c.city, state: c.state, zip_code: c.zip_code, credit_limit: c.credit_limit, payment_term: c.payment_term, notes: c.notes, active: c.active })
    setShowModal(true)
  }

  async function save() {
    if (!form.name) return
    setSaving(true)
    const payload = { ...form, code: form.code || null, cnpj: form.cnpj || null }
    if (editing) {
      await supabase.from('clients').update(payload).eq('id', editing.id)
    } else {
      await supabase.from('clients').insert(payload)
    }
    setSaving(false); setShowModal(false); load()
  }

  async function deleteClient(id: string) {
    await supabase.from('clients').delete().eq('id', id); setDeleteConfirm(null); load()
  }

  async function openDetail(c: Client) {
    setSelected(c); loadClientPdvs(c.id)
  }

  const fmtCurrency = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Clientes</h1>
          <p className="text-sm text-gray-500">Redes, distribuidores e compradores corporativos</p>
        </div>
        <button onClick={openNew}
          className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
          + Novo Cliente
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total de Clientes', value: clients.length, icon: '🏢', color: 'bg-blue-500' },
          { label: 'Varejo', value: clients.filter(c => c.client_type === 'retailer').length, icon: '🏪', color: 'bg-orange-500' },
          { label: 'Atacado/Distribuidores', value: clients.filter(c => ['wholesale','distributor'].includes(c.client_type)).length, icon: '🚛', color: 'bg-green-500' },
          { label: 'PDVs Vinculados', value: Object.values(stats).reduce((a, s) => a + s.pdv_count, 0), icon: '📍', color: 'bg-purple-500' },
        ].map(c => (
          <div key={c.label} className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl ${c.color} flex items-center justify-center`}>{c.icon}</div>
            <div>
              <p className="text-xl font-bold text-gray-900">{c.value}</p>
              <p className="text-xs text-gray-400">{c.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
          <input type="text" placeholder="Buscar cliente..." value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
        </div>
        <select value={filterType} onChange={e => setFilterType(e.target.value)}
          className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
          <option value="">Todos os tipos</option>
          {Object.entries(TYPE_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>

      {/* Client Cards */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="animate-pulse h-44 bg-white rounded-2xl border border-gray-100" />)}
        </div>
      ) : clients.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-16 text-center text-gray-400">
          <p className="text-4xl mb-3">🏢</p>
          <p className="font-medium">Nenhum cliente encontrado</p>
          <p className="text-sm mt-1">Clique em "+ Novo Cliente" para adicionar</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {clients.map(c => {
            const cfg = TYPE_CONFIG[c.client_type] ?? TYPE_CONFIG.other
            const s = stats[c.id]
            return (
              <div key={c.id} onClick={() => openDetail(c)}
                className="bg-white rounded-2xl border border-gray-100 p-5 hover:shadow-md transition-shadow cursor-pointer">
                <div className="flex items-start justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center text-xl">{cfg.icon}</div>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${cfg.color}`}>{cfg.label}</span>
                </div>
                <h3 className="font-semibold text-gray-900 leading-tight">{c.name}</h3>
                {c.trade_name && <p className="text-xs text-gray-400 mt-0.5">{c.trade_name}</p>}
                {c.cnpj && <p className="text-xs text-gray-400 mt-1">CNPJ: {c.cnpj}</p>}
                <p className="text-xs text-gray-400 mt-0.5">{[c.city, c.state].filter(Boolean).join(' · ') || '—'}</p>
                <div className="flex items-center gap-4 mt-3 pt-3 border-t border-gray-50">
                  <div className="text-center">
                    <p className="text-sm font-bold text-gray-900">{s?.pdv_count ?? 0}</p>
                    <p className="text-xs text-gray-400">PDVs</p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-bold text-gray-900">{s?.order_count ?? 0}</p>
                    <p className="text-xs text-gray-400">Pedidos</p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-bold text-orange-600">{s?.total_orders ? fmtCurrency(s.total_orders) : '—'}</p>
                    <p className="text-xs text-gray-400">Total</p>
                  </div>
                </div>
                <div className="flex gap-2 mt-3" onClick={e => e.stopPropagation()}>
                  <Link href={`/clientes/${c.id}`}
                    className="flex-1 text-xs py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-600 rounded-lg font-medium transition-colors text-center">
                    Ver Detalhes
                  </Link>
                  <button onClick={() => openEdit(c)}
                    className="flex-1 text-xs py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-600 font-medium transition-colors">
                    Editar
                  </button>
                  <button onClick={() => setDeleteConfirm(c.id)}
                    className="text-xs py-1.5 px-2 border border-red-100 rounded-lg hover:bg-red-50 text-red-500 font-medium transition-colors">
                    🗑️
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Detail Panel */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSelected(null)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center text-xl">{TYPE_CONFIG[selected.client_type]?.icon ?? '🏢'}</div>
                <div>
                  <h2 className="font-semibold text-gray-900">{selected.name}</h2>
                  {selected.trade_name && <p className="text-xs text-gray-400">{selected.trade_name}</p>}
                </div>
              </div>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><p className="text-xs text-gray-400">Tipo</p><p className="font-medium">{TYPE_CONFIG[selected.client_type]?.label}</p></div>
                <div><p className="text-xs text-gray-400">Código</p><p className="font-medium">{selected.code ?? '—'}</p></div>
                <div><p className="text-xs text-gray-400">CNPJ</p><p className="font-medium">{selected.cnpj ?? '—'}</p></div>
                <div><p className="text-xs text-gray-400">Cond. Pagamento</p><p className="font-medium">{selected.payment_term ?? '—'}</p></div>
                <div><p className="text-xs text-gray-400">Contato</p><p className="font-medium">{selected.contact_name ?? '—'}</p></div>
                <div><p className="text-xs text-gray-400">Telefone</p><p className="font-medium">{selected.contact_phone ?? '—'}</p></div>
                <div className="col-span-2"><p className="text-xs text-gray-400">Endereço</p><p className="font-medium">{[selected.address, selected.city, selected.state].filter(Boolean).join(', ') || '—'}</p></div>
                {selected.credit_limit && <div><p className="text-xs text-gray-400">Limite de Crédito</p><p className="font-medium">{fmtCurrency(selected.credit_limit)}</p></div>}
              </div>

              {clientPdvs.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">PDVs Vinculados ({clientPdvs.length})</p>
                  <div className="space-y-1.5">
                    {clientPdvs.map(pdv => (
                      <div key={pdv.id} className="flex items-center gap-2 px-3 py-2 bg-gray-50 rounded-lg">
                        <span className="text-sm">🏪</span>
                        <span className="text-sm text-gray-700 font-medium">{pdv.name}</span>
                        <span className="text-xs text-gray-400 ml-auto">{pdv.city}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Form Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowModal(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">{editing ? 'Editar Cliente' : 'Novo Cliente'}</h2>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Código</label>
                  <input value={form.code ?? ''} onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="CLI-001" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Tipo *</label>
                  <select value={form.client_type} onChange={e => setForm(f => ({ ...f, client_type: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
                    {Object.entries(TYPE_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Razão Social *</label>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Nome Fantasia</label>
                <input value={form.trade_name ?? ''} onChange={e => setForm(f => ({ ...f, trade_name: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">CNPJ</label>
                  <input value={form.cnpj ?? ''} onChange={e => setForm(f => ({ ...f, cnpj: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="00.000.000/0001-00" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Limite de Crédito</label>
                  <input type="number" step="0.01" value={form.credit_limit ?? ''} onChange={e => setForm(f => ({ ...f, credit_limit: e.target.value ? parseFloat(e.target.value) : null }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="0,00" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Contato</label>
                  <input value={form.contact_name ?? ''} onChange={e => setForm(f => ({ ...f, contact_name: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Telefone</label>
                  <input value={form.contact_phone ?? ''} onChange={e => setForm(f => ({ ...f, contact_phone: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">E-mail</label>
                <input type="email" value={form.contact_email ?? ''} onChange={e => setForm(f => ({ ...f, contact_email: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Endereço</label>
                <input value={form.address ?? ''} onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Cidade</label>
                  <input value={form.city ?? ''} onChange={e => setForm(f => ({ ...f, city: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">UF</label>
                  <input value={form.state ?? ''} onChange={e => setForm(f => ({ ...f, state: e.target.value }))} maxLength={2}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="SP" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Condição de Pagamento</label>
                <input value={form.payment_term ?? ''} onChange={e => setForm(f => ({ ...f, payment_term: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="Ex: 30/60/90 dias, À vista" />
              </div>
            </div>
            <div className="sticky bottom-0 bg-white px-6 py-4 border-t border-gray-100 flex gap-3">
              <button onClick={() => setShowModal(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={save} disabled={saving || !form.name}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold">
                {saving ? 'Salvando...' : editing ? 'Salvar' : 'Criar Cliente'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDeleteConfirm(null)} />
          <div className="relative bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm text-center">
            <p className="text-4xl mb-3">⚠️</p>
            <h3 className="font-semibold text-gray-900 mb-2">Excluir cliente?</h3>
            <p className="text-sm text-gray-500 mb-6">Os PDVs vinculados perderão a associação com este cliente.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteConfirm(null)} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={() => deleteClient(deleteConfirm)} className="flex-1 py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-xl text-sm font-semibold">Excluir</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
