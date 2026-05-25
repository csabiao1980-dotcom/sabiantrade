'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase'

interface Opportunity {
  id: string
  title: string
  pdv_name: string
  owner_name: string
  stage: string
  temperature: string
  value: number | null
  probability: number
  expected_close: string | null
  notes: string | null
  created_at: string
}

const STAGES = ['lead', 'qualified', 'proposal', 'negotiation', 'won', 'lost'] as const
type Stage = typeof STAGES[number]

const STAGE_CONFIG: Record<Stage, { label: string; color: string; bg: string }> = {
  lead: { label: 'Lead', color: 'text-gray-700', bg: 'bg-gray-100' },
  qualified: { label: 'Qualificado', color: 'text-blue-700', bg: 'bg-blue-100' },
  proposal: { label: 'Proposta', color: 'text-purple-700', bg: 'bg-purple-100' },
  negotiation: { label: 'Negociação', color: 'text-yellow-700', bg: 'bg-yellow-100' },
  won: { label: 'Ganho', color: 'text-green-700', bg: 'bg-green-100' },
  lost: { label: 'Perdido', color: 'text-red-700', bg: 'bg-red-100' },
}

const TEMP_ICON: Record<string, string> = { hot: '🔥', warm: '🌤️', cold: '❄️' }

export default function CRMPage() {
  const supabase = createClient()
  const [opportunities, setOpportunities] = useState<Opportunity[]>([])
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<'kanban' | 'list'>('kanban')
  const [showNew, setShowNew] = useState(false)
  const [pdvs, setPdvs] = useState<{ id: string; name: string }[]>([])
  const [form, setForm] = useState({
    title: '', pdv_id: '', stage: 'lead' as Stage, temperature: 'warm',
    value: '', probability: 50, expected_close: '', notes: '',
  })
  const [saving, setSaving] = useState(false)
  const [selected, setSelected] = useState<Opportunity | null>(null)
  const [dragOver, setDragOver] = useState<Stage | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)

  useEffect(() => { loadAll() }, [])

  async function loadAll() {
    setLoading(true)
    const [{ data: ops }, { data: pdvData }] = await Promise.all([
      supabase.from('opportunities')
        .select('id, title, stage, temperature, value, probability, expected_close, notes, created_at, pdvs(name), profiles(full_name)')
        .order('created_at', { ascending: false }),
      supabase.from('pdvs').select('id, name').eq('active', true).order('name'),
    ])
    setOpportunities((ops ?? []).map((o: any) => ({
      id: o.id, title: o.title, pdv_name: o.pdvs?.name ?? '—', owner_name: o.profiles?.full_name ?? '—',
      stage: o.stage, temperature: o.temperature, value: o.value,
      probability: o.probability, expected_close: o.expected_close, notes: o.notes, created_at: o.created_at,
    })))
    setPdvs(pdvData ?? [])
    setLoading(false)
  }

  async function createOp() {
    if (!form.title || !form.pdv_id) return
    setSaving(true)
    const { data: user } = await supabase.auth.getUser()
    await supabase.from('opportunities').insert({
      title: form.title, pdv_id: form.pdv_id, stage: form.stage,
      temperature: form.temperature, value: form.value ? parseFloat(form.value) : null,
      probability: form.probability, expected_close: form.expected_close || null,
      notes: form.notes || null, owner_id: user.user!.id,
    })
    setSaving(false)
    setShowNew(false)
    setForm({ title: '', pdv_id: '', stage: 'lead', temperature: 'warm', value: '', probability: 50, expected_close: '', notes: '' })
    loadAll()
  }

  async function moveStage(id: string, stage: Stage) {
    await supabase.from('opportunities').update({ stage }).eq('id', id)
    loadAll()
  }

  const byStage = (stage: Stage) => opportunities.filter(o => o.stage === stage)

  const totalPipeline = opportunities
    .filter(o => o.stage !== 'lost' && o.stage !== 'won')
    .reduce((a, o) => a + ((o.value ?? 0) * o.probability / 100), 0)

  const wonValue = opportunities.filter(o => o.stage === 'won').reduce((a, o) => a + (o.value ?? 0), 0)

  function fmt(iso: string | null) {
    if (!iso) return '—'
    return new Date(iso + 'T00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
  }
  function fmtCurrency(v: number | null) {
    if (!v) return '—'
    return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">CRM</h1>
          <p className="text-sm text-gray-500">Funil de oportunidades e relacionamento</p>
        </div>
        <div className="flex gap-2">
          <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
            <button onClick={() => setView('kanban')} className={`px-3 py-1.5 rounded-lg text-xs font-medium ${view === 'kanban' ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}>⊟ Kanban</button>
            <button onClick={() => setView('list')} className={`px-3 py-1.5 rounded-lg text-xs font-medium ${view === 'list' ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}>≡ Lista</button>
          </div>
          <button onClick={() => setShowNew(true)}
            className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-xs font-semibold transition-colors">
            + Oportunidade
          </button>
        </div>
      </div>

      {/* Pipeline Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Pipeline Ponderado', value: fmtCurrency(Math.round(totalPipeline)), icon: '💰', color: 'bg-blue-500' },
          { label: 'Ganhos', value: fmtCurrency(wonValue), icon: '🏆', color: 'bg-green-500' },
          { label: 'Total de Ops', value: opportunities.filter(o => o.stage !== 'lost').length, icon: '📋', color: 'bg-orange-500' },
        ].map(c => (
          <div key={c.label} className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl ${c.color} flex items-center justify-center`}>{c.icon}</div>
            <div className="min-w-0">
              <p className="text-lg font-bold text-gray-900 truncate">{loading ? '...' : c.value}</p>
              <p className="text-xs text-gray-400">{c.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Kanban View */}
      {view === 'kanban' && (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {STAGES.filter(s => s !== 'won' && s !== 'lost').map(stage => (
            <div key={stage}
              onDragOver={e => { e.preventDefault(); setDragOver(stage) }}
              onDrop={e => { e.preventDefault(); if (dragging) { moveStage(dragging, stage); setDragging(null); setDragOver(null) } }}
              onDragLeave={() => setDragOver(null)}
              className={`shrink-0 w-64 rounded-2xl transition-colors ${dragOver === stage ? 'bg-orange-50 ring-2 ring-orange-300' : 'bg-gray-50'} p-3`}>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-semibold px-2 py-1 rounded-full ${STAGE_CONFIG[stage].bg} ${STAGE_CONFIG[stage].color}`}>{STAGE_CONFIG[stage].label}</span>
                </div>
                <span className="text-xs text-gray-400 font-medium">{byStage(stage).length}</span>
              </div>
              <div className="space-y-2">
                {byStage(stage).map(op => (
                  <div key={op.id}
                    draggable
                    onDragStart={() => setDragging(op.id)}
                    onClick={() => setSelected(op)}
                    className="bg-white rounded-xl border border-gray-100 p-3 cursor-pointer hover:shadow-sm transition-shadow active:opacity-70">
                    <div className="flex items-start justify-between gap-1 mb-1.5">
                      <p className="text-sm font-medium text-gray-900 leading-tight">{op.title}</p>
                      <span className="text-base shrink-0">{TEMP_ICON[op.temperature] ?? '⚪'}</span>
                    </div>
                    <p className="text-xs text-gray-400 truncate">{op.pdv_name}</p>
                    {op.value && <p className="text-xs font-semibold text-orange-600 mt-1.5">{fmtCurrency(op.value)}</p>}
                    <div className="flex items-center justify-between mt-2">
                      <div className="flex-1 bg-gray-100 rounded-full h-1.5 mr-2">
                        <div className="h-1.5 bg-orange-400 rounded-full" style={{ width: `${op.probability}%` }} />
                      </div>
                      <span className="text-xs text-gray-400">{op.probability}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}

          {/* Won & Lost columns */}
          {(['won', 'lost'] as Stage[]).map(stage => (
            <div key={stage}
              onDragOver={e => { e.preventDefault(); setDragOver(stage) }}
              onDrop={e => { e.preventDefault(); if (dragging) { moveStage(dragging, stage); setDragging(null); setDragOver(null) } }}
              onDragLeave={() => setDragOver(null)}
              className={`shrink-0 w-52 rounded-2xl transition-colors ${dragOver === stage ? 'bg-orange-50 ring-2 ring-orange-300' : 'bg-gray-50'} p-3`}>
              <div className="flex items-center justify-between mb-3">
                <span className={`text-xs font-semibold px-2 py-1 rounded-full ${STAGE_CONFIG[stage].bg} ${STAGE_CONFIG[stage].color}`}>{STAGE_CONFIG[stage].label}</span>
                <span className="text-xs text-gray-400 font-medium">{byStage(stage).length}</span>
              </div>
              <div className="space-y-2">
                {byStage(stage).map(op => (
                  <div key={op.id} onClick={() => setSelected(op)}
                    className="bg-white rounded-xl border border-gray-100 p-3 cursor-pointer hover:shadow-sm opacity-70">
                    <p className="text-xs font-medium text-gray-700">{op.title}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{op.pdv_name}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* List View */}
      {view === 'list' && (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          {loading ? (
            <div className="p-6 space-y-3">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="animate-pulse h-14 bg-gray-50 rounded" />)}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                    <th className="text-left px-5 py-3 font-medium">Oportunidade</th>
                    <th className="text-left px-5 py-3 font-medium hidden sm:table-cell">PDV</th>
                    <th className="text-left px-5 py-3 font-medium hidden md:table-cell">Valor</th>
                    <th className="text-left px-5 py-3 font-medium hidden lg:table-cell">Prob.</th>
                    <th className="text-left px-5 py-3 font-medium hidden lg:table-cell">Fechamento</th>
                    <th className="text-left px-5 py-3 font-medium">Etapa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {opportunities.map(op => (
                    <tr key={op.id} onClick={() => setSelected(op)}
                      className="hover:bg-gray-50/60 cursor-pointer transition-colors">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <span>{TEMP_ICON[op.temperature] ?? '⚪'}</span>
                          <p className="font-medium text-gray-900">{op.title}</p>
                        </div>
                      </td>
                      <td className="px-5 py-3 hidden sm:table-cell text-gray-600">{op.pdv_name}</td>
                      <td className="px-5 py-3 hidden md:table-cell text-gray-600">{fmtCurrency(op.value)}</td>
                      <td className="px-5 py-3 hidden lg:table-cell text-gray-600">{op.probability}%</td>
                      <td className="px-5 py-3 hidden lg:table-cell text-gray-500">{fmt(op.expected_close)}</td>
                      <td className="px-5 py-3">
                        <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${STAGE_CONFIG[op.stage as Stage]?.bg} ${STAGE_CONFIG[op.stage as Stage]?.color}`}>
                          {STAGE_CONFIG[op.stage as Stage]?.label}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* New Opportunity Modal */}
      {showNew && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowNew(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Nova Oportunidade</h2>
              <button onClick={() => setShowNew(false)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Título *</label>
                <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                  placeholder="Ex: Ampliação espaço gôndola SABIAN" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">PDV *</label>
                <select value={form.pdv_id} onChange={e => setForm(f => ({ ...f, pdv_id: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
                  <option value="">Selecione</option>
                  {pdvs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Etapa</label>
                  <select value={form.stage} onChange={e => setForm(f => ({ ...f, stage: e.target.value as Stage }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
                    {STAGES.map(s => <option key={s} value={s}>{STAGE_CONFIG[s].label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Temperatura</label>
                  <select value={form.temperature} onChange={e => setForm(f => ({ ...f, temperature: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
                    <option value="hot">🔥 Quente</option>
                    <option value="warm">🌤️ Morno</option>
                    <option value="cold">❄️ Frio</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Valor (R$)</label>
                  <input type="number" value={form.value} onChange={e => setForm(f => ({ ...f, value: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                    placeholder="0,00" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Probabilidade: {form.probability}%</label>
                  <input type="range" min={0} max={100} step={5} value={form.probability}
                    onChange={e => setForm(f => ({ ...f, probability: parseInt(e.target.value) }))}
                    className="w-full mt-2 accent-orange-500" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Previsão de fechamento</label>
                <input type="date" value={form.expected_close} onChange={e => setForm(f => ({ ...f, expected_close: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Notas</label>
                <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 resize-none" />
              </div>
            </div>
            <div className="sticky bottom-0 bg-white px-6 py-4 border-t border-gray-100 flex gap-3">
              <button onClick={() => setShowNew(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={createOp} disabled={saving || !form.title || !form.pdv_id}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold">
                {saving ? 'Criando...' : 'Criar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSelected(null)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span>{TEMP_ICON[selected.temperature] ?? '⚪'}</span>
                  <h2 className="font-semibold text-gray-900">{selected.title}</h2>
                </div>
                <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${STAGE_CONFIG[selected.stage as Stage]?.bg} ${STAGE_CONFIG[selected.stage as Stage]?.color}`}>
                  {STAGE_CONFIG[selected.stage as Stage]?.label}
                </span>
              </div>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><p className="text-xs text-gray-400">PDV</p><p className="font-medium">{selected.pdv_name}</p></div>
              <div><p className="text-xs text-gray-400">Responsável</p><p className="font-medium">{selected.owner_name}</p></div>
              <div><p className="text-xs text-gray-400">Valor</p><p className="font-medium">{fmtCurrency(selected.value)}</p></div>
              <div><p className="text-xs text-gray-400">Probabilidade</p><p className="font-medium">{selected.probability}%</p></div>
              <div><p className="text-xs text-gray-400">Fechamento</p><p className="font-medium">{fmt(selected.expected_close)}</p></div>
              <div><p className="text-xs text-gray-400">Criado em</p><p className="font-medium">{new Date(selected.created_at).toLocaleDateString('pt-BR')}</p></div>
            </div>
            {selected.notes && <div className="mt-4"><p className="text-xs text-gray-400 mb-1">Notas</p><p className="text-sm text-gray-700 bg-gray-50 rounded-lg p-3">{selected.notes}</p></div>}
            <div className="mt-4">
              <p className="text-xs text-gray-400 mb-2">Mover para:</p>
              <div className="flex flex-wrap gap-2">
                {STAGES.filter(s => s !== selected.stage).map(s => (
                  <button key={s} onClick={() => { moveStage(selected.id, s); setSelected(null) }}
                    className={`text-xs px-3 py-1.5 rounded-full font-medium transition-colors ${STAGE_CONFIG[s].bg} ${STAGE_CONFIG[s].color} hover:opacity-80`}>
                    {STAGE_CONFIG[s].label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
