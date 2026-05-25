'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase'

interface VisitData { date: string; count: number }
interface ChannelData { channel: string; count: number; avg_score: number }
interface PromotorData { id: string; name: string; visits: number; avg_score: number | null; pdvs: string[] }
interface ClientCoverageData {
  client_id: string; client_name: string
  pdv_count: number; pdvs_visited: number
  promotores: string[]; visit_count: number; avg_score: number | null
}
interface PromotorPdvData {
  promotor_id: string; promotor_name: string
  pdv_id: string; pdv_name: string; client_name: string | null
  visit_count: number; last_visit: string | null; avg_score: number | null
}
interface VisitHistoryData {
  promotor_name: string; pdv_name: string; client_name: string | null
  check_in_at: string; duration_min: number | null; score: number | null; status: string
}

type ReportTab = 'visitas' | 'canal' | 'promotor' | 'cobertura' | 'historico'

export default function RelatoriosPage() {
  const supabase = createClient()
  const [period, setPeriod] = useState<30 | 60 | 90>(30)
  const [loading, setLoading] = useState(true)
  const [loadingExtra, setLoadingExtra] = useState(false)
  const [visitsByDay, setVisitsByDay] = useState<VisitData[]>([])
  const [byChannel, setByChannel] = useState<ChannelData[]>([])
  const [byPromotor, setByPromotor] = useState<PromotorData[]>([])
  const [clientCoverage, setClientCoverage] = useState<ClientCoverageData[]>([])
  const [promotorPdvs, setPromotorPdvs] = useState<PromotorPdvData[]>([])
  const [visitHistory, setVisitHistory] = useState<VisitHistoryData[]>([])
  const [kpis, setKpis] = useState({ totalVisits: 0, completedVisits: 0, avgScore: 0, pdvsCovered: 0, totalHours: 0, alertsResolved: 0 })
  const [activeReport, setActiveReport] = useState<ReportTab>('visitas')
  const [filterPromotor, setFilterPromotor] = useState('')

  useEffect(() => { loadData() }, [period])
  useEffect(() => {
    if (activeReport === 'cobertura') loadCoverage()
    if (activeReport === 'historico') loadHistory()
  }, [activeReport, period])

  async function loadData() {
    setLoading(true)
    const from = new Date(); from.setDate(from.getDate() - period)
    const fromISO = from.toISOString()

    const [{ data: visits }, { data: scores }, { count: alertsResolved }] = await Promise.all([
      supabase.from('visits')
        .select('id, status, check_in_at, score, duration_min, pdv_id, promotor_id, pdvs(name, channel), profiles(full_name)')
        .gte('check_in_at', fromISO),
      supabase.from('perfect_store_scores').select('total_score, pdv_id').gte('scored_at', fromISO),
      supabase.from('alerts').select('*', { count: 'exact', head: true }).eq('status', 'resolved').gte('resolved_at', fromISO),
    ])

    const all = visits ?? []
    const completed = all.filter((v: any) => v.status === 'completed')
    const allScores = completed.filter((v: any) => v.score).map((v: any) => v.score as number)
    const avgScore = allScores.length ? Math.round(allScores.reduce((a: number, b: number) => a + b, 0) / allScores.length) : 0
    const totalHours = Math.round(completed.reduce((a: number, v: any) => a + (v.duration_min ?? 0), 0) / 60)
    const pdvsCovered = new Set(all.map((v: any) => v.pdv_id)).size

    setKpis({ totalVisits: all.length, completedVisits: completed.length, avgScore, pdvsCovered, totalHours, alertsResolved: alertsResolved ?? 0 })

    // Visitas por dia
    const dayMap: Record<string, number> = {}
    all.forEach((v: any) => { const d = v.check_in_at.slice(0, 10); dayMap[d] = (dayMap[d] ?? 0) + 1 })
    const days: VisitData[] = []
    for (let i = Math.min(period, 30) - 1; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i)
      const key = d.toISOString().slice(0, 10)
      days.push({ date: key, count: dayMap[key] ?? 0 })
    }
    setVisitsByDay(days)

    // Por canal
    const chMap: Record<string, { count: number; scores: number[] }> = {}
    all.forEach((v: any) => {
      const ch = (v.pdvs as any)?.channel ?? 'Sem canal'
      if (!chMap[ch]) chMap[ch] = { count: 0, scores: [] }
      chMap[ch].count++
      if (v.score) chMap[ch].scores.push(v.score)
    })
    setByChannel(Object.entries(chMap).map(([channel, d]) => ({
      channel, count: d.count,
      avg_score: d.scores.length ? Math.round(d.scores.reduce((a: number, b: number) => a + b, 0) / d.scores.length) : 0
    })).sort((a, b) => b.count - a.count))

    // Por promotor com PDVs únicos
    const promMap: Record<string, { name: string; visits: number; scores: number[]; pdvs: Set<string> }> = {}
    all.forEach((v: any) => {
      const pid = v.promotor_id
      const name = (v.profiles as any)?.full_name ?? '—'
      if (!promMap[pid]) promMap[pid] = { name, visits: 0, scores: [], pdvs: new Set() }
      promMap[pid].visits++
      if (v.score) promMap[pid].scores.push(v.score)
      if (v.pdv_id) promMap[pid].pdvs.add(v.pdv_id)
    })
    setByPromotor(Object.entries(promMap).map(([id, d]) => ({
      id, name: d.name, visits: d.visits,
      avg_score: d.scores.length ? Math.round(d.scores.reduce((a: number, b: number) => a + b, 0) / d.scores.length) : null,
      pdvs: Array.from(d.pdvs),
    })).sort((a, b) => b.visits - a.visits))

    // PDVs por promotor (para aba cobertura)
    const pdvRows: PromotorPdvData[] = []
    all.forEach((v: any) => {
      const key = `${v.promotor_id}_${v.pdv_id}`
      const existing = pdvRows.find(r => r.promotor_id === v.promotor_id && r.pdv_id === v.pdv_id)
      if (existing) {
        existing.visit_count++
        if (!existing.last_visit || v.check_in_at > existing.last_visit) existing.last_visit = v.check_in_at
        if (v.score) existing.avg_score = v.score
      } else {
        pdvRows.push({
          promotor_id: v.promotor_id,
          promotor_name: (v.profiles as any)?.full_name ?? '—',
          pdv_id: v.pdv_id,
          pdv_name: (v.pdvs as any)?.name ?? '—',
          client_name: null,
          visit_count: 1,
          last_visit: v.check_in_at,
          avg_score: v.score ?? null,
        })
      }
    })
    setPromotorPdvs(pdvRows.sort((a, b) => b.visit_count - a.visit_count))
    setLoading(false)
  }

  async function loadCoverage() {
    setLoadingExtra(true)
    const from = new Date(); from.setDate(from.getDate() - period)
    const fromISO = from.toISOString()

    const [{ data: clients }, { data: visits }] = await Promise.all([
      supabase.from('clients').select('id, name, pdvs(id, name)'),
      supabase.from('visits').select('pdv_id, promotor_id, score, profiles(full_name)').gte('check_in_at', fromISO),
    ])

    const visitsByPdv: Record<string, { promotores: Set<string>; count: number; scores: number[] }> = {}
    ;(visits ?? []).forEach((v: any) => {
      if (!visitsByPdv[v.pdv_id]) visitsByPdv[v.pdv_id] = { promotores: new Set(), count: 0, scores: [] }
      visitsByPdv[v.pdv_id].count++
      if (v.promotor_id) visitsByPdv[v.pdv_id].promotores.add((v.profiles as any)?.full_name ?? v.promotor_id)
      if (v.score) visitsByPdv[v.pdv_id].scores.push(v.score)
    })

    const coverage: ClientCoverageData[] = (clients ?? []).map((c: any) => {
      const pdvList: any[] = c.pdvs ?? []
      const allProms = new Set<string>()
      let totalVisits = 0, pdvsVisited = 0, allScores: number[] = []
      pdvList.forEach(pdv => {
        const d = visitsByPdv[pdv.id]
        if (d) { pdvsVisited++; totalVisits += d.count; d.promotores.forEach(p => allProms.add(p)); allScores.push(...d.scores) }
      })
      return {
        client_id: c.id, client_name: c.name,
        pdv_count: pdvList.length, pdvs_visited: pdvsVisited,
        promotores: Array.from(allProms),
        visit_count: totalVisits,
        avg_score: allScores.length ? Math.round(allScores.reduce((a, b) => a + b, 0) / allScores.length) : null,
      }
    }).sort((a, b) => b.visit_count - a.visit_count)
    setClientCoverage(coverage)
    setLoadingExtra(false)
  }

  async function loadHistory() {
    setLoadingExtra(true)
    const from = new Date(); from.setDate(from.getDate() - period)
    const { data } = await supabase.from('visits')
      .select('check_in_at, duration_min, score, status, profiles(full_name), pdvs(name, clients(name))')
      .gte('check_in_at', from.toISOString())
      .order('check_in_at', { ascending: false })
      .limit(200)
    setVisitHistory((data ?? []).map((v: any) => ({
      promotor_name: v.profiles?.full_name ?? '—',
      pdv_name: v.pdvs?.name ?? '—',
      client_name: v.pdvs?.clients?.name ?? null,
      check_in_at: v.check_in_at,
      duration_min: v.duration_min,
      score: v.score,
      status: v.status,
    })))
    setLoadingExtra(false)
  }

  const promotorNames = [...new Set(byPromotor.map(p => p.name))]
  const maxDayCount = Math.max(...visitsByDay.map(d => d.count), 1)
  const maxChannelCount = Math.max(...byChannel.map(d => d.count), 1)
  const scoreColor = (s: number | null) => !s ? 'text-gray-400' : s >= 80 ? 'text-green-600' : s >= 60 ? 'text-yellow-600' : 'text-red-500'
  const scoreBg = (s: number) => s >= 80 ? 'bg-green-500' : s >= 60 ? 'bg-yellow-400' : 'bg-red-400'
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
  const fmtDur = (m: number | null) => !m ? '—' : m >= 60 ? `${Math.floor(m/60)}h${m%60>0?` ${m%60}min`:''}` : `${m}min`

  const filteredHistory = filterPromotor
    ? visitHistory.filter(v => v.promotor_name === filterPromotor)
    : visitHistory

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Relatórios</h1>
          <p className="text-sm text-gray-500">Análise de performance e cobertura de promotores</p>
        </div>
        <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
          {([30, 60, 90] as const).map(p => (
            <button key={p} onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${period === p ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
              {p} dias
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          { label: 'Total de Visitas',   value: kpis.totalVisits,     sub: `${kpis.completedVisits} concluídas`, icon: '📍', color: 'bg-blue-500' },
          { label: 'Score Médio',        value: `${kpis.avgScore}%`,  sub: 'nas visitas avaliadas',              icon: '⭐', color: scoreBg(kpis.avgScore) },
          { label: 'PDVs Cobertos',      value: kpis.pdvsCovered,     sub: 'PDVs únicos visitados',              icon: '🏪', color: 'bg-green-500' },
          { label: 'Horas em Campo',     value: `${kpis.totalHours}h`,sub: 'tempo total em visitas',             icon: '⏱️', color: 'bg-purple-500' },
          { label: 'Alertas Resolvidos', value: kpis.alertsResolved,  sub: 'no período',                        icon: '✅', color: 'bg-emerald-500' },
          { label: 'Taxa de Conclusão',  value: `${kpis.totalVisits > 0 ? Math.round((kpis.completedVisits / kpis.totalVisits) * 100) : 0}%`, sub: 'visitas concluídas', icon: '📊', color: 'bg-orange-500' },
        ].map(c => (
          <div key={c.label} className="bg-white rounded-2xl border border-gray-100 p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">{c.label}</p>
                <p className="text-3xl font-bold text-gray-900 mt-1">{loading ? '...' : c.value}</p>
                <p className="text-xs text-gray-400 mt-0.5">{c.sub}</p>
              </div>
              <div className={`w-10 h-10 rounded-xl ${c.color} flex items-center justify-center text-lg`}>{c.icon}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 overflow-x-auto">
        {([
          { key: 'visitas',   label: '📅 Por dia' },
          { key: 'canal',     label: '🏪 Por canal' },
          { key: 'promotor',  label: '👤 Por promotor' },
          { key: 'cobertura', label: '🏢 Cobertura de clientes' },
          { key: 'historico', label: '📋 Histórico de visitas' },
        ] as const).map(tab => (
          <button key={tab.key} onClick={() => setActiveReport(tab.key)}
            className={`px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${activeReport === tab.key ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* ===== Visitas por Dia ===== */}
      {activeReport === 'visitas' && (
        <div className="bg-white rounded-2xl border border-gray-100 p-5">
          <h2 className="font-semibold text-gray-900 mb-4">Visitas por Dia (últimos {Math.min(period, 30)} dias)</h2>
          {loading ? <div className="animate-pulse h-40 bg-gray-50 rounded-xl" /> : (
            <div className="flex items-end gap-1 h-40">
              {visitsByDay.map(d => (
                <div key={d.date} className="flex-1 flex flex-col items-center gap-1 group">
                  <div className="relative w-full flex items-end justify-center" style={{ height: '120px' }}>
                    <div className="w-full bg-orange-400 hover:bg-orange-500 rounded-t transition-all"
                      style={{ height: `${(d.count / maxDayCount) * 100}%`, minHeight: d.count > 0 ? '4px' : '0' }}
                      title={`${d.count} visitas`} />
                  </div>
                  <span className="text-xs text-gray-400 rotate-45 origin-left" style={{ fontSize: '9px' }}>
                    {new Date(d.date + 'T00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===== Por Canal ===== */}
      {activeReport === 'canal' && (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-50"><h2 className="font-semibold text-gray-900">Desempenho por Canal</h2></div>
          {loading ? <div className="p-5 space-y-3">{Array.from({length:4}).map((_,i)=><div key={i} className="animate-pulse h-14 bg-gray-50 rounded"/>)}</div>
           : byChannel.length === 0 ? <div className="p-10 text-center text-gray-400 text-sm">Sem dados no período</div>
           : (
            <div className="divide-y divide-gray-50">
              {byChannel.map(c => (
                <div key={c.channel} className="flex items-center gap-4 px-5 py-4">
                  <div className="flex-1">
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-sm font-medium text-gray-900">{c.channel}</p>
                      <div className="flex items-center gap-4">
                        <span className="text-xs text-gray-400">{c.count} visitas</span>
                        <span className={`text-sm font-bold ${scoreColor(c.avg_score)}`}>{c.avg_score}%</span>
                      </div>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-2">
                      <div className="h-2 bg-orange-400 rounded-full" style={{ width: `${(c.count / maxChannelCount) * 100}%` }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===== Por Promotor ===== */}
      {activeReport === 'promotor' && (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-50"><h2 className="font-semibold text-gray-900">Ranking de Promotores</h2></div>
          {loading ? <div className="p-5 space-y-3">{Array.from({length:5}).map((_,i)=><div key={i} className="animate-pulse h-14 bg-gray-50 rounded"/>)}</div>
           : byPromotor.length === 0 ? <div className="p-10 text-center text-gray-400 text-sm">Sem dados no período</div>
           : (
            <div className="divide-y divide-gray-50">
              {byPromotor.map((p, i) => (
                <div key={p.id} className="flex items-center gap-4 px-5 py-4">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${i===0?'bg-yellow-100 text-yellow-700':i===1?'bg-gray-100 text-gray-600':i===2?'bg-orange-100 text-orange-600':'bg-gray-50 text-gray-400'}`}>{i+1}</div>
                  <div className="w-9 h-9 rounded-full bg-orange-100 flex items-center justify-center text-xs font-bold text-orange-600 shrink-0">
                    {p.name.split(' ').map(n=>n[0]).join('').slice(0,2).toUpperCase()}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-900">{p.name}</p>
                    <p className="text-xs text-gray-400">{p.visits} visita{p.visits!==1?'s':''} · {p.pdvs.length} PDV{p.pdvs.length!==1?'s':''} únicos</p>
                  </div>
                  <span className={`text-sm font-bold ${scoreColor(p.avg_score)}`}>
                    {p.avg_score !== null ? `${p.avg_score}%` : '—'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===== Cobertura de Clientes ===== */}
      {activeReport === 'cobertura' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-50">
              <h2 className="font-semibold text-gray-900">Cobertura de Clientes por Promotor</h2>
              <p className="text-xs text-gray-400 mt-0.5">Quais clientes estão sendo visitados e por quem</p>
            </div>
            {loadingExtra ? <div className="p-5 space-y-3">{Array.from({length:5}).map((_,i)=><div key={i} className="animate-pulse h-16 bg-gray-50 rounded"/>)}</div>
             : clientCoverage.length === 0 ? <div className="p-10 text-center text-gray-400 text-sm">Sem dados no período. Vincule clientes aos PDVs para ver a cobertura.</div>
             : (
              <div className="divide-y divide-gray-50">
                {clientCoverage.map(c => (
                  <div key={c.client_id} className="px-5 py-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-medium text-gray-900">{c.client_name}</p>
                          {c.pdvs_visited === 0 && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-600 font-medium">Sem visitas</span>
                          )}
                          {c.pdvs_visited > 0 && c.pdvs_visited < c.pdv_count && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-700 font-medium">Cobertura parcial</span>
                          )}
                          {c.pdvs_visited > 0 && c.pdvs_visited >= c.pdv_count && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700 font-medium">Cobertura total</span>
                          )}
                        </div>
                        <p className="text-xs text-gray-400 mt-0.5">
                          {c.pdvs_visited}/{c.pdv_count} PDVs visitados · {c.visit_count} visitas
                          {c.promotores.length > 0 && <> · Promotores: <span className="text-gray-600">{c.promotores.join(', ')}</span></>}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className={`text-lg font-bold ${scoreColor(c.avg_score)}`}>
                          {c.avg_score !== null ? `${c.avg_score}%` : '—'}
                        </p>
                        <p className="text-xs text-gray-400">score médio</p>
                      </div>
                    </div>
                    {c.pdv_count > 0 && (
                      <div className="mt-2 w-full bg-gray-100 rounded-full h-1.5">
                        <div className={`h-1.5 rounded-full ${c.pdvs_visited===0?'bg-red-300':c.pdvs_visited<c.pdv_count?'bg-yellow-400':'bg-green-500'}`}
                          style={{ width: `${c.pdv_count > 0 ? (c.pdvs_visited / c.pdv_count) * 100 : 0}%` }} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* PDVs por Promotor */}
          {promotorPdvs.length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-50">
                <h2 className="font-semibold text-gray-900">PDVs Visitados por Promotor</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                      <th className="text-left px-5 py-3 font-medium">Promotor</th>
                      <th className="text-left px-5 py-3 font-medium">PDV</th>
                      <th className="text-center px-5 py-3 font-medium hidden md:table-cell">Visitas</th>
                      <th className="text-center px-5 py-3 font-medium hidden lg:table-cell">Última visita</th>
                      <th className="text-center px-5 py-3 font-medium hidden lg:table-cell">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {promotorPdvs.slice(0, 50).map((r, i) => (
                      <tr key={i} className="hover:bg-gray-50/60">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-orange-100 flex items-center justify-center text-xs font-bold text-orange-600 shrink-0">
                              {r.promotor_name.split(' ').map(n=>n[0]).join('').slice(0,2).toUpperCase()}
                            </div>
                            <span className="text-sm text-gray-700">{r.promotor_name}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3 font-medium text-gray-900">{r.pdv_name}</td>
                        <td className="px-5 py-3 text-center hidden md:table-cell text-gray-600">{r.visit_count}</td>
                        <td className="px-5 py-3 text-center hidden lg:table-cell text-gray-500 text-xs">{r.last_visit ? fmtDate(r.last_visit) : '—'}</td>
                        <td className={`px-5 py-3 text-center hidden lg:table-cell font-bold ${scoreColor(r.avg_score)}`}>
                          {r.avg_score !== null ? `${r.avg_score}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===== Histórico de Visitas ===== */}
      {activeReport === 'historico' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <select value={filterPromotor} onChange={e => setFilterPromotor(e.target.value)}
              className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-300">
              <option value="">Todos os promotores</option>
              {promotorNames.map(n => <option key={n} value={n}>{n}</option>)}
            </select>
            <p className="text-xs text-gray-400">{filteredHistory.length} visitas</p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            {loadingExtra ? <div className="p-5 space-y-3">{Array.from({length:6}).map((_,i)=><div key={i} className="animate-pulse h-12 bg-gray-50 rounded"/>)}</div>
             : filteredHistory.length === 0 ? <div className="p-10 text-center text-gray-400 text-sm">Sem visitas no período</div>
             : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                      <th className="text-left px-5 py-3 font-medium">Promotor</th>
                      <th className="text-left px-5 py-3 font-medium">PDV</th>
                      <th className="text-left px-5 py-3 font-medium hidden sm:table-cell">Cliente</th>
                      <th className="text-center px-5 py-3 font-medium">Data</th>
                      <th className="text-center px-5 py-3 font-medium hidden md:table-cell">Duração</th>
                      <th className="text-center px-5 py-3 font-medium hidden lg:table-cell">Score</th>
                      <th className="text-center px-5 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filteredHistory.map((v, i) => (
                      <tr key={i} className="hover:bg-gray-50/60">
                        <td className="px-5 py-3 font-medium text-gray-900 text-xs">{v.promotor_name}</td>
                        <td className="px-5 py-3 text-gray-700">{v.pdv_name}</td>
                        <td className="px-5 py-3 text-gray-500 text-xs hidden sm:table-cell">{v.client_name ?? '—'}</td>
                        <td className="px-5 py-3 text-center text-xs text-gray-500">{fmtDate(v.check_in_at)}</td>
                        <td className="px-5 py-3 text-center text-xs text-gray-500 hidden md:table-cell">{fmtDur(v.duration_min)}</td>
                        <td className={`px-5 py-3 text-center text-xs font-bold hidden lg:table-cell ${scoreColor(v.score)}`}>
                          {v.score !== null ? `${v.score}%` : '—'}
                        </td>
                        <td className="px-5 py-3 text-center">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${v.status === 'completed' ? 'bg-green-100 text-green-700' : v.status === 'in_progress' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'}`}>
                            {v.status === 'completed' ? 'Concluída' : v.status === 'in_progress' ? 'Em curso' : v.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
