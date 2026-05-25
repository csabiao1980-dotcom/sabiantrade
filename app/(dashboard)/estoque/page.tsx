'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase'
import Link from 'next/link'

interface StockRecord {
  id: string
  pdv_name: string
  product_name: string
  product_sku: string | null
  product_category: string | null
  qty_shelf: number
  qty_storage: number
  price_found: number | null
  expiry_date: string | null
  counted_at: string
  promotor_name: string
}

export default function EstoqueIndexPage() {
  const supabase = createClient()
  const [records, setRecords] = useState<StockRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterPdv, setFilterPdv] = useState('')
  const [filterCategory, setFilterCategory] = useState('')
  const [pdvs, setPdvs] = useState<{ id: string; name: string }[]>([])
  const [activeVisit, setActiveVisit] = useState<{ id: string; pdv_name: string } | null>(null)

  useEffect(() => { loadAll() }, [])

  async function loadAll() {
    setLoading(true)
    const [{ data: counts }, { data: pdvList }, { data: visit }] = await Promise.all([
      supabase
        .from('stock_counts')
        .select('id, qty_shelf, qty_storage, price_found, expiry_date, counted_at, pdvs(name), products(name, sku, category), profiles(full_name)')
        .order('counted_at', { ascending: false })
        .limit(200),
      supabase.from('pdvs').select('id, name').eq('active', true).order('name'),
      supabase.from('visits').select('id, pdvs(name)').eq('status', 'in_progress').maybeSingle(),
    ])

    setRecords((counts ?? []).map((r: any) => ({
      id: r.id,
      pdv_name: r.pdvs?.name ?? '—',
      product_name: r.products?.name ?? '—',
      product_sku: r.products?.sku ?? null,
      product_category: r.products?.category ?? null,
      qty_shelf: r.qty_shelf,
      qty_storage: r.qty_storage,
      price_found: r.price_found,
      expiry_date: r.expiry_date,
      counted_at: r.counted_at,
      promotor_name: r.profiles?.full_name ?? '—',
    })))
    setPdvs(pdvList ?? [])
    if (visit) setActiveVisit({ id: visit.id, pdv_name: (visit.pdvs as any)?.name ?? '' })
    setLoading(false)
  }

  const categories = [...new Set(records.map(r => r.product_category).filter(Boolean))] as string[]

  const filtered = records.filter(r => {
    if (search && !r.product_name.toLowerCase().includes(search.toLowerCase()) && !(r.product_sku ?? '').toLowerCase().includes(search.toLowerCase())) return false
    if (filterPdv && r.pdv_name !== filterPdv) return false
    if (filterCategory && r.product_category !== filterCategory) return false
    return true
  })

  const fmtDate = (d: string) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
  const fmtTime = (d: string) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  const fmtCurrency = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

  const isExpiringSoon = (date: string | null) => {
    if (!date) return false
    const days = (new Date(date).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
    return days <= 30
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Contagem de Estoque</h1>
          <p className="text-sm text-gray-500">Histórico de contagens por código de barras</p>
        </div>
        {activeVisit ? (
          <Link href={`/visitas/${activeVisit.id}/estoque`}
            className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
            🔖 Contar Estoque Agora
          </Link>
        ) : (
          <Link href="/visitas"
            className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
            Iniciar visita primeiro →
          </Link>
        )}
      </div>

      {/* Active visit CTA */}
      {activeVisit && (
        <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-orange-800">🔵 Visita ativa: {activeVisit.pdv_name}</p>
            <p className="text-xs text-orange-600 mt-0.5">Escaneie os produtos para registrar o estoque agora</p>
          </div>
          <Link href={`/visitas/${activeVisit.id}/estoque`}
            className="bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap">
            Abrir scanner →
          </Link>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Contagens hoje', value: records.filter(r => new Date(r.counted_at).toDateString() === new Date().toDateString()).length, icon: '📊' },
          { label: 'Produtos únicos', value: new Set(records.map(r => r.product_name)).size, icon: '📦' },
          { label: 'PDVs cobertos', value: new Set(records.map(r => r.pdv_name)).size, icon: '🏪' },
          { label: 'Validades próximas', value: records.filter(r => isExpiringSoon(r.expiry_date)).length, icon: '⚠️' },
        ].map(k => (
          <div key={k.label} className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-orange-50 flex items-center justify-center text-lg">{k.icon}</div>
            <div>
              <p className="text-xl font-bold text-gray-900">{k.value}</p>
              <p className="text-xs text-gray-400">{k.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
          <input type="text" placeholder="Buscar produto ou SKU..."
            value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
        </div>
        <select value={filterPdv} onChange={e => setFilterPdv(e.target.value)}
          className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
          <option value="">Todos os PDVs</option>
          {pdvs.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
        </select>
        <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)}
          className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
          <option value="">Todas categorias</option>
          {categories.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => <div key={i} className="animate-pulse h-14 bg-white rounded-2xl border border-gray-100" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-16 text-center text-gray-400">
          <p className="text-4xl mb-3">🔖</p>
          <p className="font-medium">Nenhuma contagem registrada</p>
          <p className="text-sm mt-1">Inicie uma visita e use o scanner para registrar o estoque</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                  <th className="text-left px-4 py-3 font-medium">Produto</th>
                  <th className="text-left px-4 py-3 font-medium hidden sm:table-cell">PDV</th>
                  <th className="text-center px-4 py-3 font-medium">Gôndola</th>
                  <th className="text-center px-4 py-3 font-medium hidden md:table-cell">Depósito</th>
                  <th className="text-center px-4 py-3 font-medium hidden lg:table-cell">Preço</th>
                  <th className="text-center px-4 py-3 font-medium hidden lg:table-cell">Validade</th>
                  <th className="text-right px-4 py-3 font-medium hidden sm:table-cell">Quando</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map(r => (
                  <tr key={r.id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900 leading-tight">{r.product_name}</p>
                      <p className="text-xs text-gray-400">{r.product_sku ?? ''} {r.product_category ? `· ${r.product_category}` : ''}</p>
                    </td>
                    <td className="px-4 py-3 hidden sm:table-cell text-gray-600 text-xs">{r.pdv_name}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${r.qty_shelf === 0 ? 'bg-red-100 text-red-700' : r.qty_shelf <= 3 ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700'}`}>
                        {r.qty_shelf}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center hidden md:table-cell text-gray-600">{r.qty_storage}</td>
                    <td className="px-4 py-3 text-center hidden lg:table-cell text-gray-600 text-xs">
                      {r.price_found ? fmtCurrency(r.price_found) : '—'}
                    </td>
                    <td className="px-4 py-3 text-center hidden lg:table-cell">
                      {r.expiry_date ? (
                        <span className={`text-xs ${isExpiringSoon(r.expiry_date) ? 'text-orange-600 font-semibold' : 'text-gray-500'}`}>
                          {isExpiringSoon(r.expiry_date) ? '⚠️ ' : ''}{fmtDate(r.expiry_date)}
                        </span>
                      ) : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="px-4 py-3 text-right hidden sm:table-cell">
                      <p className="text-xs text-gray-500">{fmtDate(r.counted_at)}</p>
                      <p className="text-xs text-gray-300">{fmtTime(r.counted_at)}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2 bg-gray-50 border-t border-gray-100 text-xs text-gray-400">
            {filtered.length} contagem{filtered.length !== 1 ? 's' : ''} exibida{filtered.length !== 1 ? 's' : ''}
          </div>
        </div>
      )}
    </div>
  )
}
