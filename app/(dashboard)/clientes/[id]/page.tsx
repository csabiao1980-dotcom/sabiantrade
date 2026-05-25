'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'

interface Client {
  id: string
  code: string | null
  name: string
  trade_name: string | null
  client_type: string
  cnpj: string | null
  contact_name: string | null
  contact_phone: string | null
  contact_email: string | null
  address: string | null
  city: string | null
  state: string | null
  zip: string | null
  credit_limit: number | null
  payment_term: number | null
  active: boolean
}

interface LinkedPDV {
  id: string
  name: string
  code: string
  channel: string
  city: string
  active: boolean
}

interface Order {
  id: string
  order_number: string
  status: string
  total: number
  created_at: string
  pdv_name: string
}

const TABS = ['Informações', 'PDVs Vinculados', 'Pedidos'] as const
type Tab = typeof TABS[number]

const CLIENT_TYPES: Record<string, string> = {
  retailer:     'Varejista',
  distributor:  'Distribuidor',
  wholesale:    'Atacadista',
  foodservice:  'Foodservice',
  other:        'Outro',
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  draft:      { label: 'Rascunho',    color: 'bg-gray-100 text-gray-600' },
  confirmed:  { label: 'Confirmado',  color: 'bg-blue-100 text-blue-700' },
  processing: { label: 'Processando', color: 'bg-yellow-100 text-yellow-700' },
  delivered:  { label: 'Entregue',    color: 'bg-green-100 text-green-700' },
  cancelled:  { label: 'Cancelado',   color: 'bg-red-100 text-red-700' },
}

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}
function fmtCurrency(v: number) {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export default function ClientDetailPage() {
  const params = useParams()
  const router = useRouter()
  const clientId = params.id as string
  const supabase = createClient()

  const [tab, setTab] = useState<Tab>('Informações')
  const [client, setClient] = useState<Client | null>(null)
  const [pdvs, setPdvs] = useState<LinkedPDV[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => { loadAll() }, [clientId])

  async function loadAll() {
    setLoading(true)
    const [{ data: cl }, { data: pdvData }, { data: orderData }] = await Promise.all([
      supabase.from('clients').select('*').eq('id', clientId).single(),
      supabase.from('pdvs').select('id, name, code, channel, city, active').eq('client_id', clientId).order('name'),
      supabase.from('orders')
        .select('id, order_number, status, total, created_at, pdvs(name)')
        .eq('client_id', clientId)
        .order('created_at', { ascending: false })
        .limit(30),
    ])

    setClient(cl)
    setPdvs(pdvData ?? [])
    setOrders((orderData ?? []).map((o: any) => ({
      id: o.id, order_number: o.order_number, status: o.status,
      total: o.total ?? 0, created_at: o.created_at, pdv_name: o.pdvs?.name ?? '—'
    })))
    setLoading(false)
  }

  const totalOrders = orders.reduce((s, o) => s + (o.total ?? 0), 0)

  if (loading) return (
    <div className="space-y-5 animate-pulse">
      <div className="h-8 bg-gray-100 rounded-xl w-64" />
      <div className="h-40 bg-gray-100 rounded-2xl" />
    </div>
  )

  if (!client) return (
    <div className="text-center py-20 text-gray-400">
      <p className="text-4xl mb-3">🏢</p>
      <p className="font-medium">Cliente não encontrado</p>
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
            <h1 className="text-2xl font-bold text-gray-900">{client.name}</h1>
            <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${client.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
              {client.active ? 'Ativo' : 'Inativo'}
            </span>
            <span className="text-xs px-2.5 py-1 rounded-full bg-orange-100 text-orange-700 font-medium">
              {CLIENT_TYPES[client.client_type] ?? client.client_type}
            </span>
          </div>
          {client.trade_name && (
            <p className="text-sm text-gray-500 mt-0.5">{client.trade_name}</p>
          )}
          {client.code && <p className="text-xs text-gray-400 mt-0.5">Código: {client.code}</p>}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        {[
          { icon: '🏪', label: 'PDVs Vinculados', value: pdvs.length },
          { icon: '🛒', label: 'Pedidos', value: orders.length },
          { icon: '💰', label: 'Volume Total', value: fmtCurrency(totalOrders) },
        ].map(k => (
          <div key={k.label} className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-orange-50 flex items-center justify-center text-lg">{k.icon}</div>
            <div>
              <p className="text-lg font-bold text-gray-900 leading-tight">{k.value}</p>
              <p className="text-xs text-gray-400">{k.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-100">
        <div className="flex gap-1">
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
          <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-3">
            <h3 className="font-semibold text-gray-900 text-sm">Dados Comerciais</h3>
            {[
              { label: 'CNPJ', value: client.cnpj ?? '—' },
              { label: 'Tipo', value: CLIENT_TYPES[client.client_type] ?? client.client_type },
              { label: 'Limite de Crédito', value: client.credit_limit != null ? fmtCurrency(client.credit_limit) : '—' },
              { label: 'Prazo de Pagamento', value: client.payment_term != null ? `${client.payment_term} dias` : '—' },
            ].map(f => (
              <div key={f.label} className="flex justify-between items-center gap-4 py-1.5 border-b border-gray-50 last:border-0">
                <span className="text-xs text-gray-400">{f.label}</span>
                <span className="text-sm text-gray-700 font-medium">{f.value}</span>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-3">
            <h3 className="font-semibold text-gray-900 text-sm">Contato & Endereço</h3>
            {[
              { label: 'Contato', value: client.contact_name ?? '—' },
              { label: 'Telefone', value: client.contact_phone ?? '—' },
              { label: 'E-mail', value: client.contact_email ?? '—' },
              { label: 'Endereço', value: client.address ?? '—' },
              { label: 'Cidade', value: client.city ? `${client.city}/${client.state ?? ''}` : '—' },
              { label: 'CEP', value: client.zip ?? '—' },
            ].map(f => (
              <div key={f.label} className="flex justify-between items-center gap-4 py-1.5 border-b border-gray-50 last:border-0">
                <span className="text-xs text-gray-400 shrink-0">{f.label}</span>
                <span className="text-sm text-gray-700 text-right">{f.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab: PDVs Vinculados */}
      {tab === 'PDVs Vinculados' && (
        <div className="space-y-3">
          {pdvs.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-gray-400">
              <p className="text-4xl mb-3">🏪</p>
              <p className="font-medium">Nenhum PDV vinculado</p>
              <p className="text-sm mt-1">Vincule este cliente a um PDV na página de PDVs</p>
              <Link href="/pdvs" className="text-xs text-orange-500 hover:underline mt-2 block">Ir para PDVs →</Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {pdvs.map(p => (
                <Link key={p.id} href={`/pdvs/${p.id}`}
                  className="bg-white rounded-2xl border border-gray-100 p-4 hover:shadow-md transition-shadow flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-orange-50 flex items-center justify-center text-lg shrink-0">🏪</div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-900 text-sm truncate">{p.name}</p>
                    <p className="text-xs text-gray-400">{p.code} · {p.channel}</p>
                    <p className="text-xs text-gray-400">{p.city}</p>
                    <span className={`mt-1 inline-block text-xs px-2 py-0.5 rounded-full ${p.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {p.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Pedidos */}
      {tab === 'Pedidos' && (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-gray-400">
              <p className="text-4xl mb-3">🛒</p>
              <p className="font-medium">Nenhum pedido para este cliente</p>
            </div>
          ) : (
            <>
              <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                      <th className="text-left px-5 py-3 font-medium">Pedido</th>
                      <th className="text-left px-5 py-3 font-medium hidden sm:table-cell">PDV</th>
                      <th className="text-left px-5 py-3 font-medium hidden md:table-cell">Data</th>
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
                          <td className="px-5 py-3 text-gray-500 text-xs hidden sm:table-cell">{o.pdv_name}</td>
                          <td className="px-5 py-3 text-gray-500 text-xs hidden md:table-cell">{fmtDate(o.created_at)}</td>
                          <td className="px-5 py-3 text-right font-semibold text-gray-900">{fmtCurrency(o.total)}</td>
                          <td className="px-5 py-3 text-center">
                            <span className={`text-xs px-2 py-0.5 rounded-full ${st.color}`}>{st.label}</span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-gray-50 border-t border-gray-100">
                      <td colSpan={3} className="px-5 py-3 text-xs text-gray-500 font-medium">Volume total</td>
                      <td className="px-5 py-3 text-right font-bold text-gray-900">{fmtCurrency(totalOrders)}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
