'use client'
import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase'

interface Route {
  id: string
  name: string
  description: string | null
  date: string
  status: string
  pdv_count: number
  promotor_name: string
}

interface RoutePDV {
  id: string
  pdv_name: string
  pdv_address: string
  visit_order: number
  estimated_time_min: number | null
  status: string
}

export default function RoteiroPage() {
  const supabase = createClient()
  const [routes, setRoutes] = useState<Route[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Route | null>(null)
  const [routePdvs, setRoutePdvs] = useState<RoutePDV[]>([])
  const [loadingPdvs, setLoadingPdvs] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [pdvs, setPdvs] = useState<{ id: string; name: string; address: string }[]>([])
  const [promotors, setPromotors] = useState<{ id: string; full_name: string }[]>([])
  const [form, setForm] = useState({ name: '', description: '', date: '', promotor_id: '', pdv_ids: [] as string[] })
  const [saving, setSaving] = useState(false)
  const [filterDate, setFilterDate] = useState('')

  const loadRoutes = useCallback(async () => {
    setLoading(true)
    let q = supabase.from('routes')
      .select('id, name, description, date, status, profiles(full_name), route_pdvs(count)')
      .order('date', { ascending: false })
    if (filterDate) q = q.eq('date', filterDate)
    const { data } = await q
    setRoutes((data ?? []).map((r: any) => ({
      id: r.id, name: r.name, description: r.description, date: r.date,
      status: r.status, pdv_count: r.route_pdvs?.[0]?.count ?? 0,
      promotor_name: r.profiles?.full_name ?? '—',
    })))
    setLoading(false)
  }, [filterDate])

  useEffect(() => { loadRoutes() }, [loadRoutes])

  useEffect(() => {
    supabase.from('pdvs').select('id, name, address').eq('active', true).order('name').then(({ data }) => setPdvs(data ?? []))
    supabase.from('profiles').select('id, full_name').eq('role', 'promotor').order('full_name').then(({ data }) => setPromotors(data ?? []))
  }, [])

  async function loadRoutePdvs(routeId: string) {
    setLoadingPdvs(true)
    const { data } = await supabase.from('route_pdvs')
      .select('id, visit_order, estimated_time_min, status, pdvs(name, address)')
      .eq('route_id', routeId)
      .order('visit_order')
    setRoutePdvs((data ?? []).map((r: any) => ({
      id: r.id, pdv_name: r.pdvs?.name ?? '—', pdv_address: r.pdvs?.address ?? '',
      visit_order: r.visit_order, estimated_time_min: r.estimated_time_min, status: r.status,
    })))
    setLoadingPdvs(false)
  }

  function selectRoute(r: Route) {
    setSelected(r)
    loadRoutePdvs(r.id)
  }

  async function createRoute() {
    if (!form.name || !form.date || !form.promotor_id) return
    setSaving(true)
    const { data: newRoute } = await supabase.from('routes').insert({
      name: form.name, description: form.description || null,
      date: form.date, promotor_id: form.promotor_id, status: 'planned',
    }).select().single()
    if (newRoute && form.pdv_ids.length > 0) {
      await supabase.from('route_pdvs').insert(
        form.pdv_ids.map((id, idx) => ({ route_id: newRoute.id, pdv_id: id, visit_order: idx + 1, status: 'pending' }))
      )
    }
    setSaving(false)
    setShowNew(false)
    setForm({ name: '', description: '', date: '', promotor_id: '', pdv_ids: [] })
    loadRoutes()
  }

  const statusConfig: Record<string, { label: string; color: string }> = {
    planned: { label: 'Planejado', color: 'bg-blue-100 text-blue-800' },
    in_progress: { label: 'Em andamento', color: 'bg-yellow-100 text-yellow-800' },
    completed: { label: 'Concluído', color: 'bg-green-100 text-green-800' },
    cancelled: { label: 'Cancelado', color: 'bg-gray-100 text-gray-500' },
  }

  function togglePdv(id: string) {
    setForm(f => ({
      ...f,
      pdv_ids: f.pdv_ids.includes(id) ? f.pdv_ids.filter(x => x !== id) : [...f.pdv_ids, id],
    }))
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Roteiro</h1>
          <p className="text-sm text-gray-500">Planejamento de rotas de visita</p>
        </div>
        <button onClick={() => setShowNew(true)}
          className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
          🗺️ Novo Roteiro
        </button>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-3">
        <input type="date" value={filterDate} onChange={e => setFilterDate(e.target.value)}
          className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
        {filterDate && (
          <button onClick={() => setFilterDate('')} className="text-xs text-orange-500 hover:underline">Limpar filtro</button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Route List */}
        <div className="space-y-3">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => <div key={i} className="animate-pulse h-24 bg-white rounded-2xl border border-gray-100" />)
          ) : routes.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center text-gray-400">
              <p className="text-3xl mb-2">🗺️</p>
              <p className="text-sm">Nenhum roteiro encontrado</p>
            </div>
          ) : (
            routes.map(r => (
              <button key={r.id} onClick={() => selectRoute(r)}
                className={`w-full text-left p-4 rounded-2xl border transition-all ${selected?.id === r.id ? 'border-orange-400 bg-orange-50 shadow-sm' : 'border-gray-100 bg-white hover:border-gray-200 hover:shadow-sm'}`}>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <p className="font-medium text-gray-900 truncate">{r.name}</p>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${statusConfig[r.status]?.color ?? 'bg-gray-100 text-gray-600'}`}>
                    {statusConfig[r.status]?.label ?? r.status}
                  </span>
                </div>
                <p className="text-xs text-gray-400">📅 {new Date(r.date + 'T00:00').toLocaleDateString('pt-BR')}</p>
                <p className="text-xs text-gray-400 mt-0.5">👤 {r.promotor_name} · 🏪 {r.pdv_count} PDVs</p>
              </button>
            ))
          )}
        </div>

        {/* Route Detail */}
        <div className="lg:col-span-2">
          {!selected ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-16 text-center text-gray-400">
              <p className="text-4xl mb-3">🗺️</p>
              <p className="font-medium">Selecione um roteiro</p>
              <p className="text-sm mt-1">para ver os PDVs planejados</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-50">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="font-semibold text-gray-900">{selected.name}</h2>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {new Date(selected.date + 'T00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })} · {selected.promotor_name}
                    </p>
                  </div>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${statusConfig[selected.status]?.color ?? 'bg-gray-100'}`}>
                    {statusConfig[selected.status]?.label}
                  </span>
                </div>
              </div>

              {loadingPdvs ? (
                <div className="p-5 space-y-3">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="animate-pulse h-14 bg-gray-50 rounded" />)}</div>
              ) : routePdvs.length === 0 ? (
                <div className="p-10 text-center text-gray-400 text-sm">Sem PDVs neste roteiro</div>
              ) : (
                <div className="divide-y divide-gray-50">
                  {routePdvs.map(rp => (
                    <div key={rp.id} className="flex items-center gap-4 px-5 py-4 hover:bg-gray-50 transition-colors">
                      <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center text-xs font-bold text-orange-600 shrink-0">
                        {rp.visit_order}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900">{rp.pdv_name}</p>
                        <p className="text-xs text-gray-400 truncate">{rp.pdv_address}</p>
                      </div>
                      <div className="text-right shrink-0">
                        {rp.estimated_time_min && (
                          <p className="text-xs text-gray-400">⏱️ {rp.estimated_time_min}min</p>
                        )}
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusConfig[rp.status]?.color ?? 'bg-gray-100 text-gray-500'}`}>
                          {statusConfig[rp.status]?.label ?? rp.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Map Link */}
              {routePdvs.length > 0 && (
                <div className="px-5 py-4 border-t border-gray-50">
                  <a href={`https://maps.google.com/maps/dir/${routePdvs.map(r => encodeURIComponent(r.pdv_address)).join('/')}`}
                    target="_blank" rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full py-2.5 border border-orange-200 text-orange-600 hover:bg-orange-50 rounded-xl text-sm font-medium transition-colors">
                    🗺️ Abrir rota no Google Maps
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* New Route Modal */}
      {showNew && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowNew(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Novo Roteiro</h2>
              <button onClick={() => setShowNew(false)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Nome *</label>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                  placeholder="Ex: Rota Centro - Segunda-feira" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Data *</label>
                  <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Promotor *</label>
                  <select value={form.promotor_id} onChange={e => setForm(f => ({ ...f, promotor_id: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
                    <option value="">Selecione</option>
                    {promotors.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">PDVs ({form.pdv_ids.length} selecionados)</label>
                <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-xl divide-y divide-gray-50">
                  {pdvs.map(p => (
                    <label key={p.id} className="flex items-center gap-3 px-3 py-2.5 hover:bg-gray-50 cursor-pointer">
                      <input type="checkbox" checked={form.pdv_ids.includes(p.id)} onChange={() => togglePdv(p.id)}
                        className="w-4 h-4 rounded accent-orange-500" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-900">{p.name}</p>
                        <p className="text-xs text-gray-400 truncate">{p.address}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="sticky bottom-0 bg-white px-6 py-4 border-t border-gray-100 flex gap-3">
              <button onClick={() => setShowNew(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={createRoute} disabled={saving || !form.name || !form.date || !form.promotor_id}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold">
                {saving ? 'Criando...' : 'Criar Roteiro'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
