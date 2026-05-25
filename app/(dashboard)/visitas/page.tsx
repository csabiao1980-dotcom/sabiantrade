'use client'
import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase'

interface Visit {
  id: string
  pdv_name: string
  promotor_name: string
  status: string
  check_in_at: string
  check_out_at: string | null
  duration_min: number | null
  score: number | null
  lat_in: number | null
  lng_in: number | null
  notes: string | null
}

export default function VisitasPage() {
  const supabase = createClient()
  const [visits, setVisits] = useState<Visit[]>([])
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState('')
  const [search, setSearch] = useState('')
  const [showCheckin, setShowCheckin] = useState(false)
  const [pdvs, setPdvs] = useState<{ id: string; name: string }[]>([])
  const [checkinForm, setCheckinForm] = useState({ pdv_id: '', notes: '' })
  const [locating, setLocating] = useState(false)
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null)
  const [saving, setSaving] = useState(false)
  const [activeVisit, setActiveVisit] = useState<{ id: string; pdv_name: string } | null>(null)
  const [currentUser, setCurrentUser] = useState<string | null>(null)
  const [selectedVisit, setSelectedVisit] = useState<Visit | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (data.user) setCurrentUser(data.user.id)
    })
    loadPdvs()
    checkActiveVisit()
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    let q = supabase.from('visits')
      .select('id, status, check_in_at, check_out_at, duration_min, score, lat_in, lng_in, notes, pdvs(name), profiles(full_name)')
      .order('check_in_at', { ascending: false })
      .limit(50)
    if (filterStatus) q = q.eq('status', filterStatus)
    if (search) q = q.ilike('pdvs.name', `%${search}%`)
    const { data } = await q
    setVisits((data ?? []).map((v: any) => ({
      id: v.id, pdv_name: v.pdvs?.name ?? '—', promotor_name: v.profiles?.full_name ?? '—',
      status: v.status, check_in_at: v.check_in_at, check_out_at: v.check_out_at,
      duration_min: v.duration_min, score: v.score, lat_in: v.lat_in, lng_in: v.lng_in, notes: v.notes,
    })))
    setLoading(false)
  }, [filterStatus, search])

  useEffect(() => { load() }, [load])

  async function loadPdvs() {
    const { data } = await supabase.from('pdvs').select('id, name').eq('active', true).order('name')
    setPdvs(data ?? [])
  }

  async function checkActiveVisit() {
    const { data: user } = await supabase.auth.getUser()
    if (!user.user) return
    const { data } = await supabase.from('visits')
      .select('id, pdvs(name)')
      .eq('promotor_id', user.user.id)
      .eq('status', 'in_progress')
      .single()
    if (data) setActiveVisit({ id: data.id, pdv_name: (data as any).pdvs?.name ?? '—' })
  }

  function getLocation() {
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      pos => { setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setLocating(false) },
      () => { alert('Não foi possível obter a localização. Verifique as permissões.'); setLocating(false) }
    )
  }

  async function doCheckin() {
    if (!checkinForm.pdv_id) return
    setSaving(true)
    const { data: user } = await supabase.auth.getUser()
    await supabase.from('visits').insert({
      pdv_id: checkinForm.pdv_id,
      promotor_id: user.user!.id,
      status: 'in_progress',
      check_in_at: new Date().toISOString(),
      lat_in: location?.lat,
      lng_in: location?.lng,
      notes: checkinForm.notes || null,
    })
    setSaving(false)
    setShowCheckin(false)
    setCheckinForm({ pdv_id: '', notes: '' })
    setLocation(null)
    load()
    checkActiveVisit()
  }

  async function doCheckout() {
    if (!activeVisit) return
    await supabase.from('visits').update({ status: 'completed', check_out_at: new Date().toISOString() }).eq('id', activeVisit.id)
    setActiveVisit(null)
    load()
  }

  const statusConfig: Record<string, { label: string; color: string }> = {
    pending: { label: 'Pendente', color: 'bg-yellow-100 text-yellow-800' },
    in_progress: { label: 'Em andamento', color: 'bg-blue-100 text-blue-800' },
    completed: { label: 'Concluída', color: 'bg-green-100 text-green-800' },
    cancelled: { label: 'Cancelada', color: 'bg-gray-100 text-gray-600' },
  }

  function fmt(iso: string) {
    return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
  }
  function fmtDur(min: number | null) {
    if (!min) return '—'
    const h = Math.floor(min / 60), m = min % 60
    return h > 0 ? `${h}h ${m}min` : `${m}min`
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Visitas</h1>
          <p className="text-sm text-gray-500">Check-in e check-out nos pontos de venda</p>
        </div>
        <button onClick={() => { setShowCheckin(true); getLocation() }}
          disabled={!!activeVisit}
          className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
          📍 Fazer Check-in
        </button>
      </div>

      {/* Active Visit Banner */}
      {activeVisit && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-blue-800">🔵 Visita em andamento</p>
            <p className="text-sm text-blue-600">{activeVisit.pdv_name}</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Link href={`/visitas/${activeVisit.id}/estoque`}
              className="flex items-center gap-1.5 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap">
              🔖 Contar Estoque
            </Link>
            <button onClick={doCheckout}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap">
              ✅ Check-out
            </button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
          <input type="text" placeholder="Buscar PDV..." value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
        </div>
        <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
          className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
          <option value="">Todos os status</option>
          <option value="pending">Pendente</option>
          <option value="in_progress">Em andamento</option>
          <option value="completed">Concluída</option>
          <option value="cancelled">Cancelada</option>
        </select>
      </div>

      {/* List */}
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => <div key={i} className="animate-pulse h-16 bg-gray-50 rounded-lg" />)}
          </div>
        ) : visits.length === 0 ? (
          <div className="p-16 text-center text-gray-400">
            <p className="text-4xl mb-3">📍</p>
            <p className="font-medium">Nenhuma visita encontrada</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {visits.map(v => (
              <div key={v.id} onClick={() => setSelectedVisit(v)}
                className="flex items-center gap-4 px-5 py-4 hover:bg-gray-50 transition-colors cursor-pointer">
                <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center text-xs font-bold text-orange-600 shrink-0">
                  {v.promotor_name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900">{v.pdv_name}</p>
                  <p className="text-xs text-gray-400">{v.promotor_name} · {fmt(v.check_in_at)}</p>
                </div>
                <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2">
                  <span className="text-xs text-gray-400 hidden sm:block">{fmtDur(v.duration_min)}</span>
                  {v.score !== null && (
                    <span className={`text-xs font-bold ${v.score >= 80 ? 'text-green-600' : v.score >= 60 ? 'text-yellow-600' : 'text-red-600'}`}>
                      {v.score}%
                    </span>
                  )}
                  <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${statusConfig[v.status]?.color ?? 'bg-gray-100 text-gray-600'}`}>
                    {statusConfig[v.status]?.label ?? v.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Check-in Modal */}
      {showCheckin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowCheckin(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Registrar Check-in</h2>
              <button onClick={() => setShowCheckin(false)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="p-6 space-y-4">
              {/* Location status */}
              <div className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm ${location ? 'bg-green-50 text-green-700' : locating ? 'bg-yellow-50 text-yellow-700' : 'bg-gray-50 text-gray-500'}`}>
                <span>{location ? '✅' : locating ? '⏳' : '📍'}</span>
                <span>{location ? `GPS: ${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}` : locating ? 'Obtendo localização...' : 'Localização não obtida'}</span>
                {!location && !locating && (
                  <button onClick={getLocation} className="ml-auto text-orange-500 font-medium text-xs hover:underline">Tentar novamente</button>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">PDV *</label>
                <select value={checkinForm.pdv_id} onChange={e => setCheckinForm(f => ({ ...f, pdv_id: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
                  <option value="">Selecione o PDV</option>
                  {pdvs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Observações</label>
                <textarea value={checkinForm.notes} onChange={e => setCheckinForm(f => ({ ...f, notes: e.target.value }))}
                  rows={3} className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 resize-none"
                  placeholder="Anotações sobre a visita..." />
              </div>
            </div>
            <div className="px-6 pb-6 flex gap-3">
              <button onClick={() => setShowCheckin(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors">
                Cancelar
              </button>
              <button onClick={doCheckin} disabled={saving || !checkinForm.pdv_id}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold transition-colors">
                {saving ? 'Registrando...' : '📍 Fazer Check-in'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Visit Detail Modal */}
      {selectedVisit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSelectedVisit(null)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Detalhes da Visita</h2>
              <button onClick={() => setSelectedVisit(null)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="p-6 space-y-3">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><p className="text-xs text-gray-400 mb-0.5">PDV</p><p className="font-medium text-gray-900">{selectedVisit.pdv_name}</p></div>
                <div><p className="text-xs text-gray-400 mb-0.5">Promotor</p><p className="font-medium text-gray-900">{selectedVisit.promotor_name}</p></div>
                <div><p className="text-xs text-gray-400 mb-0.5">Check-in</p><p className="font-medium text-gray-900">{fmt(selectedVisit.check_in_at)}</p></div>
                <div><p className="text-xs text-gray-400 mb-0.5">Check-out</p><p className="font-medium text-gray-900">{selectedVisit.check_out_at ? fmt(selectedVisit.check_out_at) : '—'}</p></div>
                <div><p className="text-xs text-gray-400 mb-0.5">Duração</p><p className="font-medium text-gray-900">{fmtDur(selectedVisit.duration_min)}</p></div>
                <div><p className="text-xs text-gray-400 mb-0.5">Score</p><p className={`font-bold ${selectedVisit.score !== null ? (selectedVisit.score >= 80 ? 'text-green-600' : selectedVisit.score >= 60 ? 'text-yellow-600' : 'text-red-600') : 'text-gray-400'}`}>{selectedVisit.score !== null ? `${selectedVisit.score}%` : '—'}</p></div>
              </div>
              {selectedVisit.notes && (
                <div><p className="text-xs text-gray-400 mb-0.5">Observações</p><p className="text-sm text-gray-700 bg-gray-50 rounded-lg p-3">{selectedVisit.notes}</p></div>
              )}
              {selectedVisit.lat_in && (
                <div><p className="text-xs text-gray-400 mb-0.5">Localização</p>
                  <a href={`https://maps.google.com/?q=${selectedVisit.lat_in},${selectedVisit.lng_in}`} target="_blank" rel="noopener noreferrer"
                    className="text-sm text-orange-500 hover:underline">📍 Ver no mapa</a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
