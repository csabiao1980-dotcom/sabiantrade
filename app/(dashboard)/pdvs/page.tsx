'use client'
import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase'

interface PDV {
  id: string
  code: string
  name: string
  address: string
  city: string
  state: string
  segment: string
  channel: string
  active: boolean
  lat: number | null
  lng: number | null
  contact_name: string | null
  contact_phone: string | null
  pdv_type: string
}

const EMPTY_PDV: Omit<PDV, 'id'> = {
  code: '', name: '', address: '', city: '', state: '', segment: '',
  channel: '', active: true, lat: null, lng: null,
  contact_name: '', contact_phone: '', pdv_type: 'supermarket',
}

export default function PDVsPage() {
  const supabase = createClient()
  const [pdvs, setPdvs] = useState<PDV[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterChannel, setFilterChannel] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<PDV | null>(null)
  const [form, setForm] = useState(EMPTY_PDV)
  const [saving, setSaving] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null)
  const [view, setView] = useState<'list' | 'grid'>('list')

  const load = useCallback(async () => {
    setLoading(true)
    let q = supabase.from('pdvs').select('*').order('name')
    if (search) q = q.ilike('name', `%${search}%`)
    if (filterChannel) q = q.eq('channel', filterChannel)
    const { data } = await q
    setPdvs(data ?? [])
    setLoading(false)
  }, [search, filterChannel])

  useEffect(() => { load() }, [load])

  function openNew() {
    setEditing(null)
    setForm(EMPTY_PDV)
    setShowModal(true)
  }

  function openEdit(pdv: PDV) {
    setEditing(pdv)
    setForm({ code: pdv.code, name: pdv.name, address: pdv.address, city: pdv.city, state: pdv.state, segment: pdv.segment, channel: pdv.channel, active: pdv.active, lat: pdv.lat, lng: pdv.lng, contact_name: pdv.contact_name, contact_phone: pdv.contact_phone, pdv_type: pdv.pdv_type })
    setShowModal(true)
  }

  async function save() {
    if (!form.name || !form.address) return
    setSaving(true)
    if (editing) {
      await supabase.from('pdvs').update(form).eq('id', editing.id)
    } else {
      await supabase.from('pdvs').insert(form)
    }
    setSaving(false)
    setShowModal(false)
    load()
  }

  async function toggleActive(pdv: PDV) {
    await supabase.from('pdvs').update({ active: !pdv.active }).eq('id', pdv.id)
    load()
  }

  async function deletePDV(id: string) {
    await supabase.from('pdvs').delete().eq('id', id)
    setDeleteConfirm(null)
    load()
  }

  const channels = ['Supermercado', 'Atacado', 'Padaria', 'Açougue', 'Conveniência', 'Distribuidora', 'Restaurante', 'Escola', 'Outro']

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">PDVs</h1>
          <p className="text-sm text-gray-500">Pontos de venda cadastrados</p>
        </div>
        <button onClick={openNew}
          className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
          <span>+</span> Novo PDV
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
          <input
            type="text"
            placeholder="Buscar por nome..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
          />
        </div>
        <select
          value={filterChannel}
          onChange={e => setFilterChannel(e.target.value)}
          className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
          <option value="">Todos os canais</option>
          {channels.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
          <button onClick={() => setView('list')} className={`px-3 py-1.5 rounded-lg text-sm ${view === 'list' ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}>≡ Lista</button>
          <button onClick={() => setView('grid')} className={`px-3 py-1.5 rounded-lg text-sm ${view === 'grid' ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}>⊞ Cards</button>
        </div>
      </div>

      {/* Summary */}
      <div className="text-sm text-gray-500">
        {loading ? 'Carregando...' : `${pdvs.length} PDV${pdvs.length !== 1 ? 's' : ''} encontrado${pdvs.length !== 1 ? 's' : ''}`}
      </div>

      {/* List View */}
      {view === 'list' && (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          {loading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 5 }).map((_, i) => <div key={i} className="animate-pulse h-12 bg-gray-50 rounded-lg" />)}
            </div>
          ) : pdvs.length === 0 ? (
            <div className="p-16 text-center text-gray-400">
              <p className="text-4xl mb-3">🏪</p>
              <p className="font-medium">Nenhum PDV encontrado</p>
              <p className="text-sm mt-1">Clique em "Novo PDV" para adicionar</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                    <th className="text-left px-5 py-3 font-medium">Nome</th>
                    <th className="text-left px-5 py-3 font-medium hidden sm:table-cell">Canal</th>
                    <th className="text-left px-5 py-3 font-medium hidden md:table-cell">Cidade</th>
                    <th className="text-left px-5 py-3 font-medium hidden lg:table-cell">Contato</th>
                    <th className="text-left px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {pdvs.map(pdv => (
                    <tr key={pdv.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-5 py-3">
                        <Link href={`/pdvs/${pdv.id}`} className="hover:text-orange-600 transition-colors">
                          <p className="font-medium text-gray-900">{pdv.name}</p>
                          <p className="text-xs text-gray-400">{pdv.code}</p>
                        </Link>
                      </td>
                      <td className="px-5 py-3 hidden sm:table-cell text-gray-600">{pdv.channel || '—'}</td>
                      <td className="px-5 py-3 hidden md:table-cell text-gray-600">{pdv.city || '—'}</td>
                      <td className="px-5 py-3 hidden lg:table-cell text-gray-600">{pdv.contact_name || '—'}</td>
                      <td className="px-5 py-3">
                        <button onClick={() => toggleActive(pdv)}
                          className={`text-xs px-2.5 py-1 rounded-full font-medium transition-colors ${pdv.active ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
                          {pdv.active ? 'Ativo' : 'Inativo'}
                        </button>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2 justify-end">
                          <Link href={`/pdvs/${pdv.id}/mix`}
                            className="text-xs px-2.5 py-1 bg-orange-50 hover:bg-orange-100 text-orange-600 rounded-lg font-medium transition-colors"
                            title="Mix de Produtos">
                            📦 Mix
                          </Link>
                          <button onClick={() => openEdit(pdv)} className="text-gray-400 hover:text-orange-500 text-lg transition-colors" title="Editar">✏️</button>
                          <button onClick={() => setDeleteConfirm(pdv.id)} className="text-gray-400 hover:text-red-500 text-lg transition-colors" title="Excluir">🗑️</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Grid View */}
      {view === 'grid' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {loading
            ? Array.from({ length: 6 }).map((_, i) => <div key={i} className="animate-pulse h-40 bg-white rounded-2xl border border-gray-100" />)
            : pdvs.map(pdv => (
                <div key={pdv.id} className="bg-white rounded-2xl border border-gray-100 p-5 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between mb-3">
                    <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center text-xl">🏪</div>
                    <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${pdv.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {pdv.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </div>
                  <h3 className="font-semibold text-gray-900 mb-1">{pdv.name}</h3>
                  <p className="text-xs text-gray-400 mb-0.5">{pdv.channel} · {pdv.city}</p>
                  <p className="text-xs text-gray-400 truncate">{pdv.address}</p>
                  {pdv.contact_name && <p className="text-xs text-gray-500 mt-2">📞 {pdv.contact_name}</p>}
                  <div className="flex gap-2 mt-4 pt-3 border-t border-gray-50">
                    <Link href={`/pdvs/${pdv.id}/mix`}
                      className="flex-1 text-xs py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-600 rounded-lg font-medium transition-colors text-center">
                      📦 Mix
                    </Link>
                    <button onClick={() => openEdit(pdv)}
                      className="flex-1 text-xs py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-600 font-medium transition-colors">
                      Editar
                    </button>
                    <button onClick={() => setDeleteConfirm(pdv.id)}
                      className="text-xs py-1.5 px-2 border border-red-100 rounded-lg hover:bg-red-50 text-red-500 font-medium transition-colors">
                      🗑️
                    </button>
                  </div>
                </div>
              ))
          }
        </div>
      )}

      {/* Modal Form */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowModal(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">{editing ? 'Editar PDV' : 'Novo PDV'}</h2>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Código</label>
                  <input value={form.code} onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="Ex: PDV-001" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Canal *</label>
                  <select value={form.channel} onChange={e => setForm(f => ({ ...f, channel: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
                    <option value="">Selecione</option>
                    {channels.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Nome *</label>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="Nome do PDV" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Endereço *</label>
                <input value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="Rua, número, bairro" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Cidade</label>
                  <input value={form.city} onChange={e => setForm(f => ({ ...f, city: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="Cidade" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Estado</label>
                  <input value={form.state} onChange={e => setForm(f => ({ ...f, state: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="SP" maxLength={2} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Contato</label>
                  <input value={form.contact_name ?? ''} onChange={e => setForm(f => ({ ...f, contact_name: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="Nome do contato" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Telefone</label>
                  <input value={form.contact_phone ?? ''} onChange={e => setForm(f => ({ ...f, contact_phone: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="(11) 99999-9999" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Latitude</label>
                  <input type="number" step="any" value={form.lat ?? ''} onChange={e => setForm(f => ({ ...f, lat: e.target.value ? parseFloat(e.target.value) : null }))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="-23.5489" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Longitude</label>
                  <input type="number" step="any" value={form.lng ?? ''} onChange={e => setForm(f => ({ ...f, lng: e.target.value ? parseFloat(e.target.value) : null }))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="-46.6388" />
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.active} onChange={e => setForm(f => ({ ...f, active: e.target.checked }))}
                  className="w-4 h-4 rounded accent-orange-500" />
                <span className="text-sm text-gray-700">PDV ativo</span>
              </label>
            </div>
            <div className="sticky bottom-0 bg-white px-6 py-4 border-t border-gray-100 flex gap-3">
              <button onClick={() => setShowModal(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors">
                Cancelar
              </button>
              <button onClick={save} disabled={saving || !form.name || !form.address}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold transition-colors">
                {saving ? 'Salvando...' : editing ? 'Salvar' : 'Criar PDV'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDeleteConfirm(null)} />
          <div className="relative bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm text-center">
            <p className="text-4xl mb-3">⚠️</p>
            <h3 className="font-semibold text-gray-900 mb-2">Excluir PDV?</h3>
            <p className="text-sm text-gray-500 mb-6">Esta ação não pode ser desfeita.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteConfirm(null)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">
                Cancelar
              </button>
              <button onClick={() => deletePDV(deleteConfirm)}
                className="flex-1 py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-xl text-sm font-semibold">
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
