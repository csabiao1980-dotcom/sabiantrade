'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase'

interface TimeRecord {
  id: string
  date: string
  clock_in: string | null
  clock_out: string | null
  break_start: string | null
  break_end: string | null
  total_hours: number | null
  km_start: number | null
  km_end: number | null
  km_total: number | null
  notes: string | null
  promotor_name: string
  status: string
}

export default function PontoPage() {
  const supabase = createClient()
  const [records, setRecords] = useState<TimeRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [today, setToday] = useState<TimeRecord | null>(null)
  const [currentUser, setCurrentUser] = useState<string | null>(null)
  const [clock, setClock] = useState(new Date())
  const [isAdmin, setIsAdmin] = useState(false)
  const [showKm, setShowKm] = useState(false)
  const [kmForm, setKmForm] = useState({ km_start: '', km_end: '' })
  const [saving, setSaving] = useState(false)
  const [filterUser, setFilterUser] = useState('')
  const [promotors, setPromotors] = useState<{ id: string; full_name: string }[]>([])

  useEffect(() => {
    const tick = setInterval(() => setClock(new Date()), 1000)
    return () => clearInterval(tick)
  }, [])

  useEffect(() => {
    init()
  }, [])

  async function init() {
    const { data: userData } = await supabase.auth.getUser()
    if (!userData.user) return
    setCurrentUser(userData.user.id)
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', userData.user.id).single()
    const admin = profile?.role === 'admin' || profile?.role === 'supervisor'
    setIsAdmin(admin)
    if (admin) {
      const { data: proms } = await supabase.from('profiles').select('id, full_name').in('role', ['promotor', 'supervisor']).order('full_name')
      setPromotors(proms ?? [])
    }
    loadRecords(userData.user.id, admin)
  }

  async function loadRecords(userId: string, admin: boolean) {
    setLoading(true)
    const today = new Date().toISOString().slice(0, 10)

    let q = supabase.from('time_records')
      .select('id, date, clock_in, clock_out, break_start, break_end, total_hours, km_start, km_end, km_total, notes, status, profiles(full_name)')
      .order('date', { ascending: false })
      .order('clock_in', { ascending: false })
      .limit(50)

    if (!admin || !filterUser) {
      if (!admin) q = q.eq('promotor_id', userId)
    } else {
      q = q.eq('promotor_id', filterUser)
    }

    const { data } = await q
    const mapped = (data ?? []).map((r: any) => ({
      id: r.id, date: r.date, clock_in: r.clock_in, clock_out: r.clock_out,
      break_start: r.break_start, break_end: r.break_end, total_hours: r.total_hours,
      km_start: r.km_start, km_end: r.km_end, km_total: r.km_total, notes: r.notes,
      promotor_name: r.profiles?.full_name ?? '—', status: r.status,
    }))
    setRecords(mapped)

    // Today's record for current user
    const todayRecord = mapped.find(r => r.date === today && (!admin || !filterUser || r.promotor_name === userId))
    setToday(todayRecord ?? null)

    // Also get today's record for current user specifically
    if (userId) {
      const { data: todayData } = await supabase.from('time_records')
        .select('*')
        .eq('promotor_id', userId)
        .eq('date', today)
        .single()
      if (todayData) {
        setToday({
          ...todayData,
          promotor_name: '',
        } as TimeRecord)
      }
    }

    setLoading(false)
  }

  async function clockIn() {
    if (!currentUser) return
    setSaving(true)
    const now = new Date()
    await supabase.from('time_records').insert({
      promotor_id: currentUser,
      date: now.toISOString().slice(0, 10),
      clock_in: now.toISOString(),
      status: 'open',
    })
    setSaving(false)
    loadRecords(currentUser, isAdmin)
  }

  async function clockOut() {
    if (!today || !currentUser) return
    setSaving(true)
    const now = new Date()
    const inTime = today.clock_in ? new Date(today.clock_in) : null
    const breakMin = today.break_start && today.break_end
      ? (new Date(today.break_end).getTime() - new Date(today.break_start).getTime()) / 60000
      : 0
    const totalMin = inTime ? (now.getTime() - inTime.getTime()) / 60000 - breakMin : 0
    await supabase.from('time_records').update({
      clock_out: now.toISOString(),
      total_hours: Math.round(totalMin / 60 * 100) / 100,
      status: 'closed',
    }).eq('id', today.id)
    setSaving(false)
    loadRecords(currentUser, isAdmin)
  }

  async function startBreak() {
    if (!today || !currentUser) return
    await supabase.from('time_records').update({ break_start: new Date().toISOString() }).eq('id', today.id)
    loadRecords(currentUser, isAdmin)
  }

  async function endBreak() {
    if (!today || !currentUser) return
    await supabase.from('time_records').update({ break_end: new Date().toISOString() }).eq('id', today.id)
    loadRecords(currentUser, isAdmin)
  }

  async function saveKm() {
    if (!today || !currentUser) return
    setSaving(true)
    const kmStart = kmForm.km_start ? parseInt(kmForm.km_start) : null
    const kmEnd = kmForm.km_end ? parseInt(kmForm.km_end) : null
    const kmTotal = kmStart && kmEnd ? kmEnd - kmStart : null
    await supabase.from('time_records').update({ km_start: kmStart, km_end: kmEnd, km_total: kmTotal }).eq('id', today.id)
    setSaving(false)
    setShowKm(false)
    loadRecords(currentUser, isAdmin)
  }

  function fmtTime(iso: string | null) {
    if (!iso) return '—'
    return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  }
  function fmtHours(h: number | null) {
    if (!h) return '—'
    const hrs = Math.floor(h), mins = Math.round((h - hrs) * 60)
    return `${hrs}h${mins.toString().padStart(2, '0')}min`
  }

  const hasClockIn = !!today?.clock_in
  const hasClockOut = !!today?.clock_out
  const onBreak = !!today?.break_start && !today?.break_end

  const totalKm = records.reduce((a, r) => a + (r.km_total ?? 0), 0)
  const totalHours = records.reduce((a, r) => a + (r.total_hours ?? 0), 0)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Ponto</h1>
        <p className="text-sm text-gray-500">Registro de jornada e quilometragem</p>
      </div>

      {/* Clock */}
      <div className="bg-gradient-to-br from-gray-900 to-gray-800 rounded-2xl p-6 text-white">
        <div className="text-center mb-6">
          <p className="text-5xl font-mono font-bold tracking-wider">
            {clock.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </p>
          <p className="text-gray-400 mt-1">
            {clock.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-6">
          {[
            { label: 'Entrada', value: fmtTime(today?.clock_in ?? null), icon: '🟢' },
            { label: 'Intervalo', value: today?.break_start ? `${fmtTime(today.break_start)} – ${fmtTime(today.break_end ?? null)}` : '—', icon: '⏸️' },
            { label: 'Saída', value: fmtTime(today?.clock_out ?? null), icon: '🔴' },
          ].map(item => (
            <div key={item.label} className="bg-white/10 rounded-xl p-3 text-center">
              <p className="text-xs text-gray-400">{item.label}</p>
              <p className="text-sm font-semibold mt-1">{item.value}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 justify-center">
          {!hasClockIn && (
            <button onClick={clockIn} disabled={saving}
              className="bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors">
              🟢 Registrar Entrada
            </button>
          )}
          {hasClockIn && !hasClockOut && !onBreak && (
            <button onClick={startBreak} disabled={saving}
              className="bg-yellow-500 hover:bg-yellow-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors">
              ⏸️ Iniciar Intervalo
            </button>
          )}
          {hasClockIn && !hasClockOut && onBreak && (
            <button onClick={endBreak} disabled={saving}
              className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors">
              ▶️ Retornar do Intervalo
            </button>
          )}
          {hasClockIn && !hasClockOut && !onBreak && (
            <button onClick={clockOut} disabled={saving}
              className="bg-red-500 hover:bg-red-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors">
              🔴 Registrar Saída
            </button>
          )}
          {hasClockIn && (
            <button onClick={() => { setKmForm({ km_start: String(today?.km_start ?? ''), km_end: String(today?.km_end ?? '') }); setShowKm(true) }}
              className="bg-white/20 hover:bg-white/30 text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors">
              🚗 KM {today?.km_total ? `(${today.km_total} km)` : ''}
            </button>
          )}
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Horas (mês)', value: fmtHours(totalHours), icon: '⏱️', color: 'bg-blue-500' },
          { label: 'KM Rodados', value: `${totalKm} km`, icon: '🚗', color: 'bg-green-500' },
          { label: 'Dias Trabalhados', value: records.filter(r => r.status === 'closed').length, icon: '📅', color: 'bg-orange-500' },
          { label: 'Registros', value: records.length, icon: '📋', color: 'bg-purple-500' },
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

      {/* Filter (admin only) */}
      {isAdmin && (
        <select value={filterUser} onChange={e => { setFilterUser(e.target.value); if (currentUser) loadRecords(currentUser, isAdmin) }}
          className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
          <option value="">Todos os promotores</option>
          {promotors.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}
        </select>
      )}

      {/* Records Table */}
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-50">
          <h2 className="font-semibold text-gray-900">Histórico de Jornada</h2>
        </div>
        {loading ? (
          <div className="p-5 space-y-3">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="animate-pulse h-12 bg-gray-50 rounded" />)}</div>
        ) : records.length === 0 ? (
          <div className="p-10 text-center text-gray-400"><p className="text-3xl mb-2">⏱️</p><p className="text-sm">Sem registros</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                  <th className="text-left px-5 py-3 font-medium">Data</th>
                  {isAdmin && <th className="text-left px-5 py-3 font-medium hidden sm:table-cell">Promotor</th>}
                  <th className="text-left px-5 py-3 font-medium">Entrada</th>
                  <th className="text-left px-5 py-3 font-medium hidden sm:table-cell">Saída</th>
                  <th className="text-left px-5 py-3 font-medium hidden md:table-cell">Total</th>
                  <th className="text-left px-5 py-3 font-medium hidden lg:table-cell">KM</th>
                  <th className="text-left px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {records.map(r => (
                  <tr key={r.id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-5 py-3 font-medium text-gray-900">
                      {new Date(r.date + 'T00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', weekday: 'short' })}
                    </td>
                    {isAdmin && <td className="px-5 py-3 hidden sm:table-cell text-gray-600">{r.promotor_name}</td>}
                    <td className="px-5 py-3 text-gray-600">{fmtTime(r.clock_in)}</td>
                    <td className="px-5 py-3 hidden sm:table-cell text-gray-600">{fmtTime(r.clock_out)}</td>
                    <td className="px-5 py-3 hidden md:table-cell text-gray-600">{fmtHours(r.total_hours)}</td>
                    <td className="px-5 py-3 hidden lg:table-cell text-gray-600">{r.km_total ? `${r.km_total} km` : '—'}</td>
                    <td className="px-5 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${r.status === 'closed' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                        {r.status === 'closed' ? 'Fechado' : 'Aberto'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* KM Modal */}
      {showKm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowKm(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-sm p-6">
            <h2 className="font-semibold text-gray-900 mb-4">🚗 Registrar Quilometragem</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">KM Inicial (odômetro)</label>
                <input type="number" value={kmForm.km_start} onChange={e => setKmForm(f => ({ ...f, km_start: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                  placeholder="Ex: 52340" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">KM Final (odômetro)</label>
                <input type="number" value={kmForm.km_end} onChange={e => setKmForm(f => ({ ...f, km_end: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                  placeholder="Ex: 52465" />
              </div>
              {kmForm.km_start && kmForm.km_end && parseInt(kmForm.km_end) > parseInt(kmForm.km_start) && (
                <div className="bg-orange-50 rounded-xl p-3 text-center">
                  <p className="text-xs text-gray-500">Total percorrido</p>
                  <p className="text-2xl font-bold text-orange-600">{parseInt(kmForm.km_end) - parseInt(kmForm.km_start)} km</p>
                </div>
              )}
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setShowKm(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={saveKm} disabled={saving}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold">
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
