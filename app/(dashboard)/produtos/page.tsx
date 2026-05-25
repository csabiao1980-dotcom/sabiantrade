'use client'
import { useState, useEffect, useCallback, useRef } from 'react'
import { createClient } from '@/lib/supabase'

interface Product {
  id: string
  sku: string | null
  name: string
  description: string | null
  category: string | null
  subcategory: string | null
  unit: string
  weight_g: number | null
  price_cost: number | null
  price_suggested: number | null
  price_trade: number | null
  photo_url: string | null
  barcode: string | null
  active: boolean
}

const EMPTY: Omit<Product, 'id'> = {
  sku: '', name: '', description: '', category: '', subcategory: '',
  unit: 'un', weight_g: null, price_cost: null, price_suggested: null,
  price_trade: null, photo_url: null, barcode: '', active: true,
}

const UNITS = ['un', 'cx', 'fardo', 'kg', 'g', 'ml', 'l', 'pct', 'dz']
const CATEGORIES = ['Temperos', 'Especiarias', 'Molhos', 'Caldos', 'Farinhas', 'Outros']

export default function ProdutosPage() {
  const supabase = createClient()
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterCategory, setFilterCategory] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [form, setForm] = useState<Omit<Product, 'id'>>(EMPTY)
  const [saving, setSaving] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null)
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    let q = supabase.from('products').select('*').order('category').order('name')
    if (search) q = q.ilike('name', `%${search}%`)
    if (filterCategory) q = q.eq('category', filterCategory)
    const { data } = await q
    setProducts(data ?? [])
    setLoading(false)
  }, [search, filterCategory])

  useEffect(() => { load() }, [load])

  function openNew() {
    setEditing(null); setForm(EMPTY); setPhotoFile(null); setPhotoPreview(null); setShowModal(true)
  }
  function openEdit(p: Product) {
    setEditing(p)
    setForm({ sku: p.sku, name: p.name, description: p.description, category: p.category, subcategory: p.subcategory, unit: p.unit, weight_g: p.weight_g, price_cost: p.price_cost, price_suggested: p.price_suggested, price_trade: p.price_trade, photo_url: p.photo_url, barcode: p.barcode, active: p.active })
    setPhotoPreview(p.photo_url)
    setShowModal(true)
  }

  function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return
    setPhotoFile(f)
    const r = new FileReader(); r.onload = ev => setPhotoPreview(ev.target?.result as string); r.readAsDataURL(f)
  }

  async function save() {
    if (!form.name) return
    setSaving(true)
    let photoUrl = form.photo_url
    if (photoFile) {
      const ext = photoFile.name.split('.').pop()
      const path = `products/${Date.now()}.${ext}`
      await supabase.storage.from('photos').upload(path, photoFile)
      const { data } = supabase.storage.from('photos').getPublicUrl(path)
      photoUrl = data.publicUrl
    }
    const payload = { ...form, photo_url: photoUrl, sku: form.sku || null, barcode: form.barcode || null }
    if (editing) {
      await supabase.from('products').update(payload).eq('id', editing.id)
    } else {
      await supabase.from('products').insert(payload)
    }
    setSaving(false); setShowModal(false); load()
  }

  async function toggleActive(p: Product) {
    await supabase.from('products').update({ active: !p.active }).eq('id', p.id); load()
  }
  async function deleteProduct(id: string) {
    await supabase.from('products').delete().eq('id', id); setDeleteConfirm(null); load()
  }

  const fmtPrice = (v: number | null) => v ? `R$ ${v.toFixed(2).replace('.', ',')}` : '—'

  const byCategory = products.reduce((acc, p) => {
    const cat = p.category ?? 'Outros'
    if (!acc[cat]) acc[cat] = []
    acc[cat].push(p)
    return acc
  }, {} as Record<string, Product[]>)

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Produtos</h1>
          <p className="text-sm text-gray-500">Catálogo de produtos SABIAN SABORES</p>
        </div>
        <button onClick={openNew}
          className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
          + Novo Produto
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total de Produtos', value: products.length, icon: '📦', color: 'bg-blue-500' },
          { label: 'Ativos', value: products.filter(p => p.active).length, icon: '✅', color: 'bg-green-500' },
          { label: 'Categorias', value: Object.keys(byCategory).length, icon: '🏷️', color: 'bg-purple-500' },
          { label: 'Inativos', value: products.filter(p => !p.active).length, icon: '⏸️', color: 'bg-gray-400' },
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

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
          <input type="text" placeholder="Buscar produto..." value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
        </div>
        <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)}
          className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
          <option value="">Todas as categorias</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
          <button onClick={() => setView('grid')} className={`px-3 py-1.5 rounded-lg text-sm ${view === 'grid' ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}>⊞ Cards</button>
          <button onClick={() => setView('list')} className={`px-3 py-1.5 rounded-lg text-sm ${view === 'list' ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}>≡ Lista</button>
        </div>
      </div>

      {/* Grid View — grouped by category */}
      {view === 'grid' && (
        loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => <div key={i} className="animate-pulse h-48 bg-white rounded-2xl border border-gray-100" />)}
          </div>
        ) : products.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 p-16 text-center text-gray-400">
            <p className="text-4xl mb-3">📦</p>
            <p className="font-medium">Nenhum produto encontrado</p>
          </div>
        ) : (
          Object.entries(byCategory).map(([cat, prods]) => (
            <div key={cat}>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">🏷️ {cat} ({prods.length})</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 mb-6">
                {prods.map(p => (
                  <div key={p.id} className={`bg-white rounded-2xl border overflow-hidden hover:shadow-md transition-shadow ${!p.active ? 'opacity-60' : 'border-gray-100'}`}>
                    <div className="aspect-square bg-gray-50 flex items-center justify-center relative">
                      {p.photo_url ? (
                        <img src={p.photo_url} alt={p.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-4xl">📦</span>
                      )}
                      {!p.active && (
                        <div className="absolute top-2 left-2 bg-gray-500 text-white text-xs px-2 py-0.5 rounded-full">Inativo</div>
                      )}
                    </div>
                    <div className="p-3">
                      <p className="text-xs text-gray-400">{p.sku ?? '—'}</p>
                      <p className="text-sm font-semibold text-gray-900 leading-tight mt-0.5 line-clamp-2">{p.name}</p>
                      <div className="flex items-center justify-between mt-2">
                        <div>
                          <p className="text-xs text-gray-400">Sugerido</p>
                          <p className="text-sm font-bold text-orange-600">{fmtPrice(p.price_suggested)}</p>
                        </div>
                        <div className="flex gap-1">
                          <button onClick={() => openEdit(p)} className="w-7 h-7 rounded-lg bg-gray-50 hover:bg-orange-50 text-gray-400 hover:text-orange-500 flex items-center justify-center text-sm">✏️</button>
                          <button onClick={() => setDeleteConfirm(p.id)} className="w-7 h-7 rounded-lg bg-gray-50 hover:bg-red-50 text-gray-400 hover:text-red-500 flex items-center justify-center text-sm">🗑️</button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )
      )}

      {/* List View */}
      {view === 'list' && (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          {loading ? (
            <div className="p-6 space-y-3">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="animate-pulse h-12 bg-gray-50 rounded" />)}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                    <th className="text-left px-5 py-3 font-medium">Produto</th>
                    <th className="text-left px-5 py-3 font-medium hidden sm:table-cell">Categoria</th>
                    <th className="text-left px-5 py-3 font-medium hidden md:table-cell">Un.</th>
                    <th className="text-left px-5 py-3 font-medium hidden lg:table-cell">Preço Trade</th>
                    <th className="text-left px-5 py-3 font-medium hidden lg:table-cell">P. Sugerido</th>
                    <th className="text-left px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {products.map(p => (
                    <tr key={p.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center overflow-hidden shrink-0">
                            {p.photo_url ? <img src={p.photo_url} alt="" className="w-full h-full object-cover" /> : <span className="text-lg">📦</span>}
                          </div>
                          <div>
                            <p className="font-medium text-gray-900">{p.name}</p>
                            <p className="text-xs text-gray-400">{p.sku ?? '—'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3 hidden sm:table-cell text-gray-600">{p.category ?? '—'}</td>
                      <td className="px-5 py-3 hidden md:table-cell text-gray-600">{p.unit}</td>
                      <td className="px-5 py-3 hidden lg:table-cell font-medium text-gray-700">{fmtPrice(p.price_trade)}</td>
                      <td className="px-5 py-3 hidden lg:table-cell font-semibold text-orange-600">{fmtPrice(p.price_suggested)}</td>
                      <td className="px-5 py-3">
                        <button onClick={() => toggleActive(p)}
                          className={`text-xs px-2.5 py-1 rounded-full font-medium transition-colors ${p.active ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
                          {p.active ? 'Ativo' : 'Inativo'}
                        </button>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2 justify-end">
                          <button onClick={() => openEdit(p)} className="text-gray-400 hover:text-orange-500 text-lg transition-colors">✏️</button>
                          <button onClick={() => setDeleteConfirm(p.id)} className="text-gray-400 hover:text-red-500 text-lg transition-colors">🗑️</button>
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

      {/* Product Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowModal(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">{editing ? 'Editar Produto' : 'Novo Produto'}</h2>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="p-6 space-y-5">
              {/* Photo */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-2">Foto do Produto</label>
                <div onClick={() => fileRef.current?.click()}
                  className="w-32 h-32 rounded-xl border-2 border-dashed border-gray-200 hover:border-orange-300 cursor-pointer flex items-center justify-center overflow-hidden transition-colors bg-gray-50">
                  {photoPreview ? <img src={photoPreview} alt="" className="w-full h-full object-cover" /> : <span className="text-3xl">📷</span>}
                </div>
                <input ref={fileRef} type="file" accept="image/*" onChange={onPhoto} className="hidden" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">SKU / Código</label>
                  <input value={form.sku ?? ''} onChange={e => setForm(f => ({ ...f, sku: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="SAB-001" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Código de Barras</label>
                  <input value={form.barcode ?? ''} onChange={e => setForm(f => ({ ...f, barcode: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="7891234567890" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Nome do Produto *</label>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="Ex: Tempero Completo SABIAN 1kg" />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Descrição</label>
                <textarea value={form.description ?? ''} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={2}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 resize-none" />
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Categoria</label>
                  <select value={form.category ?? ''} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
                    <option value="">Selecione</option>
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Subcategoria</label>
                  <input value={form.subcategory ?? ''} onChange={e => setForm(f => ({ ...f, subcategory: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="Ex: Tempero Completo" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Unidade</label>
                  <select value={form.unit} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
                    {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Peso (gramas)</label>
                  <input type="number" value={form.weight_g ?? ''} onChange={e => setForm(f => ({ ...f, weight_g: e.target.value ? parseFloat(e.target.value) : null }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="1000" />
                </div>
                <div className="space-y-0">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Preços (R$)</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { key: 'price_cost', label: 'Custo' },
                      { key: 'price_trade', label: 'Trade' },
                      { key: 'price_suggested', label: 'Sugerido' },
                    ].map(({ key, label }) => (
                      <div key={key}>
                        <p className="text-xs text-gray-400 mb-1">{label}</p>
                        <input type="number" step="0.01"
                          value={(form as any)[key] ?? ''}
                          onChange={e => setForm(f => ({ ...f, [key]: e.target.value ? parseFloat(e.target.value) : null }))}
                          className="w-full px-2 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" placeholder="0,00" />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.active} onChange={e => setForm(f => ({ ...f, active: e.target.checked }))}
                  className="w-4 h-4 rounded accent-orange-500" />
                <span className="text-sm text-gray-700">Produto ativo no catálogo</span>
              </label>
            </div>
            <div className="sticky bottom-0 bg-white px-6 py-4 border-t border-gray-100 flex gap-3">
              <button onClick={() => setShowModal(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={save} disabled={saving || !form.name}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold">
                {saving ? 'Salvando...' : editing ? 'Salvar' : 'Criar Produto'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDeleteConfirm(null)} />
          <div className="relative bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm text-center">
            <p className="text-4xl mb-3">⚠️</p>
            <h3 className="font-semibold text-gray-900 mb-2">Excluir produto?</h3>
            <p className="text-sm text-gray-500 mb-6">Isso removerá o produto de todos os PDVs vinculados.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteConfirm(null)} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={() => deleteProduct(deleteConfirm)} className="flex-1 py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-xl text-sm font-semibold">Excluir</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
