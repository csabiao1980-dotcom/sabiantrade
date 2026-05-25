'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase'

interface Pillar {
  id: string
  name: string
  description: string | null
  weight: number
  max_score: number
  order_index: number
}

interface Score {
  id: string
  pdv_name: string
  promotor_name: string
  total_score: number
  scored_at: string
  pillar_scores: Record<string, number>
}

export default function LojaPerfeitaPage() {
  const supabase = createClient()
  const [pillars, setPillars] = useState<Pillar[]>([])
  const [scores, setScores] = useState<Score[]>([])
  const [loading, setLoading] = useState(true)
  const [showScoreModal, setShowScoreModal] = useState(false)
  const [pdvs, setPdvs] = useState<{ id: string; name: string }[]>([])
  const [form, setForm] = useState<{ pdv_id: string; pillarScores: Record<string, number>; notes: string }>({ pdv_id: '', pillarScores: {}, notes: '' })
  const [saving, setSaving] = useState(false)
  const [topPdvs, setTopPdvs] = useState<{ name: string; avg: number }[]>([])

  useEffect(() => {
    loadAll()
  }, [])

  async function loadAll() {
    setLoading(true)
    const [{ data: cfg }, { data: scoreData }, { data: pdvData }] = await Promise.all([
      supabase.from('perfect_store_config').select('*').order('order_index'),
      supabase.from('perfect_store_scores')
        .select('id, total_score, scored_at, pillar_scores, pdvs(name), profiles(full_name)')
        .order('scored_at', { ascending: false })
        .limit(20),
      supabase.from('pdvs').select('id, name').eq('active', true).order('name'),
    ])
    setPillars(cfg ?? [])
    setScores((scoreData ?? []).map((s: any) => ({
      id: s.id,
      pdv_name: s.pdvs?.name ?? '—',
      promotor_name: s.profiles?.full_name ?? '—',
      total_score: s.total_score,
      scored_at: s.scored_at,
      pillar_scores: s.pillar_scores ?? {},
    })))
    setPdvs(pdvData ?? [])

    // Top PDVs
    const map: Record<string, number[]> = {}
    ;(scoreData ?? []).forEach((s: any) => {
      const n = s.pdvs?.name ?? '—'
      if (!map[n]) map[n] = []
      map[n].push(s.total_score)
    })
    const top = Object.entries(map)
      .map(([name, arr]) => ({ name, avg: Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) }))
      .sort((a, b) => b.avg - a.avg)
      .slice(0, 5)
    setTopPdvs(top)
    setLoading(false)
  }

  function openScore() {
    const init: Record<string, number> = {}
    pillars.forEach(p => { init[p.id] = 0 })
    setForm({ pdv_id: '', pillarScores: init, notes: '' })
    setShowScoreModal(true)
  }

  async function saveScore() {
    if (!form.pdv_id) return
    setSaving(true)
    const { data: user } = await supabase.auth.getUser()
    const total = Math.round(
      pillars.reduce((acc, p) => acc + ((form.pillarScores[p.id] ?? 0) / p.max_score) * p.weight, 0)
    )
    await supabase.from('perfect_store_scores').insert({
      pdv_id: form.pdv_id,
      scored_by: user.user!.id,
      total_score: Math.min(total, 100),
      pillar_scores: form.pillarScores,
      scored_at: new Date().toISOString(),
      notes: form.notes || null,
    })
    setSaving(false)
    setShowScoreModal(false)
    loadAll()
  }

  const scoreColor = (s: number) => s >= 80 ? 'text-green-600' : s >= 60 ? 'text-yellow-600' : 'text-red-500'
  const scoreBg = (s: number) => s >= 80 ? 'bg-green-500' : s >= 60 ? 'bg-yellow-400' : 'bg-red-400'

  const avgScore = scores.length > 0
    ? Math.round(scores.reduce((a, b) => a + b.total_score, 0) / scores.length)
    : 0

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Loja Perfeita</h1>
          <p className="text-sm text-gray-500">Avaliação dos 9 pilares de execução SABIAN</p>
        </div>
        <button onClick={openScore}
          className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
          🏆 Nova Avaliação
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Média Geral', value: `${avgScore}%`, icon: '🏆', color: scoreBg(avgScore) },
          { label: 'Avaliações', value: scores.length, icon: '📋', color: 'bg-blue-500' },
          { label: 'Pilares', value: pillars.length, icon: '📊', color: 'bg-purple-500' },
          { label: 'PDVs Avaliados', value: topPdvs.length, icon: '🏪', color: 'bg-green-500' },
        ].map(card => (
          <div key={card.label} className="bg-white rounded-2xl border border-gray-100 p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">{card.label}</p>
                <p className="text-3xl font-bold text-gray-900 mt-1">{card.value}</p>
              </div>
              <div className={`w-10 h-10 rounded-xl ${card.color} flex items-center justify-center text-lg`}>{card.icon}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Pillars */}
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-50">
            <h2 className="font-semibold text-gray-900">Pilares de Avaliação</h2>
          </div>
          {loading ? (
            <div className="p-5 space-y-3">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="animate-pulse h-10 bg-gray-50 rounded" />)}</div>
          ) : (
            <div className="divide-y divide-gray-50">
              {pillars.map(p => (
                <div key={p.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="w-7 h-7 rounded-full bg-orange-100 flex items-center justify-center text-xs font-bold text-orange-600 shrink-0">
                    {p.order_index + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900">{p.name}</p>
                    <p className="text-xs text-gray-400">Peso: {p.weight} · Max: {p.max_score} pts</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Scores */}
        <div className="lg:col-span-2 space-y-4">
          {/* Top PDVs */}
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-50">
              <h2 className="font-semibold text-gray-900">Top 5 PDVs</h2>
            </div>
            {loading ? (
              <div className="p-5 space-y-3">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="animate-pulse h-8 bg-gray-50 rounded" />)}</div>
            ) : topPdvs.length === 0 ? (
              <div className="p-8 text-center text-gray-400 text-sm">Sem dados ainda</div>
            ) : (
              <div className="divide-y divide-gray-50">
                {topPdvs.map((pdv, i) => (
                  <div key={pdv.name} className="flex items-center gap-3 px-5 py-3">
                    <span className="text-sm font-bold text-gray-400 w-5">#{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{pdv.name}</p>
                      <div className="w-full bg-gray-100 rounded-full h-1.5 mt-1.5">
                        <div className={`h-1.5 rounded-full ${scoreBg(pdv.avg)} transition-all`} style={{ width: `${pdv.avg}%` }} />
                      </div>
                    </div>
                    <span className={`text-sm font-bold ${scoreColor(pdv.avg)}`}>{pdv.avg}%</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Latest Evaluations */}
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-50">
              <h2 className="font-semibold text-gray-900">Avaliações Recentes</h2>
            </div>
            {loading ? (
              <div className="p-5 space-y-3">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="animate-pulse h-14 bg-gray-50 rounded" />)}</div>
            ) : scores.length === 0 ? (
              <div className="p-10 text-center text-gray-400">
                <p className="text-3xl mb-2">🏆</p>
                <p className="text-sm">Nenhuma avaliação ainda</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-50">
                {scores.slice(0, 8).map(s => (
                  <div key={s.id} className="flex items-center gap-4 px-5 py-3 hover:bg-gray-50 transition-colors">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-white text-lg font-bold ${scoreBg(s.total_score)}`}>
                      {s.total_score}%
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900">{s.pdv_name}</p>
                      <p className="text-xs text-gray-400">{s.promotor_name} · {new Date(s.scored_at).toLocaleDateString('pt-BR')}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Score Modal */}
      {showScoreModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowScoreModal(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Nova Avaliação — Loja Perfeita</h2>
              <button onClick={() => setShowScoreModal(false)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="p-6 space-y-5">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">PDV *</label>
                <select value={form.pdv_id} onChange={e => setForm(f => ({ ...f, pdv_id: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
                  <option value="">Selecione o PDV</option>
                  {pdvs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>

              <div className="space-y-4">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Pontuação por Pilar</p>
                {pillars.map(p => (
                  <div key={p.id}>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-sm font-medium text-gray-800">{p.name}</label>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-orange-600">{form.pillarScores[p.id] ?? 0}</span>
                        <span className="text-xs text-gray-400">/ {p.max_score}</span>
                      </div>
                    </div>
                    <input type="range" min={0} max={p.max_score} step={1}
                      value={form.pillarScores[p.id] ?? 0}
                      onChange={e => setForm(f => ({ ...f, pillarScores: { ...f.pillarScores, [p.id]: parseInt(e.target.value) } }))}
                      className="w-full accent-orange-500" />
                    {p.description && <p className="text-xs text-gray-400 mt-0.5">{p.description}</p>}
                  </div>
                ))}
              </div>

              {/* Live score preview */}
              <div className="bg-orange-50 rounded-xl p-4 text-center">
                <p className="text-xs text-gray-500 mb-1">Score Total Estimado</p>
                <p className={`text-3xl font-bold ${scoreColor(Math.min(Math.round(pillars.reduce((acc, p) => acc + ((form.pillarScores[p.id] ?? 0) / p.max_score) * p.weight, 0)), 100))}`}>
                  {Math.min(Math.round(pillars.reduce((acc, p) => acc + ((form.pillarScores[p.id] ?? 0) / p.max_score) * p.weight, 0)), 100)}%
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Observações</label>
                <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 resize-none" />
              </div>
            </div>
            <div className="sticky bottom-0 bg-white px-6 py-4 border-t border-gray-100 flex gap-3">
              <button onClick={() => setShowScoreModal(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={saveScore} disabled={saving || !form.pdv_id}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold">
                {saving ? 'Salvando...' : 'Salvar Avaliação'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
