'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'

const nav = [
  { href: '/dashboard',     icon: '📊', label: 'Dashboard',    group: '' },
  { href: '/pdvs',          icon: '🏪', label: 'PDVs',         group: 'Cadastros' },
  { href: '/clientes',      icon: '🏢', label: 'Clientes',     group: 'Cadastros' },
  { href: '/produtos',      icon: '📦', label: 'Produtos',     group: 'Cadastros' },
  { href: '/roteiro',       icon: '🗺️',  label: 'Roteiro',     group: 'Campo' },
  { href: '/visitas',       icon: '📍', label: 'Visitas',      group: 'Campo' },
  { href: '/checklists',    icon: '✅', label: 'Checklists',   group: 'Campo' },
  { href: '/estoque',       icon: '🔖', label: 'Estoque',      group: 'Campo' },
  { href: '/loja-perfeita', icon: '🏆', label: 'Loja Perfeita', group: 'Campo' },
  { href: '/gondola',       icon: '📸', label: 'Gôndola',     group: 'Campo' },
  { href: '/pedidos',       icon: '🛒', label: 'Pedidos',      group: 'Vendas' },
  { href: '/crm',           icon: '💼', label: 'CRM',          group: 'Vendas' },
  { href: '/alertas',       icon: '🔔', label: 'Alertas',     group: 'Gestão' },
  { href: '/promotores',    icon: '🏃', label: 'Promotores',  group: 'Gestão' },
  { href: '/equipes',       icon: '👥', label: 'Equipes',     group: 'Gestão' },
  { href: '/relatorios',    icon: '📈', label: 'Relatórios',  group: 'Gestão' },
  { href: '/ponto',         icon: '⏱️',  label: 'Ponto',      group: 'Gestão' },
]

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()
  const [open, setOpen] = useState(false)
  const [user, setUser] = useState<{ full_name: string; role: string } | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      const { data: profile } = await supabase.from('profiles').select('full_name,role').eq('id', data.user.id).single()
      setUser(profile)
    })
  }, [])

  async function logout() {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const Sidebar = ({ mobile = false }) => (
    <aside className={`${mobile ? 'flex flex-col h-full' : 'hidden lg:flex flex-col'} w-60 bg-white text-gray-800 border-r border-gray-200`}>
      {/* Brand */}
      <div className="px-4 py-4 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <Image src="/logo.png" alt="Sabian Sabores" width={52} height={52} className="rounded-xl shrink-0" />
          <div>
            <p className="font-semibold text-sm leading-none text-gray-900">Sabian Sabores</p>
            <p className="text-xs text-gray-500 mt-0.5">Trade Marketing</p>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-2 overflow-y-auto">
        {(() => {
          const groups: string[] = []
          nav.forEach(item => { if (item.group && !groups.includes(item.group)) groups.push(item.group) })
          const rendered: React.ReactNode[] = []

          // Dashboard first (no group)
          nav.filter(i => !i.group).forEach(item => {
            const active = pathname === item.href || pathname.startsWith(item.href + '/')
            rendered.push(
              <Link key={item.href} href={item.href} onClick={() => setOpen(false)}
                className={`flex items-center gap-3 px-4 py-2.5 mx-2 rounded-lg text-sm transition-colors ${active ? 'bg-orange-500 text-white' : 'text-gray-600 hover:bg-orange-50 hover:text-orange-600'}`}>
                <span className="text-base">{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            )
          })

          // Grouped items
          groups.forEach(group => {
            rendered.push(
              <p key={`group-${group}`} className="px-4 pt-4 pb-1 text-xs font-semibold text-gray-400 uppercase tracking-wider">{group}</p>
            )
            nav.filter(i => i.group === group).forEach(item => {
              const active = pathname === item.href || pathname.startsWith(item.href + '/')
              rendered.push(
                <Link key={item.href} href={item.href} onClick={() => setOpen(false)}
                  className={`flex items-center gap-3 px-4 py-2 mx-2 rounded-lg text-sm transition-colors ${active ? 'bg-orange-500 text-white' : 'text-gray-600 hover:bg-orange-50 hover:text-orange-600'}`}>
                  <span className="text-base">{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              )
            })
          })

          return rendered
        })()}
      </nav>

      {/* User */}
      {user && (
        <div className="p-4 border-t border-gray-200">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-full bg-orange-500 flex items-center justify-center text-xs font-bold">
              {user.full_name?.split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate text-gray-900">{user.full_name}</p>
              <p className="text-xs text-gray-500 capitalize">{user.role}</p>
            </div>
          </div>
          <button onClick={logout}
            className="w-full text-left text-xs text-gray-500 hover:text-red-500 transition-colors py-1">
            🚪 Sair
          </button>
        </div>
      )}
    </aside>
  )

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      <Sidebar />

      {/* Mobile overlay */}
      {open && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="relative z-50 w-60"><Sidebar mobile /></div>
        </div>
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Mobile header */}
        <header className="lg:hidden flex items-center gap-3 px-4 py-3 bg-white border-b border-gray-100">
          <button onClick={() => setOpen(true)} className="p-1.5 rounded-lg hover:bg-gray-100">
            <span className="text-xl">☰</span>
          </button>
          <Image src="/logo.png" alt="Sabian" width={32} height={32} className="rounded-lg" />
          <span className="font-semibold text-gray-900">
            {nav.find(n => pathname.startsWith(n.href))?.label ?? 'Sabian Trade'}
          </span>
        </header>

        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          {children}
        </main>
      </div>
    </div>
  )
}
