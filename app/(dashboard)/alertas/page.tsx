'use client'
import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase'

interface Alert {
  id: string
  title: string
  description: string | null
  alert_type: string
  severity: string
  status: string
  pdv_name: string | null
  promotor_name: string | null
  created_at: string
  resolved_at: string | null
  resolution_notes: string | null
}

export default function AlertasPage() {
  const supabase = createClient()
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState('open')
  const [filterSeverity, setFilterSeverity] = useState('')
  const [selected, setSelected] = useState<Alert | null>(null)
  const [resolveNotes, setResolveNotes] = useState('')
  const [resolving, setResolving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    let q = supabase.from('alerts')
      .select('id, title, description, alert_type, severity, status, created_at, resolved_at, resolution_notes, pdvs(name), profiles(full_name)')
      .order('created_at', { ascending: false })
    if (filterStatus) q = q.eq('status', filterStatus)
    if (filterSeverity) q = q.eq('severity', filterSeverity)
    const { data } = await q
    setAlerts((data ?? []).map((a: any) => ({
      id: a.id, title: a.title, description: a.description,
      alert_type: a.alert_type, severity: a.severity, status: a.status,
      pdv_name: a.pdvs?.name ?? null, promotor_name: a.profiles?.full_name ?? null,
      created_at: a.created_at, resolved_at: a.resolved_at, resolution_notes: a.resolution_notes,
    })))
    setLoading(false)
  }, [filterStatus, filterSeverity])

  useEffect(() => { load() }, [load])

  async function resolve(id: string) {
    setResolving(true)
    await supabase.from('alerts').update({
      status: 'resolved',
      resolved_at: new Date().toISOString(),
      resolution_notes: resolveNotes || null,
    }).eq('id', id)
    setResolving(false)
    setSelected(null)
    setResolveNotes('')
    load()
  }

  async function dismiss(id: string) {
    await supabase.from('alerts').update({ status: 'dismissed' }).eq('id', id)
    load()
  }

  const severityConfig: Record<string, { label: string; color: string; dot: string; icon: string }> = {
    critical: { label: 'Crítico', color: 'bg-red-100 text-red-800 border-red-200', dot: 'bg-red-500', icon: '🔴' },
    high: { label: 'Alto', color: 'bg-orange-100 text-orange-800 border-orange-200', dot: 'bg-orange-500', icon: '🟠' },
    medium: { label: 'Médio', color: 'bg-yellow-100 text-yellow-800 border-yellow-200', dot: 'bg-yellow-500', icon: '🟡' },
    low: { label: 'Baixo', color: 'bg-blue-100 text-blue-800 border-blue-200', dot: 'bg-blue-400', icon: '🔵' },
  }

  const typeLabel: Record<string, string> = {
    stock_out: 'Ruptura de estoque', price_deviation: 'Desvio de preço', missed_visit: 'Visita perdida',
    competitor_activity: 'Ação concorrente', shelf_life: 'Validade próxima', planogram_break: 'Quebra de planograma', custom: 'Personalizado',
  }

  const statusConfig: Record<string, { label: string; color: string }> = {
    open: { label: 'Aberto', color: 'bg-red-100 text-red-700' },
    in_progress: { label: 'Em andamento', color: 'bg-yellow-100 text-yellow-700' },
    resolved: { label: 'Resolvido', color: 'bg-green-100 text-green-700' },
    dismissed: { label: 'Descartado', color: 'bg-gray-100 text-gray-500' },
  }

  const counts = {
    open: alerts.filter(a => a.status === 'open').length,
    in_progress: alerts.filter(a => a.status === 'in_progress').length,
    critical: alerts.filter(a => a.severity === 'critical' && a.status === 'open').length,
  }

  function fmt(iso: string) {
    return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Alertas</h1>
          <p className="text-sm text-gray-500">Monitoramento e gestão de ocorrências</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Abertos', value: counts.open, color: 'bg-red-500', icon: '🔔' },
          { label: 'Em andamento', value: counts.in_progress, color: 'bg-yellow-500', icon: '⏳' },
          { label: 'Críticos', value: counts.critical, color: 'bg-red-600', icon: '🚨' },
        ].map(c => (
          <div key={c.label} className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl ${c.color} flex items-center justify-center`}>{c.icon}</div>
            <div>
              <p className="text-2xl font-bold text-gray-900">{c.value}</p>
              <p className="text-xs text-gray-400">{c.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
          {(['', 'open', 'in_progress', 'resolved', 'dismissed'] as const).map((s, i) => (
            <button key={s} onClick={() => setFilterStatus(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${filterStatus === s ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
              {['Todos', 'Abertos', 'Em andamento', 'Resolvidos', 'Descartados'][i]}
            </button>
          ))}
        </div>
        <select value={filterSeverity} onChange={e => setFilterSeverity(e.target.value)}
          className="px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
          <option value="">Toda gravidade</option>
          {Object.entries(severityConfig).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>

      {/* List */}
      <div className="space-y-3">
        {loading ? (
          Array.from({ length: 5 }).map((_, i) => <div key={i} className="animate-pulse h-20 bg-white rounded-2xl border border-gray-100" />)
        ) : alerts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 p-16 text-center text-gray-400">
            <p className="text-4xl mb-3">✅</p>
            <p className="font-medium">Nenhum alerta encontrado</p>
          </div>
        ) : (
          alerts.map(a => (
            <div key={a.id} onClick={() => setSelected(a)}
              className={`bg-white rounded-2xl border cursor-pointer hover:shadow-md transition-all p-4 ${a.severity === 'critical' && a.status === 'open' ? 'border-red-200' : 'border-gray-100'}`}>
              <div className="flex items-start gap-3">
                <span className="text-xl shrink-0 mt-0.5">{severityConfig[a.severity]?.icon ?? '⚪'}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-gray-900 leading-tight">{a.title}</p>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${statusConfig[a.status]?.color ?? 'bg-gray-100'}`}>
                      {statusConfig[a.status]?.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 mt-1.5">
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${severityConfig[a.severity]?.color ?? 'bg-gray-100'}`}>
                      {severityConfig[a.severity]?.label}
                    </span>
                    <span className="text-xs text-gray-400">{typeLabel[a.alert_type] ?? a.alert_type}</span>
                    {a.pdv_name && <span className="text-xs text-gray-400">🏪 {a.pdv_name}</span>}
                    <span className="text-xs text-gray-400">{fmt(a.created_at)}</span>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSelected(null)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-lg">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Detalhes do Alerta</h2>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-start gap-3">
                <span className="text-2xl">{severityConfig[selected.severity]?.icon}</span>
                <div>
                  <h3 className="font-semibold text-gray-900">{selected.title}</h3>
                  {selected.description && <p className="text-sm text-gray-600 mt-1">{selected.description}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><p className="text-xs text-gray-400">Gravidade</p><p className="font-medium">{severityConfig[selected.severity]?.label}</p></div>
                <div><p className="text-xs text-gray-400">Tipo</p><p className="font-medium">{typeLabel[selected.alert_type] ?? selected.alert_type}</p></div>
                <div><p className="text-xs text-gray-400">PDV</p><p className="font-medium">{selected.pdv_name ?? '—'}</p></div>
                <div><p className="text-xs text-gray-400">Criado em</p><p className="font-medium">{fmt(selected.created_at)}</p></div>
              </div>

              {selected.status === 'resolved' && selected.resolution_notes && (
                <div>
                  <p className="text-xs text-gray-400 mb-1">Resolução</p>
                  <p className="text-sm text-gray-700 bg-green-50 border border-green-100 rounded-lg p-3">{selected.resolution_notes}</p>
                </div>
              )}

              {(selected.status === 'open' || selected.status === 'in_progress') && (
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Notas de resolução</label>
                  <textarea value={resolveNotes} onChange={e => setResolveNotes(e.target.value)} rows={3}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 resize-none"
                    placeholder="Descreva como o problema foi resolvido..." />
                </div>
              )}
            </div>

            {(selected.status === 'open' || selected.status === 'in_progress') && (
              <div className="px-6 pb-6 flex gap-3">
                <button onClick={() => dismiss(selected.id)}
                  className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">
                  Descartar
                </button>
                <button onClick={() => resolve(selected.id)} disabled={resolving}
                  className="flex-1 py-2.5 bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold">
                  {resolving ? 'Resolvendo...' : '✅ Marcar como Resolvido'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
