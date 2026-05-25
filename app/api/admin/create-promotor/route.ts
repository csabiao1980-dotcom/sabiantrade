import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  try {
    const { email, password, full_name, phone, region, role } = await req.json()

    if (!email || !password || !full_name) {
      return NextResponse.json({ error: 'Campos obrigatórios: email, senha e nome' }, { status: 400 })
    }

    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!serviceKey) {
      return NextResponse.json({ error: 'SUPABASE_SERVICE_ROLE_KEY não configurado' }, { status: 500 })
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      serviceKey,
      { auth: { autoRefreshToken: false, persistSession: false } }
    )

    // Criar usuário no Supabase Auth
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name, role: role ?? 'promotor' },
    })

    if (error) return NextResponse.json({ error: error.message }, { status: 400 })

    // Atualizar profile com dados extras (trigger já cria o profile básico)
    if (data.user) {
      await supabaseAdmin
        .from('profiles')
        .update({ phone: phone || null, region: region || null, role: role ?? 'promotor' })
        .eq('id', data.user.id)
    }

    return NextResponse.json({ success: true, user_id: data.user?.id })
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? 'Erro interno' }, { status: 500 })
  }
}
