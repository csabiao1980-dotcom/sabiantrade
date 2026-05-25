'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase'

interface KPI {
  label: string
  value: string | number
  sub: string
  icon: string
  color: string
}

interface RecentVisit {
  id: string
  pdv_name: string
  promotor_name: string
  status: string
  check_in_at: string
  score: number | null
}

interface AlertItem {
  id: string
  title: string
  severity: string
  created_at: string
}

export default function DashboardPage() {
  const supabase = createClient()
  const [kpis, setKpis] = useState<KPI[]>([])
  const [recentVisits, setRecentVisits] = useState<RecentVisit[]>([])
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState<'hoje' | 'semana' | 'mes'>('hoje')

  useEffect(() => {
    loadData()
  }, [period])

  async function loadData() {
    setLoading(true)
    const now = new Date()
    let from: string

    if (period === 'hoje') {
      from = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
    } else if (period === 'semana') {
      const d = new Date(now); d.setDate(d.getDate() - 7)
      from = d.toISOString()
    } else {
      const d = new Date(now); d.setDate(d.getDate() - 30)
      from = d.toISOString()
    }

    const [
      { count: visitCount },
      { count: pdvCount },
      { count: alertCount },
      { data: visits },
      { data: alertList },
      { data: scores },
    ] = await Promise.all([
      supabase.from('visits').select('*', { count: 'exact', head: true }).gte('check_in_at', from),
      supabase.from('pdvs').select('*', { count: 'exact', head: true }).eq('active', true),
      supabase.from('alerts').select('*', { count: 'exact', head: true }).eq('status', 'open'),
      supabase.from('visits')
        .select('id, status, check_in_at, score, pdvs(name), profiles(full_name)')
        .gte('check_in_at', from)
        .order('check_in_at', { ascending: false })
        .limit(8),
      supabase.from('alerts')
        .select('id, title, severity, created_at')
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .limit(5),
      supabase.from('perfect_store_scores')
        .select('total_score')
        .gte('scored_at', from),
    ])

    const avgScore = scores && scores.length > 0
      ? Math.round(scores.reduce((s, r) => s + (r.total_score || 0), 0) / scores.length)
      : 0

    setKpis([
      { label: 'Visitas', value: visitCount ?? 0, sub: period === 'hoje' ? 'hoje' : period === 'semana' ? 'últimos 7 dias' : 'último mês', icon: '📍', color: 'bg-blue-500' },
      { label: 'PDVs Ativos', value: pdvCount ?? 0, sub: 'cadastrados', icon: '🏪', color: 'bg-green-500' },
      { label: 'Alertas Abertos', value: alertCount ?? 0, sub: 'pendentes', icon: '🔔', color: 'bg-red-500' },
      { label: 'Loja Perfeita', value: `${avgScore}%`, sub: 'média do período', icon: '🏆', color: 'bg-orange-500' },
    ])

    setRecentVisits((visits ?? []).map((v: any) => ({
      id: v.id,
      pdv_name: v.pdvs?.name ?? '—',
      promotor_name: v.profiles?.full_name ?? '—',
      status: v.status,
      check_in_at: v.check_in_at,
      score: v.score,
    })))

    setAlerts(alertList ?? [])
    setLoading(false)
  }

  const statusBadge = (s: string) => {
    const map: Record<string, string> = {
      pending: 'bg-yellow-100 text-yellow-800',
      in_progress: 'bg-blue-100 text-blue-800',
      completed: 'bg-green-100 text-green-800',
      cancelled: 'bg-gray-100 text-gray-600',
    }
    const label: Record<string, string> = {
      pending: 'Pendente', in_progress: 'Em andamento', completed: 'Concluída', cancelled: 'Cancelada'
    }
    return <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${map[s] ?? 'bg-gray-100 text-gray-600'}`}>{label[s] ?? s}</span>
  }

  const severityDot = (s: string) => {
    const map: Record<string, string> = { critical: 'bg-red-500', high: 'bg-orange-500', medium: 'bg-yellow-500', low: 'bg-blue-400' }
    return <span className={`inline-block w-2 h-2 rounded-full mr-2 ${map[s] ?? 'bg-gray-400'}`} />
  }

  function fmt(iso: string) {
    const d = new Date(iso)
    return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500 mt-0.5">Visão geral das operações de trade marketing</p>
        </div>
        <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit">
          {(['hoje', 'semana', 'mes'] as const).map(p => (
            <button key={p} onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${period === p ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
              {p === 'hoje' ? 'Hoje' : p === 'semana' ? '7 dias' : '30 dias'}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="bg-white rounded-2xl p-5 border border-gray-100 animate-pulse h-28" />
            ))
          : kpis.map(kpi => (
              <div key={kpi.label} className="bg-white rounded-2xl p-5 border border-gray-100 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">{kpi.label}</p>
                    <p className="text-3xl font-bold text-gray-900 mt-1">{kpi.value}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{kpi.sub}</p>
                  </div>
                  <div className={`w-10 h-10 rounded-xl ${kpi.color} flex items-center justify-center text-lg`}>
                    {kpi.icon}
                  </div>
                </div>
              </div>
            ))
        }
      </div>

      {/* Two columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Visits */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-50">
            <h2 className="font-semibold text-gray-900">Visitas Recentes</h2>
            <a href="/visitas" className="text-xs text-orange-500 hover:text-orange-600 font-medium">Ver todas →</a>
          </div>
          {loading ? (
            <div className="p-5 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="animate-pulse h-10 bg-gray-50 rounded-lg" />
              ))}
            </div>
          ) : recentVisits.length === 0 ? (
            <div className="p-10 text-center text-gray-400">
              <p className="text-4xl mb-2">📍</p>
              <p className="text-sm">Nenhuma visita no período</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {recentVisits.map(v => (
                <div key={v.id} className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 transition-colors">
                  <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center text-xs font-bold text-orange-600">
                    {v.promotor_name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{v.pdv_name}</p>
                    <p className="text-xs text-gray-400">{v.promotor_name} · {fmt(v.check_in_at)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {v.score !== null && (
                      <span className={`text-xs font-bold ${v.score >= 80 ? 'text-green-600' : v.score >= 60 ? 'text-yellow-600' : 'text-red-600'}`}>
                        {v.score}%
                      </span>
                    )}
                    {statusBadge(v.status)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Open Alerts */}
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-50">
            <h2 className="font-semibold text-gray-900">Alertas Abertos</h2>
            <a href="/alertas" className="text-xs text-orange-500 hover:text-orange-600 font-medium">Ver todos →</a>
          </div>
          {loading ? (
            <div className="p-5 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="animate-pulse h-10 bg-gray-50 rounded-lg" />
              ))}
            </div>
          ) : alerts.length === 0 ? (
            <div className="p-10 text-center text-gray-400">
              <p className="text-4xl mb-2">✅</p>
              <p className="text-sm">Sem alertas abertos</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {alerts.map(a => (
                <div key={a.id} className="px-5 py-3 hover:bg-gray-50 transition-colors">
                  <div className="flex items-start gap-1">
                    {severityDot(a.severity)}
                    <p className="text-sm text-gray-800 font-medium leading-tight">{a.title}</p>
                  </div>
                  <p className="text-xs text-gray-400 mt-1 ml-4">{fmt(a.created_at)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick Access */}
      <div className="bg-white rounded-2xl border border-gray-100 p-5">
        <h2 className="font-semibold text-gray-900 mb-4">Acesso Rápido</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { href: '/visitas', icon: '📍', label: 'Nova Visita' },
            { href: '/checklists', icon: '✅', label: 'Checklist' },
            { href: '/loja-perfeita', icon: '🏆', label: 'Loja Perfeita' },
            { href: '/gondola', icon: '📸', label: 'Foto Gôndola' },
            { href: '/relatorios', icon: '📈', label: 'Relatórios' },
            { href: '/ponto', icon: '⏱️', label: 'Registrar Ponto' },
          ].map(item => (
            <a key={item.href} href={item.href}
              className="flex flex-col items-center gap-2 p-4 rounded-xl border border-gray-100 hover:border-orange-200 hover:bg-orange-50 transition-colors text-center">
              <span className="text-2xl">{item.icon}</span>
              <span className="text-xs font-medium text-gray-700">{item.label}</span>
            </a>
          ))}
        </div>
      </div>
    </div>
  )
}
