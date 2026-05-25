'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'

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
  client_id: string | null
}

interface Visit {
  id: string
  check_in_at: string
  check_out_at: string | null
  status: string
  notes: string | null
  promotor_name: string
}

interface Order {
  id: string
  order_number: string
  status: string
  total: number
  created_at: string
  payment_method: string | null
}

interface PerfectStoreScore {
  id: string
  total_score: number
  scored_at: string
  notes: string | null
}

interface MixItem {
  id: string
  product_name: string
  product_sku: string | null
  target_qty: number
  is_featured: boolean
  active: boolean
}

const TABS = ['Informações', 'Mix', 'Visitas', 'Pedidos', 'Loja Perfeita'] as const
type Tab = typeof TABS[number]

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  draft:      { label: 'Rascunho',    color: 'bg-gray-100 text-gray-600' },
  confirmed:  { label: 'Confirmado',  color: 'bg-blue-100 text-blue-700' },
  processing: { label: 'Processando', color: 'bg-yellow-100 text-yellow-700' },
  delivered:  { label: 'Entregue',    color: 'bg-green-100 text-green-700' },
  cancelled:  { label: 'Cancelado',   color: 'bg-red-100 text-red-700' },
}

const VISIT_STATUS_LABELS: Record<string, { label: string; color: string }> = {
  active:     { label: 'Em curso',   color: 'bg-blue-100 text-blue-700' },
  completed:  { label: 'Concluída',  color: 'bg-green-100 text-green-700' },
  cancelled:  { label: 'Cancelada',  color: 'bg-red-100 text-red-600' },
}

