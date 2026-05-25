'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase'

interface Promotor {
  id: string
  full_name: string
  email: string
  phone: string | null
  region: string | null
  role: string
  active: boolean
  created_at: string
  team_name: string | null
  pdv_count: number
  visit_count: number
}

interface PDV { id: string; name: string; city: string }
interface Team { id: string; name: string }

const ROLE_CONFIG: Record<string, { label: string; color: string }> = {
  admin:      { label: 'Admin',      color: 'bg-purple-100 text-purple-700' },
  supervisor: { label: 'Supervisor', color: 'bg-blue-100 text-blue-700' },
  promotor:   { label: 'Promotor',   color: 'bg-green-100 text-green-700' },
}

const EMPTY_FORM = { full_name: '', email: '', password: '', phone: '', region: '', role: 'promotor' }

export default function PromotoresPage() {
  const supabase = createClient()
  const [promotores, setPromotores] = useState<Promotor[]>([])
  const [pdvs, setPdvs] = useState<PDV[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterRole, setFilterRole] = useState('')
  const [filterActive, setFilterActive] = useState<'all' | 'active' | 'inactive'>('active')

  // Modais
  const [showCreate, setShowCreate] = useState(false)
  const [showEdit, setShowEdit] = useState(false)
  const [showPdvs, setShowPdvs] = useState(false)
  const [showTeam, setShowTeam] = useState(false)
  const [selected, setSelected] = useState<Promotor | null>(null)

  // Forms
  const [form, setForm] = useState(EMPTY_FORM)
  const [editForm, setEditForm] = useState({ full_name: '', phone: '', region: '', role: 'promotor' })
  const [selectedPdvIds, setSelectedPdvIds] = useState<string[]>([])
  const [selectedTeamId, setSelectedTeamId] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { loadAll() }, [])

  async function loadAll() {
    setLoading(true)
    const [{ data: profiles }, { data: pdvList }, { data: teamList }] = await Promise.all([
      supabase.from('profiles').select('id, full_name, email, phone, region, role, active, created_at, team_members(teams(name)), pdv_assignments(count)').order('full_name'),
      supabase.from('pdvs').select('id, name, city').eq('active', true).order('name'),
      supabase.from('teams').select('id, name').order('name'),
    ])

    // Contar visitas por promotor
    const ids = (profiles ?? []).map((p: any) => p.id)
    const { data: visitCounts } = await supabase
      .from('visits')
      .select('promotor_id')
      .in('promotor_id', ids)
    const visitMap: Record<string, number> = {}
    ;(visitCounts ?? []).forEach((v: any) => { visitMap[v.promotor_id] = (visitMap[v.promotor_id] ?? 0) + 1 })

    setPromotores((profiles ?? []).map((p: any) => ({
      id: p.id,
      full_name: p.full_name,
      email: p.email,
      phone: p.phone,
      region: p.region,
      role: p.role,
      active: p.active,
      created_at: p.created_at,
      team_name: p.team_members?.[0]?.teams?.name ?? null,
      pdv_count: p.pdv_assignments?.[0]?.count ?? 0,
      visit_count: visitMap[p.id] ?? 0,
    })))
    setPdvs(pdvList ?? [])
    setTeams(teamList ?? [])
    setLoading(false)
  }

  async function createPromotor() {
    setSaving(true); setError('')
    try {
      const res = await fetch('/api/admin/create-promotor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error ?? 'Erro ao criar'); setSaving(false); return }
      setShowCreate(false); setForm(EMPTY_FORM); loadAll()
    } catch (e: any) { setError(e.message) }
    setSaving(false)
  }

  async function saveEdit() {
    if (!selected) return
    setSaving(true)
    await supabase.from('profiles').update({
      full_name: editForm.full_name,
      phone: editForm.phone || null,
      region: editForm.region || null,
      role: editForm.role as any,
    }).eq('id', selected.id)
    setSaving(false); setShowEdit(false); loadAll()
  }

  async function toggleActive(p: Promotor) {
    await supabase.from('profiles').update({ active: !p.active }).eq('id', p.id)
    loadAll()
  }

  async function openPdvs(p: Promotor) {
    setSelected(p)
    const { data } = await supabase.from('pdv_assignments').select('pdv_id').eq('user_id', p.id)
    setSelectedPdvIds((data ?? []).map((r: any) => r.pdv_id))
    setShowPdvs(true)
  }

  async function savePdvs() {
    if (!selected) return
    setSaving(true)
    await supabase.from('pdv_assignments').delete().eq('user_id', selected.id)
    if (selectedPdvIds.length > 0) {
      await supabase.from('pdv_assignments').insert(selectedPdvIds.map(pdv_id => ({ pdv_id, user_id: selected.id })))
    }
    setSaving(false); setShowPdvs(false); loadAll()
  }

  async function openTeam(p: Promotor) {
    setSelected(p)
    const { data } = await supabase.from('team_members').select('team_id').eq('user_id', p.id).maybeSingle()
    setSelectedTeamId(data?.team_id ?? '')
    setShowTeam(true)
  }

  async function saveTeam() {
    if (!selected) return
    setSaving(true)
    await supabase.from('team_members').delete().eq('user_id', selected.id)
    if (selectedTeamId) {
      await supabase.from('team_members').insert({ team_id: selectedTeamId, user_id: selected.id })
    }
    setSaving(false); setShowTeam(false); loadAll()
  }

  function togglePdv(id: string) {
    setSelectedPdvIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  const filtered = promotores.filter(p => {
    if (filterActive === 'active' && !p.active) return false
    if (filterActive === 'inactive' && p.active) return false
    if (filterRole && p.role !== filterRole) return false
    if (search && !p.full_name.toLowerCase().includes(search.toLowerCase()) && !p.email.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  const fmtDate = (d: string) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Promotores</h1>
          <p className="text-sm text-gray-500">Cadastro e gestão de promotores de campo</p>
        </div>
        <button onClick={() => { setForm(EMPTY_FORM); setError(''); setShowCreate(true) }}
          className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
          + Novo Promotor
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total',       value: promotores.length,                              icon: '👥' },
          { label: 'Ativos',      value: promotores.filter(p => p.active).length,        icon: '✅' },
          { label: 'Promotores',  value: promotores.filter(p => p.role === 'promotor').length, icon: '🏃' },
          { label: 'Supervisores',value: promotores.filter(p => p.role === 'supervisor').length, icon: '👔' },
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

      {/* Filtros */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
          <input type="text" placeholder="Buscar por nome ou e-mail..."
            value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
        </div>
        <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
          {(['all', 'active', 'inactive'] as const).map((v, i) => (
            <button key={v} onClick={() => setFilterActive(v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${filterActive === v ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
              {['Todos', 'Ativos', 'Inativos'][i]}
            </button>
          ))}
        </div>
        <select value={filterRole} onChange={e => setFilterRole(e.target.value)}
          className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-300">
          <option value="">Todos os papéis</option>
          <option value="promotor">Promotores</option>
          <option value="supervisor">Supervisores</option>
          <option value="admin">Admins</option>
        </select>
      </div>

      {/* Tabela */}
      {loading ? (
        <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="animate-pulse h-16 bg-white rounded-2xl border border-gray-100" />)}</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-16 text-center text-gray-400">
          <p className="text-4xl mb-3">👥</p>
          <p className="font-medium">Nenhum promotor encontrado</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                  <th className="text-left px-5 py-3 font-medium">Promotor</th>
                  <th className="text-left px-5 py-3 font-medium hidden sm:table-cell">Equipe</th>
                  <th className="text-center px-5 py-3 font-medium hidden md:table-cell">PDVs</th>
                  <th className="text-center px-5 py-3 font-medium hidden lg:table-cell">Visitas</th>
                  <th className="text-left px-5 py-3 font-medium hidden lg:table-cell">Região</th>
                  <th className="text-center px-5 py-3 font-medium">Status</th>
                  <th className="text-right px-5 py-3 font-medium">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map(p => (
                  <tr key={p.id} className={`hover:bg-gray-50/60 transition-colors ${!p.active ? 'opacity-60' : ''}`}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-orange-100 flex items-center justify-center text-xs font-bold text-orange-600 shrink-0">
                          {p.full_name.split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">{p.full_name}</p>
                          <p className="text-xs text-gray-400">{p.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 hidden sm:table-cell">
                      <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${ROLE_CONFIG[p.role]?.color ?? 'bg-gray-100'}`}>
                        {ROLE_CONFIG[p.role]?.label ?? p.role}
                      </span>
                      {p.team_name && <p className="text-xs text-gray-400 mt-0.5">{p.team_name}</p>}
                    </td>
                    <td className="px-5 py-3 text-center hidden md:table-cell">
                      <span className="text-sm font-semibold text-gray-700">{p.pdv_count}</span>
                    </td>
                    <td className="px-5 py-3 text-center hidden lg:table-cell text-gray-600">{p.visit_count}</td>
                    <td className="px-5 py-3 hidden lg:table-cell text-gray-500 text-xs">{p.region ?? '—'}</td>
                    <td className="px-5 py-3 text-center">
                      <button onClick={() => toggleActive(p)}
                        className={`text-xs px-2.5 py-1 rounded-full font-medium transition-colors ${p.active ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
                        {p.active ? 'Ativo' : 'Inativo'}
                      </button>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => { setSelected(p); setEditForm({ full_name: p.full_name, phone: p.phone ?? '', region: p.region ?? '', role: p.role }); setShowEdit(true) }}
                          className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Editar">✏️</button>
                        <button onClick={() => openPdvs(p)}
                          className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="PDVs">🏪</button>
                        <button onClick={() => openTeam(p)}
                          className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Equipe">👥</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-2 bg-gray-50 border-t border-gray-100 text-xs text-gray-400">
            {filtered.length} promotor{filtered.length !== 1 ? 'es' : ''} exibido{filtered.length !== 1 ? 's' : ''}
          </div>
        </div>
      )}

      {/* ===== MODAL: Criar Promotor ===== */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowCreate(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h2 className="font-semibold text-gray-900 text-lg">Novo Promotor</h2>
            {error && <p className="text-sm text-red-600 bg-red-50 rounded-xl px-3 py-2">{error}</p>}

            <div className="grid grid-cols-1 gap-3">
              {[
                { label: 'Nome completo *', key: 'full_name', type: 'text', placeholder: 'Ex: Maria Silva' },
                { label: 'E-mail *',        key: 'email',     type: 'email', placeholder: 'maria@sabian.com' },
                { label: 'Senha inicial *', key: 'password',  type: 'password', placeholder: 'Mínimo 6 caracteres' },
                { label: 'Telefone',        key: 'phone',     type: 'tel', placeholder: '(11) 99999-9999' },
                { label: 'Região',          key: 'region',    type: 'text', placeholder: 'Ex: SP Norte' },
              ].map(f => (
                <div key={f.key}>
                  <label className="block text-xs font-medium text-gray-600 mb-1">{f.label}</label>
                  <input type={f.type} placeholder={f.placeholder}
                    value={(form as any)[f.key]}
                    onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
                </div>
              ))}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Papel</label>
                <select value={form.role} onChange={e => setForm(prev => ({ ...prev, role: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-300">
                  <option value="promotor">Promotor</option>
                  <option value="supervisor">Supervisor</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>

            <p className="text-xs text-gray-400">O promotor receberá o e-mail e senha para acessar o app.</p>

            <div className="flex gap-3 pt-2">
              <button onClick={() => setShowCreate(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={createPromotor} disabled={saving || !form.full_name || !form.email || !form.password}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold">
                {saving ? 'Criando...' : 'Criar Promotor'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL: Editar Promotor ===== */}
      {showEdit && selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowEdit(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h2 className="font-semibold text-gray-900 text-lg">Editar: {selected.full_name}</h2>

            {[
              { label: 'Nome completo', key: 'full_name', type: 'text' },
              { label: 'Telefone',      key: 'phone',     type: 'tel' },
              { label: 'Região',        key: 'region',    type: 'text' },
            ].map(f => (
              <div key={f.key}>
                <label className="block text-xs font-medium text-gray-600 mb-1">{f.label}</label>
                <input type={f.type}
                  value={(editForm as any)[f.key]}
                  onChange={e => setEditForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
              </div>
            ))}
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Papel</label>
              <select value={editForm.role} onChange={e => setEditForm(prev => ({ ...prev, role: e.target.value }))}
                className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-300">
                <option value="promotor">Promotor</option>
                <option value="supervisor">Supervisor</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <div className="flex gap-3 pt-2">
              <button onClick={() => setShowEdit(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={saveEdit} disabled={saving}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold">
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL: Vincular PDVs ===== */}
      {showPdvs && selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowPdvs(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 flex flex-col max-h-[80vh]">
            <h2 className="font-semibold text-gray-900 text-lg mb-1">PDVs de {selected.full_name}</h2>
            <p className="text-xs text-gray-400 mb-4">{selectedPdvIds.length} PDV{selectedPdvIds.length !== 1 ? 's' : ''} selecionado{selectedPdvIds.length !== 1 ? 's' : ''}</p>

            <div className="flex-1 overflow-y-auto space-y-1 mb-4">
              {pdvs.map(p => (
                <label key={p.id} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-gray-50 cursor-pointer">
                  <input type="checkbox" checked={selectedPdvIds.includes(p.id)} onChange={() => togglePdv(p.id)}
                    className="w-4 h-4 rounded accent-orange-500" />
                  <div>
                    <p className="text-sm font-medium text-gray-900">{p.name}</p>
                    <p className="text-xs text-gray-400">{p.city}</p>
                  </div>
                </label>
              ))}
            </div>

            <div className="flex gap-3">
              <button onClick={() => setShowPdvs(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={savePdvs} disabled={saving}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold">
                {saving ? 'Salvando...' : 'Salvar PDVs'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL: Vincular Equipe ===== */}
      {showTeam && selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowTeam(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-4">
            <h2 className="font-semibold text-gray-900 text-lg">Equipe de {selected.full_name}</h2>

            <select value={selectedTeamId} onChange={e => setSelectedTeamId(e.target.value)}
              className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-300">
              <option value="">— Sem equipe —</option>
              {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>

            <div className="flex gap-3">
              <button onClick={() => setShowTeam(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={saveTeam} disabled={saving}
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
