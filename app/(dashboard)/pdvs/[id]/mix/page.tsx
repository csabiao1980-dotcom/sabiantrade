'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase'
import { useParams, useRouter } from 'next/navigation'

interface MixItem {
  id: string
  product_id: string
  product_name: string
  product_sku: string | null
  product_category: string | null
  product_unit: string
  product_photo: string | null
  target_qty: number
  min_stock: number | null
  is_featured: boolean
  active: boolean
}

interface Product {
  id: string
  name: string
  sku: string | null
  category: string | null
  unit: string
  photo_url: string | null
  active: boolean
}

export default function PDVMixPage() {
  const params = useParams()
  const router = useRouter()
  const pdvId = params.id as string
  const supabase = createClient()

  const [pdvName, setPdvName] = useState('')
  const [mix, setMix] = useState<MixItem[]>([])
  const [allProducts, setAllProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  useEffect(() => { loadAll() }, [pdvId])

  async function loadAll() {
    setLoading(true)
    const [{ data: pdv }, { data: mixData }, { data: prods }] = await Promise.all([
      supabase.from('pdvs').select('name').eq('id', pdvId).single(),
      supabase.from('pdv_products')
        .select('id, product_id, target_qty, min_stock, is_featured, active, products(name, sku, category, unit, photo_url)')
        .eq('pdv_id', pdvId)
        .order('active', { ascending: false }),
      supabase.from('products').select('id, name, sku, category, unit, photo_url, active').eq('active', true).order('category').order('name'),
    ])
    setPdvName(pdv?.name ?? '')
    setMix((mixData ?? []).map((m: any) => ({
      id: m.id, product_id: m.product_id, target_qty: m.target_qty, min_stock: m.min_stock,
      is_featured: m.is_featured, active: m.active,
      product_name: m.products?.name ?? '—', product_sku: m.products?.sku ?? null,
      product_category: m.products?.category ?? null, product_unit: m.products?.unit ?? 'un',
      product_photo: m.products?.photo_url ?? null,
    })))
    setAllProducts(prods ?? [])
    // Pre-select already added
    const existingIds = new Set((mixData ?? []).map((m: any) => m.product_id))
    setSelected(existingIds as Set<string>)
    setLoading(false)
  }

  async function saveMix() {
    setSaving(true)
    const existing = new Set(mix.map(m => m.product_id))
    const toAdd = [...selected].filter(id => !existing.has(id))
    const toRemove = mix.filter(m => !selected.has(m.product_id)).map(m => m.id)

    if (toAdd.length > 0) {
      await supabase.from('pdv_products').insert(
        toAdd.map(product_id => ({ pdv_id: pdvId, product_id, target_qty: 1, is_featured: false, active: true }))
      )
    }
    if (toRemove.length > 0) {
      await supabase.from('pdv_products').delete().in('id', toRemove)
    }
    setSaving(false)
    setShowAdd(false)
    loadAll()
  }

  async function updateMixItem(id: string, field: string, value: unknown) {
    await supabase.from('pdv_products').update({ [field]: value }).eq('id', id)
    loadAll()
  }

  async function removeMixItem(id: string) {
    await supabase.from('pdv_products').delete().eq('id', id); loadAll()
  }

  const filteredProducts = allProducts.filter(p =>
    !search || p.name.toLowerCase().includes(search.toLowerCase()) || (p.sku ?? '').toLowerCase().includes(search.toLowerCase())
  )

  const byCategory = filteredProducts.reduce((acc, p) => {
    const cat = p.category ?? 'Outros'
    if (!acc[cat]) acc[cat] = []
    acc[cat].push(p)
    return acc
  }, {} as Record<string, Product[]>)

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button onClick={() => router.back()} className="text-gray-400 hover:text-gray-600 transition-colors text-xl">←</button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Mix de Produtos</h1>
          <p className="text-sm text-gray-500">{pdvName} — produtos que devem estar presentes neste PDV</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Produtos no Mix', value: mix.filter(m => m.active).length, icon: '📦', color: 'bg-blue-500' },
          { label: 'Destaques', value: mix.filter(m => m.is_featured).length, icon: '⭐', color: 'bg-orange-500' },
          { label: 'Inativos', value: mix.filter(m => !m.active).length, icon: '⏸️', color: 'bg-gray-400' },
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

      <div className="flex justify-end">
        <button onClick={() => setShowAdd(true)}
          className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
          + Gerenciar Mix
        </button>
      </div>

      {/* Current Mix */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="animate-pulse h-48 bg-white rounded-2xl border border-gray-100" />)}
        </div>
      ) : mix.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-16 text-center text-gray-400">
          <p className="text-4xl mb-3">📦</p>
          <p className="font-medium">Nenhum produto no mix</p>
          <p className="text-sm mt-1">Clique em "Gerenciar Mix" para adicionar produtos</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {mix.map(m => (
            <div key={m.id} className={`bg-white rounded-2xl border overflow-hidden hover:shadow-md transition-shadow ${!m.active ? 'opacity-60' : m.is_featured ? 'border-orange-300' : 'border-gray-100'}`}>
              {m.is_featured && (
                <div className="bg-orange-500 text-white text-xs text-center py-1 font-semibold">⭐ Destaque</div>
              )}
              <div className="aspect-square bg-gray-50 flex items-center justify-center">
                {m.product_photo ? (
                  <img src={m.product_photo} alt={m.product_name} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-4xl">📦</span>
                )}
              </div>
              <div className="p-3">
                <p className="text-xs text-gray-400">{m.product_sku ?? '—'}</p>
                <p className="text-sm font-semibold text-gray-900 leading-tight line-clamp-2 mt-0.5">{m.product_name}</p>
                <p className="text-xs text-gray-400 mt-0.5">{m.product_category ?? '—'}</p>

                <div className="flex items-center gap-2 mt-2">
                  <label className="text-xs text-gray-500">Qtd alvo:</label>
                  <input type="number" min={1} value={m.target_qty}
                    onChange={e => updateMixItem(m.id, 'target_qty', parseInt(e.target.value) || 1)}
                    className="w-14 px-2 py-1 border border-gray-200 rounded-lg text-xs text-center focus:outline-none focus:ring-1 focus:ring-orange-300" />
                  <span className="text-xs text-gray-400">{m.product_unit}</span>
                </div>

                <div className="flex items-center gap-1 mt-2">
                  <button onClick={() => updateMixItem(m.id, 'is_featured', !m.is_featured)}
                    className={`flex-1 text-xs py-1 rounded-lg transition-colors ${m.is_featured ? 'bg-orange-100 text-orange-600' : 'bg-gray-50 text-gray-500 hover:bg-orange-50'}`}>
                    ⭐
                  </button>
                  <button onClick={() => updateMixItem(m.id, 'active', !m.active)}
                    className={`flex-1 text-xs py-1 rounded-lg transition-colors ${m.active ? 'bg-green-50 text-green-600' : 'bg-gray-50 text-gray-400 hover:bg-green-50'}`}>
                    {m.active ? '✓ Ativo' : 'Inativo'}
                  </button>
                  <button onClick={() => removeMixItem(m.id)}
                    className="w-7 h-7 rounded-lg bg-gray-50 hover:bg-red-50 text-gray-400 hover:text-red-500 flex items-center justify-center text-xs">
                    🗑️
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Products Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowAdd(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-gray-900">Selecionar Produtos para o Mix</h2>
                <p className="text-xs text-gray-400 mt-0.5">{selected.size} produto{selected.size !== 1 ? 's' : ''} selecionado{selected.size !== 1 ? 's' : ''}</p>
              </div>
              <button onClick={() => setShowAdd(false)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="px-6 py-3 border-b border-gray-50">
              <input type="text" placeholder="🔍  Buscar produto..." value={search} onChange={e => setSearch(e.target.value)}
                className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {Object.entries(byCategory).map(([cat, prods]) => (
                <div key={cat}>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">{cat}</p>
                  <div className="space-y-1.5">
                    {prods.map(p => (
                      <label key={p.id} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-gray-50 cursor-pointer transition-colors">
                        <input type="checkbox" checked={selected.has(p.id)}
                          onChange={e => {
                            const next = new Set(selected)
                            if (e.target.checked) next.add(p.id); else next.delete(p.id)
                            setSelected(next)
                          }}
                          className="w-4 h-4 rounded accent-orange-500" />
                        <div className="w-8 h-8 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center overflow-hidden shrink-0">
                          {p.photo_url ? <img src={p.photo_url} alt="" className="w-full h-full object-cover" /> : <span>📦</span>}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{p.name}</p>
                          <p className="text-xs text-gray-400">{p.sku ?? ''}</p>
                        </div>
                        {selected.has(p.id) && <span className="text-orange-500 text-sm font-bold">✓</span>}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="px-6 py-4 border-t border-gray-100 flex gap-3">
              <button onClick={() => setShowAdd(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={saveMix} disabled={saving}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold">
                {saving ? 'Salvando...' : `Salvar Mix (${selected.size} produtos)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
