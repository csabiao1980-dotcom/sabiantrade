'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase'

interface TeamMember {
  id: string
  full_name: string
  email: string
  role: string
  team_name: string | null
  visit_count: number
  avg_score: number | null
  last_visit: string | null
}

interface Team {
  id: string
  name: string
  description: string | null
  member_count: number
}

export default function EquipesPage() {
  const supabase = createClient()
  const [members, setMembers] = useState<TeamMember[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'members' | 'teams'>('members')
  const [showNewTeam, setShowNewTeam] = useState(false)
  const [teamForm, setTeamForm] = useState({ name: '', description: '' })
  const [saving, setSaving] = useState(false)
  const [filterRole, setFilterRole] = useState('')

  useEffect(() => { loadAll() }, [])

  async function loadAll() {
    setLoading(true)
    const [{ data: profiles }, { data: teamsData }] = await Promise.all([
      supabase.from('profiles').select('id, full_name, email, role, teams:team_members(teams(name))').order('full_name'),
      supabase.from('teams').select('id, name, description, team_members(count)').order('name'),
    ])

    // Load visit stats per member
    const ids = (profiles ?? []).map((p: any) => p.id)
    const { data: visitStats } = await supabase.from('visits')
      .select('promotor_id, score')
      .in('promotor_id', ids)
      .eq('status', 'completed')

    const statsMap: Record<string, { count: number; scores: number[]; last: string | null }> = {}
    ;(visitStats ?? []).forEach((v: any) => {
      if (!statsMap[v.promotor_id]) statsMap[v.promotor_id] = { count: 0, scores: [], last: null }
      statsMap[v.promotor_id].count++
      if (v.score) statsMap[v.promotor_id].scores.push(v.score)
    })

    // Get last visit per member
    const { data: lastVisits } = await supabase.from('visits')
      .select('promotor_id, check_in_at')
      .in('promotor_id', ids)
      .order('check_in_at', { ascending: false })
    const lastMap: Record<string, string> = {}
    ;(lastVisits ?? []).forEach((v: any) => {
      if (!lastMap[v.promotor_id]) lastMap[v.promotor_id] = v.check_in_at
    })

    setMembers((profiles ?? []).map((p: any) => {
      const stats = statsMap[p.id]
      const teamName = p.teams?.[0]?.teams?.name ?? null
      return {
        id: p.id, full_name: p.full_name, email: p.email, role: p.role,
        team_name: teamName,
        visit_count: stats?.count ?? 0,
        avg_score: stats?.scores.length ? Math.round(stats.scores.reduce((a: number, b: number) => a + b, 0) / stats.scores.length) : null,
        last_visit: lastMap[p.id] ?? null,
      }
    }))

    setTeams((teamsData ?? []).map((t: any) => ({
      id: t.id, name: t.name, description: t.description,
      member_count: t.team_members?.[0]?.count ?? 0,
    })))
    setLoading(false)
  }

  async function createTeam() {
    if (!teamForm.name) return
    setSaving(true)
    await supabase.from('teams').insert({ name: teamForm.name, description: teamForm.description || null })
    setSaving(false)
    setShowNewTeam(false)
    setTeamForm({ name: '', description: '' })
    loadAll()
  }

  const roleConfig: Record<string, { label: string; color: string }> = {
    admin: { label: 'Admin', color: 'bg-purple-100 text-purple-700' },
    supervisor: { label: 'Supervisor', color: 'bg-blue-100 text-blue-700' },
    promotor: { label: 'Promotor', color: 'bg-green-100 text-green-700' },
  }

  const filtered = filterRole ? members.filter(m => m.role === filterRole) : members

  function fmt(iso: string | null) {
    if (!iso) return '—'
    return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Equipes</h1>
          <p className="text-sm text-gray-500">Gestão de promotores, supervisores e equipes</p>
        </div>
        {activeTab === 'teams' && (
          <button onClick={() => setShowNewTeam(true)}
            className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
            + Nova Equipe
          </button>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total de Membros', value: members.length, icon: '👥', color: 'bg-blue-500' },
          { label: 'Promotores', value: members.filter(m => m.role === 'promotor').length, icon: '🏃', color: 'bg-green-500' },
          { label: 'Supervisores', value: members.filter(m => m.role === 'supervisor').length, icon: '👔', color: 'bg-orange-500' },
          { label: 'Equipes', value: teams.length, icon: '🏢', color: 'bg-purple-500' },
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

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 w-fit">
        <button onClick={() => setActiveTab('members')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeTab === 'members' ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
          👤 Membros
        </button>
        <button onClick={() => setActiveTab('teams')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeTab === 'teams' ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
          👥 Equipes
        </button>
      </div>

      {/* Members Tab */}
      {activeTab === 'members' && (
        <>
          <div className="flex gap-2">
            {['', 'promotor', 'supervisor', 'admin'].map((r, i) => (
              <button key={r} onClick={() => setFilterRole(r)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${filterRole === r ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                {['Todos', 'Promotores', 'Supervisores', 'Admins'][i]}
              </button>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            {loading ? (
              <div className="p-6 space-y-3">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="animate-pulse h-16 bg-gray-50 rounded" />)}</div>
            ) : filtered.length === 0 ? (
              <div className="p-16 text-center text-gray-400"><p className="text-3xl mb-2">👥</p><p className="text-sm">Nenhum membro encontrado</p></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                      <th className="text-left px-5 py-3 font-medium">Membro</th>
                      <th className="text-left px-5 py-3 font-medium hidden sm:table-cell">Equipe</th>
                      <th className="text-left px-5 py-3 font-medium hidden md:table-cell">Visitas</th>
                      <th className="text-left px-5 py-3 font-medium hidden lg:table-cell">Score Médio</th>
                      <th className="text-left px-5 py-3 font-medium hidden lg:table-cell">Última Visita</th>
                      <th className="text-left px-5 py-3 font-medium">Papel</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filtered.map(m => (
                      <tr key={m.id} className="hover:bg-gray-50/60 transition-colors">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center text-xs font-bold text-orange-600 shrink-0">
                              {m.full_name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <p className="font-medium text-gray-900">{m.full_name}</p>
                              <p className="text-xs text-gray-400">{m.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3 hidden sm:table-cell text-gray-600">{m.team_name ?? '—'}</td>
                        <td className="px-5 py-3 hidden md:table-cell text-gray-600">{m.visit_count}</td>
                        <td className="px-5 py-3 hidden lg:table-cell">
                          {m.avg_score !== null ? (
                            <span className={`font-bold ${m.avg_score >= 80 ? 'text-green-600' : m.avg_score >= 60 ? 'text-yellow-600' : 'text-red-500'}`}>
                              {m.avg_score}%
                            </span>
                          ) : <span className="text-gray-400">—</span>}
                        </td>
                        <td className="px-5 py-3 hidden lg:table-cell text-gray-500">{fmt(m.last_visit)}</td>
                        <td className="px-5 py-3">
                          <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${roleConfig[m.role]?.color ?? 'bg-gray-100 text-gray-600'}`}>
                            {roleConfig[m.role]?.label ?? m.role}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Teams Tab */}
      {activeTab === 'teams' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {loading ? (
            Array.from({ length: 3 }).map((_, i) => <div key={i} className="animate-pulse h-32 bg-white rounded-2xl border border-gray-100" />)
          ) : teams.length === 0 ? (
            <div className="col-span-full bg-white rounded-2xl border border-gray-100 p-16 text-center text-gray-400">
              <p className="text-3xl mb-2">👥</p>
              <p className="text-sm">Nenhuma equipe criada ainda</p>
            </div>
          ) : (
            teams.map(t => (
              <div key={t.id} className="bg-white rounded-2xl border border-gray-100 p-5 hover:shadow-md transition-shadow">
                <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center text-xl mb-3">👥</div>
                <h3 className="font-semibold text-gray-900">{t.name}</h3>
                {t.description && <p className="text-xs text-gray-400 mt-1">{t.description}</p>}
                <p className="text-sm text-gray-500 mt-3">{t.member_count} membro{t.member_count !== 1 ? 's' : ''}</p>
              </div>
            ))
          )}
        </div>
      )}

      {/* New Team Modal */}
      {showNewTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowNewTeam(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Nova Equipe</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Nome *</label>
                <input value={teamForm.name} onChange={e => setTeamForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                  placeholder="Ex: Equipe SP Norte" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Descrição</label>
                <textarea value={teamForm.description} onChange={e => setTeamForm(f => ({ ...f, description: e.target.value }))} rows={2}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 resize-none" />
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setShowNewTeam(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={createTeam} disabled={saving || !teamForm.name}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold">
                {saving ? 'Criando...' : 'Criar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
