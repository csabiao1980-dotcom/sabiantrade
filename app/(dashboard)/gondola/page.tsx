'use client'
import { useState, useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase'

interface ShelfPhoto {
  id: string
  pdv_name: string
  promotor_name: string
  photo_url: string
  category: string | null
  notes: string | null
  ai_analysis: string | null
  created_at: string
}

export default function GondolaPage() {
  const supabase = createClient()
  const [photos, setPhotos] = useState<ShelfPhoto[]>([])
  const [loading, setLoading] = useState(true)
  const [showUpload, setShowUpload] = useState(false)
  const [pdvs, setPdvs] = useState<{ id: string; name: string }[]>([])
  const [form, setForm] = useState({ pdv_id: '', category: '', notes: '' })
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [selected, setSelected] = useState<ShelfPhoto | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [filterCategory, setFilterCategory] = useState('')

  const CATEGORIES = ['Gôndola Principal', 'Ponta de Gôndola', 'Check-out', 'Geladeira', 'Expositor', 'Prateleira', 'Outro']

  useEffect(() => { loadAll() }, [])

  async function loadAll() {
    setLoading(true)
    const [{ data: photoData }, { data: pdvData }] = await Promise.all([
      supabase.from('shelf_photos')
        .select('id, photo_url, category, notes, ai_analysis, created_at, pdvs(name), profiles(full_name)')
        .order('created_at', { ascending: false })
        .limit(30),
      supabase.from('pdvs').select('id, name').eq('active', true).order('name'),
    ])
    setPhotos((photoData ?? []).map((p: any) => ({
      id: p.id, pdv_name: p.pdvs?.name ?? '—', promotor_name: p.profiles?.full_name ?? '—',
      photo_url: p.photo_url, category: p.category, notes: p.notes,
      ai_analysis: p.ai_analysis, created_at: p.created_at,
    })))
    setPdvs(pdvData ?? [])
    setLoading(false)
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (!f) return
    setFile(f)
    const reader = new FileReader()
    reader.onload = ev => setPreview(ev.target?.result as string)
    reader.readAsDataURL(f)
  }

  async function upload() {
    if (!file || !form.pdv_id) return
    setSaving(true)
    const { data: user } = await supabase.auth.getUser()
    const ext = file.name.split('.').pop()
    const path = `gondola/${Date.now()}.${ext}`
    const { error: upErr } = await supabase.storage.from('photos').upload(path, file)
    if (upErr) { alert('Erro ao enviar foto.'); setSaving(false); return }
    const { data: urlData } = supabase.storage.from('photos').getPublicUrl(path)
    await supabase.from('shelf_photos').insert({
      pdv_id: form.pdv_id,
      taken_by: user.user!.id,
      photo_url: urlData.publicUrl,
      category: form.category || null,
      notes: form.notes || null,
      taken_at: new Date().toISOString(),
    })
    setSaving(false)
    setShowUpload(false)
    setFile(null)
    setPreview(null)
    setForm({ pdv_id: '', category: '', notes: '' })
    loadAll()
  }

  const filtered = filterCategory ? photos.filter(p => p.category === filterCategory) : photos

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Gôndola</h1>
          <p className="text-sm text-gray-500">Registro fotográfico de exposição e merchandising</p>
        </div>
        <button onClick={() => setShowUpload(true)}
          className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
          📸 Enviar Foto
        </button>
      </div>

      {/* Filter */}
      <div className="flex gap-2 flex-wrap">
        <button onClick={() => setFilterCategory('')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${!filterCategory ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
          Todas
        </button>
        {CATEGORIES.map(c => (
          <button key={c} onClick={() => setFilterCategory(c)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${filterCategory === c ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            {c}
          </button>
        ))}
      </div>

      {/* Photo Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="animate-pulse aspect-square bg-gray-100 rounded-2xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-16 text-center text-gray-400">
          <p className="text-4xl mb-3">📸</p>
          <p className="font-medium">Nenhuma foto encontrada</p>
          <p className="text-sm mt-1">Clique em "Enviar Foto" para registrar</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {filtered.map(photo => (
            <div key={photo.id} onClick={() => setSelected(photo)}
              className="group relative aspect-square rounded-2xl overflow-hidden cursor-pointer bg-gray-100 hover:shadow-lg transition-shadow">
              <img src={photo.photo_url} alt={photo.pdv_name}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                <div className="absolute bottom-0 left-0 right-0 p-3">
                  <p className="text-white text-xs font-medium truncate">{photo.pdv_name}</p>
                  <p className="text-white/70 text-xs">{photo.category ?? 'Sem categoria'}</p>
                </div>
              </div>
              {photo.ai_analysis && (
                <div className="absolute top-2 right-2 bg-purple-500 text-white text-xs px-2 py-0.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
                  ✨ IA
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Upload Modal */}
      {showUpload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowUpload(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-gray-900">Enviar Foto de Gôndola</h2>
              <button onClick={() => setShowUpload(false)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <div className="space-y-4">
              {/* Preview */}
              <div onClick={() => fileRef.current?.click()}
                className={`w-full aspect-video rounded-xl border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-colors ${preview ? 'border-orange-300' : 'border-gray-200 hover:border-orange-300 hover:bg-orange-50'}`}>
                {preview ? (
                  <img src={preview} alt="preview" className="w-full h-full object-cover rounded-xl" />
                ) : (
                  <>
                    <span className="text-4xl">📸</span>
                    <p className="text-sm text-gray-500 mt-2">Clique para selecionar a foto</p>
                    <p className="text-xs text-gray-400">JPG, PNG, WebP</p>
                  </>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/*" onChange={onFileChange} className="hidden" />

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">PDV *</label>
                <select value={form.pdv_id} onChange={e => setForm(f => ({ ...f, pdv_id: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
                  <option value="">Selecione o PDV</option>
                  {pdvs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Categoria</label>
                <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
                  <option value="">Selecione</option>
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Observações</label>
                <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 resize-none"
                  placeholder="Condições da exposição, problemas observados..." />
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setShowUpload(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={upload} disabled={saving || !file || !form.pdv_id}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold">
                {saving ? 'Enviando...' : '📸 Enviar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/80" onClick={() => setSelected(null)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden">
            <div className="relative">
              <img src={selected.photo_url} alt="Gôndola" className="w-full max-h-96 object-contain bg-black" />
              <button onClick={() => setSelected(null)}
                className="absolute top-3 right-3 bg-black/50 text-white rounded-full w-8 h-8 flex items-center justify-center hover:bg-black/70 text-sm">✕</button>
            </div>
            <div className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><p className="text-xs text-gray-400">PDV</p><p className="font-medium">{selected.pdv_name}</p></div>
                <div><p className="text-xs text-gray-400">Promotor</p><p className="font-medium">{selected.promotor_name}</p></div>
                <div><p className="text-xs text-gray-400">Categoria</p><p className="font-medium">{selected.category ?? '—'}</p></div>
                <div><p className="text-xs text-gray-400">Data</p><p className="font-medium">{new Date(selected.created_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}</p></div>
              </div>
              {selected.notes && <div><p className="text-xs text-gray-400 mb-1">Observações</p><p className="text-sm text-gray-700 bg-gray-50 rounded-lg p-3">{selected.notes}</p></div>}
              {selected.ai_analysis && (
                <div>
                  <p className="text-xs text-gray-400 mb-1">✨ Análise IA</p>
                  <p className="text-sm text-gray-700 bg-purple-50 border border-purple-100 rounded-lg p-3">{selected.ai_analysis}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