function fmt(date: string) {
  return new Date(date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
}
function fmtDate(date: string) {
  return new Date(date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}
function fmtCurrency(v: number) {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export default function PDVDetailPage() {
  const params = useParams()
  const router = useRouter()
  const pdvId = params.id as string
  const supabase = createClient()

  const [tab, setTab] = useState<Tab>('Informações')
  const [pdv, setPdv] = useState<PDV | null>(null)
  const [visits, setVisits] = useState<Visit[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [scores, setScores] = useState<PerfectStoreScore[]>([])
  const [mix, setMix] = useState<MixItem[]>([])
  const [loading, setLoading] = useState(true)
  const [clientName, setClientName] = useState<string | null>(null)

  useEffect(() => { loadAll() }, [pdvId])

  async function loadAll() {
    setLoading(true)
    const [{ data: pdvData }, { data: visitData }, { data: orderData }, { data: scoreData }, { data: mixData }] = await Promise.all([
      supabase.from('pdvs').select('*').eq('id', pdvId).single(),
      supabase.from('visits')
        .select('id, check_in_at, check_out_at, status, notes, profiles(full_name)')
        .eq('pdv_id', pdvId)
        .order('check_in_at', { ascending: false })
        .limit(20),
      supabase.from('orders')
        .select('id, order_number, status, total, created_at, payment_method')
        .eq('pdv_id', pdvId)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase.from('perfect_store_scores')
        .select('id, total_score, scored_at, notes')
        .eq('pdv_id', pdvId)
        .order('scored_at', { ascending: false })
        .limit(10),
      supabase.from('pdv_products')
        .select('id, target_qty, is_featured, active, products(name, sku)')
        .eq('pdv_id', pdvId)
        .order('active', { ascending: false }),
    ])

    setPdv(pdvData)
    setVisits((visitData ?? []).map((v: any) => ({
      id: v.id, check_in_at: v.check_in_at, check_out_at: v.check_out_at,
      status: v.status, notes: v.notes, promotor_name: v.profiles?.full_name ?? '—'
    })))
    setOrders(orderData ?? [])
    setScores(scoreData ?? [])
    setMix((mixData ?? []).map((m: any) => ({
      id: m.id, target_qty: m.target_qty, is_featured: m.is_featured, active: m.active,
      product_name: m.products?.name ?? '—', product_sku: m.products?.sku ?? null,
    })))

    // Load client name if linked
    if (pdvData?.client_id) {
      const { data: cl } = await supabase.from('clients').select('name').eq('id', pdvData.client_id).single()
      setClientName(cl?.name ?? null)
    }

    setLoading(false)
  }

  const avgScore = scores.length > 0 ? Math.round(scores.reduce((s, r) => s + r.total_score, 0) / scores.length) : null

  if (loading) return (
    <div className="space-y-5 animate-pulse">
      <div className="h-8 bg-gray-100 rounded-xl w-64" />
      <div className="h-40 bg-gray-100 rounded-2xl" />
    </div>
  )

  if (!pdv) return (
    <div className="text-center py-20 text-gray-400">
      <p className="text-4xl mb-3">🏪</p>
      <p className="font-medium">PDV não encontrado</p>
      <button onClick={() => router.back()} className="mt-4 text-sm text-orange-500 hover:underline">← Voltar</button>
    </div>
  )

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start gap-3">
        <button onClick={() => router.back()} className="text-gray-400 hover:text-gray-600 transition-colors text-xl mt-1">←</button>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-gray-900">{pdv.name}</h1>
            <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${pdv.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
              {pdv.active ? 'Ativo' : 'Inativo'}
            </span>
          </div>
          <p className="text-sm text-gray-500 mt-0.5">{pdv.code} · {pdv.channel} · {pdv.city}/{pdv.state}</p>
        </div>
        <Link href={`/pdvs/${pdvId}/mix`}
          className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors">
          📦 Gerenciar Mix
        </Link>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { icon: '📍', label: 'Visitas', value: visits.length, sub: 'últimas 20' },
          { icon: '🛒', label: 'Pedidos', value: orders.length, sub: 'últimos 20' },
          { icon: '📦', label: 'Produtos no Mix', value: mix.filter(m => m.active).length, sub: `de ${mix.length} total` },
          { icon: '🏆', label: 'Loja Perfeita', value: avgScore != null ? `${avgScore}%` : '—', sub: 'média' },
        ].map(k => (
          <div key={k.label} className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-orange-50 flex items-center justify-center text-lg">{k.icon}</div>
            <div>
              <p className="text-xl font-bold text-gray-900">{k.value}</p>
              <p className="text-xs text-gray-400">{k.label}</p>
              <p className="text-xs text-gray-300">{k.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-100">
        <div className="flex gap-1 overflow-x-auto">
          {TABS.map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${tab === t ? 'border-orange-500 text-orange-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Tab: Informações */}
      {tab === 'Informações' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-4">
            <h3 className="font-semibold text-gray-900 text-sm">Dados Gerais</h3>
            {[
              { label: 'Código', value: pdv.code || '—' },
              { label: 'Canal', value: pdv.channel || '—' },
              { label: 'Segmento', value: pdv.segment || '—' },
              { label: 'Tipo', value: pdv.pdv_type || '—' },
              { label: 'Cliente vinculado', value: clientName ?? (pdv.client_id ? 'Carregando...' : '—') },
            ].map(f => (
              <div key={f.label} className="flex justify-between items-start gap-4">
                <span className="text-xs text-gray-400 shrink-0">{f.label}</span>
                <span className="text-sm text-gray-700 text-right">{f.value}</span>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-4">
            <h3 className="font-semibold text-gray-900 text-sm">Localização & Contato</h3>
            {[
              { label: 'Endereço', value: pdv.address || '—' },
              { label: 'Cidade', value: pdv.city || '—' },
              { label: 'Estado', value: pdv.state || '—' },
              { label: 'Contato', value: pdv.contact_name || '—' },
              { label: 'Telefone', value: pdv.contact_phone || '—' },
            ].map(f => (
              <div key={f.label} className="flex justify-between items-start gap-4">
                <span className="text-xs text-gray-400 shrink-0">{f.label}</span>
                <span className="text-sm text-gray-700 text-right">{f.value}</span>
              </div>
            ))}
            {pdv.lat && pdv.lng && (
              <a href={`https://maps.google.com/?q=${pdv.lat},${pdv.lng}`} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-2 text-xs text-orange-500 hover:text-orange-600 mt-2">
                🗺️ Ver no Google Maps
              </a>
            )}
          </div>
        </div>
      )}

      {/* Tab: Mix */}
      {tab === 'Mix' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">{mix.filter(m => m.active).length} produtos ativos no mix</p>
            <Link href={`/pdvs/${pdvId}/mix`}
              className="text-xs px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-600 rounded-lg font-medium transition-colors">
              Gerenciar Mix →
            </Link>
          </div>
          {mix.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-gray-400">
              <p className="text-4xl mb-3">📦</p>
              <p className="font-medium">Nenhum produto no mix</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                    <th className="text-left px-5 py-3 font-medium">Produto</th>
                    <th className="text-left px-5 py-3 font-medium hidden sm:table-cell">SKU</th>
                    <th className="text-center px-5 py-3 font-medium">Qtd Alvo</th>
                    <th className="text-center px-5 py-3 font-medium">Destaque</th>
                    <th className="text-center px-5 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {mix.map(m => (
                    <tr key={m.id} className={`hover:bg-gray-50/60 ${!m.active ? 'opacity-50' : ''}`}>
                      <td className="px-5 py-3 font-medium text-gray-900">{m.product_name}</td>
                      <td className="px-5 py-3 text-gray-400 text-xs hidden sm:table-cell">{m.product_sku ?? '—'}</td>
                      <td className="px-5 py-3 text-center text-gray-700">{m.target_qty}</td>
                      <td className="px-5 py-3 text-center">{m.is_featured ? '⭐' : '—'}</td>
                      <td className="px-5 py-3 text-center">
                        <span className={`text-xs px-2 py-0.5 rounded-full ${m.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                          {m.active ? 'Ativo' : 'Inativo'}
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

      {/* Tab: Visitas */}
      {tab === 'Visitas' && (
        <div className="space-y-3">
          {visits.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-gray-400">
              <p className="text-4xl mb-3">📍</p>
              <p className="font-medium">Nenhuma visita registrada</p>
            </div>
          ) : visits.map(v => {
            const st = VISIT_STATUS_LABELS[v.status] ?? { label: v.status, color: 'bg-gray-100 text-gray-600' }
            const dur = v.check_out_at
              ? (() => {
                  const ms = new Date(v.check_out_at).getTime() - new Date(v.check_in_at).getTime()
                  const m = Math.round(ms / 60000)
                  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}min` : `${m}min`
                })()
              : null
            return (
              <div key={v.id} className="bg-white rounded-2xl border border-gray-100 p-4 flex items-start gap-4">
                <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center text-lg shrink-0">📍</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-medium text-gray-900 text-sm">{v.promotor_name}</p>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${st.color}`}>{st.label}</span>
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {fmt(v.check_in_at)}
                    {v.check_out_at && <> → {fmt(v.check_out_at)}{dur && <span className="ml-1 text-gray-300">({dur})</span>}</>}
                  </p>
                  {v.notes && <p className="text-xs text-gray-500 mt-1 italic">"{v.notes}"</p>}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Tab: Pedidos */}
      {tab === 'Pedidos' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <Link href={`/pedidos?pdv=${pdvId}`}
              className="text-xs px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-600 rounded-lg font-medium transition-colors">
              Novo Pedido →
            </Link>
          </div>
          {orders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-gray-400">
              <p className="text-4xl mb-3">🛒</p>
              <p className="font-medium">Nenhum pedido registrado</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                    <th className="text-left px-5 py-3 font-medium">Pedido</th>
                    <th className="text-left px-5 py-3 font-medium hidden sm:table-cell">Data</th>
                    <th className="text-left px-5 py-3 font-medium hidden md:table-cell">Pagamento</th>
                    <th className="text-right px-5 py-3 font-medium">Total</th>
                    <th className="text-center px-5 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {orders.map(o => {
                    const st = STATUS_LABELS[o.status] ?? { label: o.status, color: 'bg-gray-100 text-gray-600' }
                    return (
                      <tr key={o.id} className="hover:bg-gray-50/60">
                        <td className="px-5 py-3 font-medium text-gray-900">{o.order_number}</td>
                        <td className="px-5 py-3 text-gray-500 text-xs hidden sm:table-cell">{fmtDate(o.created_at)}</td>
                        <td className="px-5 py-3 text-gray-500 text-xs hidden md:table-cell">{o.payment_method ?? '—'}</td>
                        <td className="px-5 py-3 text-right font-semibold text-gray-900">{fmtCurrency(o.total ?? 0)}</td>
                        <td className="px-5 py-3 text-center">
                          <span className={`text-xs px-2 py-0.5 rounded-full ${st.color}`}>{st.label}</span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-gray-50 border-t border-gray-100">
                    <td colSpan={3} className="px-5 py-3 text-xs text-gray-500 font-medium">Total dos pedidos</td>
                    <td className="px-5 py-3 text-right font-bold text-gray-900">
                      {fmtCurrency(orders.reduce((s, o) => s + (o.total ?? 0), 0))}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab: Loja Perfeita */}
      {tab === 'Loja Perfeita' && (
        <div className="space-y-4">
          {scores.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-gray-400">
              <p className="text-4xl mb-3">🏆</p>
              <p className="font-medium">Nenhuma avaliação registrada</p>
              <Link href="/loja-perfeita" className="text-xs text-orange-500 hover:underline mt-2 block">
                Ir para Loja Perfeita →
              </Link>
            </div>
          ) : (
            <>
              {avgScore != null && (
                <div className="bg-white rounded-2xl border border-gray-100 p-5 flex items-center gap-6">
                  <div className="relative w-20 h-20 shrink-0">
                    <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                      <circle cx="18" cy="18" r="15.9" fill="none" stroke="#f3f4f6" strokeWidth="3" />
                      <circle cx="18" cy="18" r="15.9" fill="none" stroke="#f97316" strokeWidth="3"
                        strokeDasharray={`${avgScore} 100`} strokeLinecap="round" />
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center text-lg font-bold text-gray-900">{avgScore}%</span>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-gray-900">Média Geral Loja Perfeita</p>
                    <p className="text-xs text-gray-400 mt-0.5">Baseado em {scores.length} avaliação{scores.length !== 1 ? 'ões' : ''}</p>
                  </div>
                </div>
              )}
              <div className="space-y-2">
                {scores.map(s => (
                  <div key={s.id} className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center gap-4">
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-xs text-gray-500">{fmtDate(s.scored_at)}</p>
                        <p className="text-sm font-bold text-gray-900">{s.total_score}%</p>
                      </div>
                      <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full bg-orange-400 rounded-full transition-all"
                          style={{ width: `${s.total_score}%` }} />
                      </div>
                      {s.notes && <p className="text-xs text-gray-400 mt-1 italic">"{s.notes}"</p>}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
