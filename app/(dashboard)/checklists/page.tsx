'use client'
import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase'

interface Template {
  id: string
  name: string
  description: string | null
  is_active: boolean
  created_at: string
  question_count?: number
}

interface Question {
  id: string
  template_id: string
  text: string
  question_type: string
  required: boolean
  order_index: number
  options: string[] | null
}

const QUESTION_TYPES = [
  { value: 'text', label: 'Texto livre' },
  { value: 'yes_no', label: 'Sim / Não' },
  { value: 'rating', label: 'Nota (1–5)' },
  { value: 'multiple_choice', label: 'Múltipla escolha' },
  { value: 'number', label: 'Número' },
  { value: 'photo', label: 'Foto' },
]

export default function ChecklistsPage() {
  const supabase = createClient()
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Template | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [loadingQ, setLoadingQ] = useState(false)
  const [showNewTemplate, setShowNewTemplate] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [saving, setSaving] = useState(false)
  const [showAddQ, setShowAddQ] = useState(false)
  const [newQ, setNewQ] = useState({ text: '', question_type: 'yes_no', required: true, options: '' })
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null)

  const loadTemplates = useCallback(async () => {
    setLoading(true)
    const { data } = await supabase.from('checklist_templates').select('*, checklist_questions(count)').order('name')
    setTemplates((data ?? []).map((t: any) => ({
      ...t,
      question_count: t.checklist_questions?.[0]?.count ?? 0,
    })))
    setLoading(false)
  }, [])

  useEffect(() => { loadTemplates() }, [loadTemplates])

  async function loadQuestions(templateId: string) {
    setLoadingQ(true)
    const { data } = await supabase.from('checklist_questions')
      .select('*').eq('template_id', templateId).order('order_index')
    setQuestions(data ?? [])
    setLoadingQ(false)
  }

  function selectTemplate(t: Template) {
    setSelected(t)
    loadQuestions(t.id)
  }

  async function createTemplate() {
    if (!newName.trim()) return
    setSaving(true)
    await supabase.from('checklist_templates').insert({ name: newName.trim(), description: newDesc.trim() || null, is_active: true })
    setSaving(false)
    setShowNewTemplate(false)
    setNewName('')
    setNewDesc('')
    loadTemplates()
  }

  async function addQuestion() {
    if (!selected || !newQ.text.trim()) return
    setSaving(true)
    const opts = newQ.options.split(',').map(o => o.trim()).filter(Boolean)
    await supabase.from('checklist_questions').insert({
      template_id: selected.id,
      text: newQ.text.trim(),
      question_type: newQ.question_type,
      required: newQ.required,
      order_index: questions.length,
      options: opts.length > 0 ? opts : null,
    })
    setSaving(false)
    setShowAddQ(false)
    setNewQ({ text: '', question_type: 'yes_no', required: true, options: '' })
    loadQuestions(selected.id)
    loadTemplates()
  }

  async function deleteQuestion(id: string) {
    await supabase.from('checklist_questions').delete().eq('id', id)
    setDeleteConfirm(null)
    if (selected) loadQuestions(selected.id)
    loadTemplates()
  }

  async function toggleTemplate(t: Template) {
    await supabase.from('checklist_templates').update({ is_active: !t.is_active }).eq('id', t.id)
    loadTemplates()
  }

  const typeLabel = (v: string) => QUESTION_TYPES.find(t => t.value === v)?.label ?? v

  const typeIcon = (v: string) => {
    const map: Record<string, string> = { text: '💬', yes_no: '✅', rating: '⭐', multiple_choice: '☑️', number: '🔢', photo: '📸' }
    return map[v] ?? '❓'
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Checklists</h1>
          <p className="text-sm text-gray-500">Modelos de avaliação para visitas</p>
        </div>
        <button onClick={() => setShowNewTemplate(true)}
          className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
          + Novo Checklist
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Template List */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Modelos</p>
          {loading ? (
            Array.from({ length: 3 }).map((_, i) => <div key={i} className="animate-pulse h-20 bg-white rounded-2xl border border-gray-100" />)
          ) : templates.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center text-gray-400">
              <p className="text-3xl mb-2">✅</p>
              <p className="text-sm">Nenhum modelo ainda</p>
            </div>
          ) : (
            templates.map(t => (
              <button key={t.id} onClick={() => selectTemplate(t)}
                className={`w-full text-left p-4 rounded-2xl border transition-all ${selected?.id === t.id ? 'border-orange-400 bg-orange-50 shadow-sm' : 'border-gray-100 bg-white hover:border-gray-200 hover:shadow-sm'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-900 truncate">{t.name}</p>
                    {t.description && <p className="text-xs text-gray-400 mt-0.5 truncate">{t.description}</p>}
                    <p className="text-xs text-gray-400 mt-1">{t.question_count ?? 0} perguntas</p>
                  </div>
                  <button onClick={e => { e.stopPropagation(); toggleTemplate(t) }}
                    className={`text-xs px-2 py-1 rounded-full font-medium shrink-0 ${t.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                    {t.is_active ? 'Ativo' : 'Inativo'}
                  </button>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Question Editor */}
        <div className="lg:col-span-2">
          {!selected ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-16 text-center text-gray-400">
              <p className="text-4xl mb-3">✅</p>
              <p className="font-medium">Selecione um modelo</p>
              <p className="text-sm mt-1">para visualizar e editar as perguntas</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-50">
                <div>
                  <h2 className="font-semibold text-gray-900">{selected.name}</h2>
                  <p className="text-xs text-gray-400 mt-0.5">{questions.length} perguntas</p>
                </div>
                <button onClick={() => setShowAddQ(true)}
                  className="flex items-center gap-1.5 bg-orange-500 hover:bg-orange-600 text-white px-3 py-2 rounded-xl text-xs font-semibold transition-colors">
                  + Adicionar
                </button>
              </div>

              {loadingQ ? (
                <div className="p-6 space-y-3">
                  {Array.from({ length: 3 }).map((_, i) => <div key={i} className="animate-pulse h-16 bg-gray-50 rounded-lg" />)}
                </div>
              ) : questions.length === 0 ? (
                <div className="p-12 text-center text-gray-400">
                  <p className="text-3xl mb-2">❓</p>
                  <p className="text-sm">Sem perguntas. Clique em "+ Adicionar" para começar.</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-50">
                  {questions.map((q, idx) => (
                    <div key={q.id} className="flex items-start gap-4 px-5 py-4 hover:bg-gray-50/50 transition-colors group">
                      <div className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold text-gray-500 shrink-0 mt-0.5">
                        {idx + 1}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900">{q.text}</p>
                        <div className="flex items-center gap-3 mt-1">
                          <span className="text-xs text-gray-400">{typeIcon(q.question_type)} {typeLabel(q.question_type)}</span>
                          {q.required && <span className="text-xs text-red-400">• obrigatória</span>}
                        </div>
                        {q.options && q.options.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2">
                            {q.options.map((opt, i) => (
                              <span key={i} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{opt}</span>
                            ))}
                          </div>
                        )}
                      </div>
                      <button onClick={() => setDeleteConfirm(q.id)}
                        className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-400 transition-all text-lg shrink-0">
                        🗑️
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* New Template Modal */}
      {showNewTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowNewTemplate(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Novo Checklist</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Nome *</label>
                <input value={newName} onChange={e => setNewName(e.target.value)}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                  placeholder="Ex: Checklist de Exposição" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Descrição</label>
                <textarea value={newDesc} onChange={e => setNewDesc(e.target.value)} rows={2}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 resize-none"
                  placeholder="Descrição opcional" />
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setShowNewTemplate(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={createTemplate} disabled={saving || !newName.trim()}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold">
                {saving ? 'Criando...' : 'Criar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Question Modal */}
      {showAddQ && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowAddQ(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Adicionar Pergunta</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Pergunta *</label>
                <input value={newQ.text} onChange={e => setNewQ(q => ({ ...q, text: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                  placeholder="Ex: Produto está bem posicionado?" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Tipo de resposta</label>
                <select value={newQ.question_type} onChange={e => setNewQ(q => ({ ...q, question_type: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 bg-white">
                  {QUESTION_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              {newQ.question_type === 'multiple_choice' && (
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Opções (separadas por vírgula)</label>
                  <input value={newQ.options} onChange={e => setNewQ(q => ({ ...q, options: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                    placeholder="Ótimo, Bom, Regular, Ruim" />
                </div>
              )}
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={newQ.required} onChange={e => setNewQ(q => ({ ...q, required: e.target.checked }))}
                  className="w-4 h-4 rounded accent-orange-500" />
                <span className="text-sm text-gray-700">Pergunta obrigatória</span>
              </label>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setShowAddQ(false)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={addQuestion} disabled={saving || !newQ.text.trim()}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold">
                {saving ? 'Adicionando...' : 'Adicionar'}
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
            <h3 className="font-semibold text-gray-900 mb-2">Excluir pergunta?</h3>
            <div className="flex gap-3 mt-4">
              <button onClick={() => setDeleteConfirm(null)} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancelar</button>
              <button onClick={() => deleteQuestion(deleteConfirm)} className="flex-1 py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-xl text-sm font-semibold">Excluir</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
