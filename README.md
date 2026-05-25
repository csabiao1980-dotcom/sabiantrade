# SABIAN Trade Marketing — Guia de Deploy

Plataforma completa de Trade Marketing para a SABIAN SABORES.  
Stack: **Next.js 14 · Supabase · Vercel · PWA**

---

## Pré-requisitos

Você precisará criar contas gratuitas em:
- [github.com](https://github.com) — para hospedar o código
- [supabase.com](https://supabase.com) — banco de dados + autenticação
- [vercel.com](https://vercel.com) — hospedagem do site

Instale também no seu computador:
- [Node.js 18+](https://nodejs.org) (baixe a versão LTS)
- [Git](https://git-scm.com)

---

## Passo 1 — Criar conta e repositório no GitHub

1. Acesse [github.com](https://github.com) e crie sua conta
2. Clique em **New repository** (botão verde)
3. Nome: `sabian-trade`
4. Marque **Private**
5. Clique em **Create repository**

---

## Passo 2 — Subir o código para o GitHub

Abra o terminal (Prompt de Comando no Windows) na pasta `sabian-trade`:

```bash
cd caminho/para/sabian-trade

# Inicializar git
git init
git add .
git commit -m "feat: SABIAN Trade Marketing - setup inicial"

# Conectar ao repositório GitHub
git remote add origin https://github.com/SEU_USUARIO/sabian-trade.git
git branch -M main
git push -u origin main
```

Substitua `SEU_USUARIO` pelo seu nome de usuário do GitHub.

---

## Passo 3 — Criar projeto no Supabase

1. Acesse [supabase.com](https://supabase.com) e crie sua conta
2. Clique em **New project**
3. Preencha:
   - **Organization**: sua organização
   - **Name**: `sabian-trade`
   - **Database Password**: escolha uma senha forte (guarde bem!)
   - **Region**: South America (São Paulo)
4. Clique em **Create new project** e aguarde ~2 minutos

### 3.1 — Executar as migrations (criar o banco)

1. No painel do Supabase, vá em **SQL Editor** (menu lateral)
2. Clique em **New query**
3. Abra o arquivo `supabase/migrations/001_initial.sql` e cole todo o conteúdo
4. Clique em **Run** (▶️)
5. Repita para o arquivo `supabase/migrations/002_seed.sql`

### 3.2 — Configurar o Storage (para fotos)

1. No Supabase, vá em **Storage** (menu lateral)
2. Clique em **New bucket**
3. Nome: `photos`
4. Marque **Public bucket** (para que as imagens sejam acessíveis)
5. Clique em **Create bucket**

### 3.3 — Copiar as credenciais

1. No Supabase, vá em **Settings → API**
2. Copie:
   - **Project URL** → será o `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** → será o `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role** (clique em Reveal) → será o `SUPABASE_SERVICE_ROLE_KEY`

---

## Passo 4 — Deploy no Vercel

1. Acesse [vercel.com](https://vercel.com) e crie sua conta (pode usar login com GitHub)
2. Clique em **Add New → Project**
3. Selecione o repositório `sabian-trade` do GitHub
4. Clique em **Import**

### 4.1 — Configurar variáveis de ambiente

Antes de clicar em Deploy, adicione as variáveis:

| Nome | Valor |
|------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | URL copiada do Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Chave anon do Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave service_role do Supabase |
| `NEXT_PUBLIC_APP_URL` | `https://trade.sabiansabores.com.br` |

Para adicionar cada variável:
1. Clique em **Add** na seção "Environment Variables"
2. Cole o nome e o valor
3. Selecione os ambientes: Production, Preview, Development

### 4.2 — Deploy

1. Clique em **Deploy**
2. Aguarde ~3 minutos
3. Ao final, você receberá uma URL como `sabian-trade-xxx.vercel.app`

---

## Passo 5 — Configurar domínio personalizado

### No Vercel:

1. Vá em seu projeto → **Settings → Domains**
2. Digite `trade.sabiansabores.com.br`
3. Clique em **Add**
4. Você verá as instruções DNS — anote o valor CNAME

### No provedor do domínio sabiansabores.com.br:

Acesse o painel do seu registrador de domínio (ex: Registro.br, Hostinger, GoDaddy) e adicione:

| Tipo | Nome | Valor |
|------|------|-------|
| CNAME | trade | `cname.vercel-dns.com.` |

Aguarde até 24 horas para a propagação DNS. Normalmente leva menos de 1 hora.

---

## Passo 6 — Criar o primeiro usuário Admin

Após o deploy, você precisa criar a conta do administrador:

1. No Supabase, vá em **Authentication → Users**
2. Clique em **Invite user** ou **Add user**
3. Insira o e-mail: `polaco@sabiansabores.com.br`
4. Defina uma senha temporária
5. Clique em **Create user**

Em seguida, defina o papel de admin no banco:

1. Vá em **SQL Editor** e execute:
```sql
UPDATE profiles 
SET role = 'admin', full_name = 'Carlos Polaco'
WHERE email = 'polaco@sabiansabores.com.br';
```

---

## Passo 7 — Adicionar promotores e supervisores

Método 1 — Via Supabase (para criar em lote):
1. Em **Authentication → Users**, clique em **Add user**
2. Preencha e-mail e senha
3. Após criar, execute no SQL Editor:
```sql
UPDATE profiles 
SET role = 'promotor', full_name = 'Nome do Promotor'
WHERE email = 'email@exemplo.com';
```

Método 2 — Via interface admin (futuro):
A tela de Equipes mostrará todos os usuários cadastrados.

---

## Passo 8 — Instalar como app no celular (PWA)

O sistema é um PWA e pode ser instalado nos celulares da equipe sem App Store:

**iPhone/iPad:**
1. Abra `trade.sabiansabores.com.br` no Safari
2. Toque no ícone de compartilhar (📤)
3. Selecione **"Adicionar à Tela Inicial"**

**Android:**
1. Abra `trade.sabiansabores.com.br` no Chrome
2. Toque nos 3 pontinhos (⋮)
3. Selecione **"Adicionar à tela inicial"** ou **"Instalar app"**

---

## Variáveis de ambiente (resumo)

Crie o arquivo `.env.local` na raiz do projeto para desenvolvimento local:

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## Rodando localmente (desenvolvimento)

```bash
# Instalar dependências
npm install

# Copiar variáveis de ambiente
cp .env.local.example .env.local
# Edite .env.local com suas credenciais do Supabase

# Rodar o servidor de desenvolvimento
npm run dev
```

Acesse: http://localhost:3000

---

## Módulos disponíveis

| Módulo | Funcionalidade |
|--------|---------------|
| 📊 Dashboard | KPIs, visitas recentes, alertas, acesso rápido |
| 🏪 PDVs | Cadastro completo de pontos de venda |
| 🗺️ Roteiro | Planejamento de rotas com integração Google Maps |
| 📍 Visitas | Check-in/out com GPS e histórico |
| ✅ Checklists | Criação de modelos com lógica condicional |
| 🏆 Loja Perfeita | Avaliação dos 9 pilares de execução SABIAN |
| 📸 Gôndola | Registro fotográfico de exposição |
| 🔔 Alertas | Monitoramento de ruptura, preço, validade |
| 👥 Equipes | Gestão de promotores e supervisores |
| 📈 Relatórios | BI com gráficos e rankings |
| 💼 CRM | Funil Kanban de oportunidades |
| ⏱️ Ponto | Jornada de trabalho e quilometragem |

---

## Suporte

Em caso de dúvidas:
- Documentação Supabase: [supabase.com/docs](https://supabase.com/docs)
- Documentação Next.js: [nextjs.org/docs](https://nextjs.org/docs)
- Documentação Vercel: [vercel.com/docs](https://vercel.com/docs)

---

*SABIAN SABORES · Sistema de Trade Marketing · © 2025*
