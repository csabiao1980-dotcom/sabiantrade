-- ============================================================
-- SABIAN SABORES - Trade Marketing Platform
-- Schema completo do banco de dados
-- v2: Column names and ENUM values aligned with frontend pages
-- ============================================================

-- Extensões necessárias
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- ============================================================
-- ENUMS (English values matching frontend expectations)
-- ============================================================
CREATE TYPE user_role AS ENUM ('admin', 'supervisor', 'promotor');
CREATE TYPE visit_status AS ENUM ('planned', 'in_progress', 'completed', 'cancelled');
CREATE TYPE alert_severity AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE alert_status AS ENUM ('open', 'in_progress', 'resolved', 'ignored');
CREATE TYPE alert_type AS ENUM ('ruptura', 'preco', 'validade', 'planograma', 'ponto_extra', 'concorrente');
CREATE TYPE crm_stage AS ENUM ('lead', 'qualified', 'proposal', 'negotiation', 'won', 'lost');
CREATE TYPE crm_temperature AS ENUM ('cold', 'warm', 'hot');
CREATE TYPE question_type AS ENUM ('text', 'number', 'select', 'multiselect', 'boolean', 'photo', 'rating', 'date', 'signature');
CREATE TYPE pdv_type AS ENUM ('supermercado', 'hipermercado', 'atacado', 'minimercado', 'conveniencia', 'padaria', 'restaurante', 'bar', 'distribuidora', 'outro');

-- ============================================================
-- PROFILES (usuários do sistema)
-- ============================================================
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'promotor',
  phone TEXT,
  avatar_url TEXT,
  region TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- EQUIPES
-- ============================================================
CREATE TABLE teams (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  region TEXT,
  manager_id UUID REFERENCES profiles(id),
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE team_members (
  team_id UUID REFERENCES teams(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  PRIMARY KEY (team_id, user_id)
);

-- ============================================================
-- PDVS (Pontos de Venda)
-- ============================================================
CREATE TABLE pdvs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT UNIQUE,
  name TEXT NOT NULL,
  type pdv_type NOT NULL DEFAULT 'supermercado',
  chain TEXT,
  channel TEXT,
  segment TEXT,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'SP',
  zip_code TEXT,
  lat DECIMAL(10, 8),
  lng DECIMAL(11, 8),
  contact_name TEXT,
  contact_phone TEXT,
  visit_frequency_days INT DEFAULT 7,
  priority INT DEFAULT 3 CHECK (priority BETWEEN 1 AND 5),
  active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE pdv_segments (
  pdv_id UUID REFERENCES pdvs(id) ON DELETE CASCADE,
  segment TEXT NOT NULL,
  PRIMARY KEY (pdv_id, segment)
);

CREATE TABLE pdv_assignments (
  pdv_id UUID REFERENCES pdvs(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  PRIMARY KEY (pdv_id, user_id)
);

-- ============================================================
-- ROTEIROS
-- ============================================================
CREATE TABLE routes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id),
  date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'planejado' CHECK (status IN ('planejado','em_andamento','concluido','cancelado')),
  total_pdvs INT DEFAULT 0,
  completed_pdvs INT DEFAULT 0,
  total_km DECIMAL(10,2),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE route_pdvs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  route_id UUID NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  pdv_id UUID NOT NULL REFERENCES pdvs(id),
  sequence INT NOT NULL,
  planned_time TIME,
  actual_time TIME,
  status TEXT DEFAULT 'pendente' CHECK (status IN ('pendente','visitado','pulado')),
  UNIQUE (route_id, pdv_id)
);

-- ============================================================
-- VISITAS
-- Column names aligned with frontend pages:
--   promotor_id (was user_id)
--   lat_in / lng_in (was check_in_lat / check_in_lng)
--   duration_min (was duration_minutes)
--   score added
-- ============================================================
CREATE TABLE visits (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  promotor_id UUID NOT NULL REFERENCES profiles(id),
  pdv_id UUID NOT NULL REFERENCES pdvs(id),
  route_id UUID REFERENCES routes(id),
  status visit_status NOT NULL DEFAULT 'in_progress',
  check_in_at TIMESTAMPTZ,
  lat_in DECIMAL(10,8),
  lng_in DECIMAL(11,8),
  check_out_at TIMESTAMPTZ,
  check_out_lat DECIMAL(10,8),
  check_out_lng DECIMAL(11,8),
  duration_min INT,
  km_start DECIMAL(10,2),
  km_end DECIMAL(10,2),
  score DECIMAL(5,2),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE visit_photos (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  visit_id UUID NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('check_in','check_out','gondola','produto','concorrente','ponto_extra','outro')),
  url TEXT NOT NULL,
  lat DECIMAL(10,8),
  lng DECIMAL(11,8),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- CHECKLISTS
-- ============================================================
CREATE TABLE checklist_templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT,
  pdv_types pdv_type[],
  active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE checklist_questions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  template_id UUID NOT NULL REFERENCES checklist_templates(id) ON DELETE CASCADE,
  sequence INT NOT NULL,
  type question_type NOT NULL,
  text TEXT NOT NULL,
  required BOOLEAN DEFAULT true,
  options JSONB,
  conditions JSONB,
  requires_photo BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE checklist_responses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  visit_id UUID NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  template_id UUID NOT NULL REFERENCES checklist_templates(id),
  answers JSONB NOT NULL DEFAULT '{}',
  completed BOOLEAN NOT NULL DEFAULT false,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- LOJA PERFEITA (Perfect Store)
-- scored_at replaces date; pillars include max_score and order_index
-- ============================================================
CREATE TABLE perfect_store_config (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL DEFAULT 'Padrão SABIAN',
  pillars JSONB NOT NULL DEFAULT '[]',
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Configuração padrão com max_score e order_index em cada pilar
INSERT INTO perfect_store_config (name, pillars) VALUES (
  'Padrão SABIAN SABORES',
  '[
    {"id":"preco",       "name":"Preço",           "weight":15, "max_score":100, "order_index":1, "color":"#3B82F6","icon":"tag"},
    {"id":"presenca",    "name":"Presença",         "weight":20, "max_score":100, "order_index":2, "color":"#10B981","icon":"package"},
    {"id":"share",       "name":"Share de Gôndola", "weight":15, "max_score":100, "order_index":3, "color":"#8B5CF6","icon":"bar-chart-2"},
    {"id":"ponto_extra", "name":"Ponto Extra",      "weight":10, "max_score":100, "order_index":4, "color":"#F59E0B","icon":"star"},
    {"id":"portfolio",   "name":"Portfólio",        "weight":15, "max_score":100, "order_index":5, "color":"#EF4444","icon":"list"},
    {"id":"planograma",  "name":"Planograma",       "weight":10, "max_score":100, "order_index":6, "color":"#06B6D4","icon":"layout"},
    {"id":"promocao",    "name":"Promoção",         "weight":5,  "max_score":100, "order_index":7, "color":"#F97316","icon":"percent"},
    {"id":"processos",   "name":"Processos",        "weight":5,  "max_score":100, "order_index":8, "color":"#6B7280","icon":"settings"},
    {"id":"pessoas",     "name":"Pessoas",          "weight":5,  "max_score":100, "order_index":9, "color":"#EC4899","icon":"users"}
  ]'
);

CREATE TABLE perfect_store_scores (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  visit_id UUID NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  pdv_id UUID NOT NULL REFERENCES pdvs(id),
  config_id UUID REFERENCES perfect_store_config(id),
  scored_at DATE NOT NULL DEFAULT CURRENT_DATE,
  total_score DECIMAL(5,2) NOT NULL DEFAULT 0,
  pillar_scores JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- GÔNDOLA (Shelf Analysis)
-- photo_url replaces url; category replaces section; ai_analysis added
-- ============================================================
CREATE TABLE shelf_photos (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  visit_id UUID NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  pdv_id UUID NOT NULL REFERENCES pdvs(id),
  photo_url TEXT NOT NULL,
  category TEXT,
  ai_analysis TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE shelf_analyses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shelf_photo_id UUID NOT NULL REFERENCES shelf_photos(id) ON DELETE CASCADE,
  products_detected JSONB DEFAULT '[]',
  share_own DECIMAL(5,2),
  share_competitor DECIMAL(5,2),
  total_facings INT DEFAULT 0,
  own_facings INT DEFAULT 0,
  out_of_stock BOOLEAN DEFAULT false,
  price_ok BOOLEAN DEFAULT true,
  planogram_ok BOOLEAN DEFAULT true,
  notes TEXT,
  analyzed_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- PESQUISA DE PREÇOS E CONCORRÊNCIA
-- ============================================================
CREATE TABLE price_surveys (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  visit_id UUID NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  pdv_id UUID NOT NULL REFERENCES pdvs(id),
  product_name TEXT NOT NULL,
  is_own_product BOOLEAN DEFAULT true,
  brand TEXT,
  price DECIMAL(10,2) NOT NULL,
  promo_price DECIMAL(10,2),
  in_promo BOOLEAN DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- ALERTAS
-- alert_type column (was type); description and resolution_notes added
-- severity/status ENUMs now in English
-- ============================================================
CREATE TABLE alert_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  alert_type alert_type NOT NULL,
  severity alert_severity NOT NULL DEFAULT 'medium',
  conditions JSONB NOT NULL DEFAULT '{}',
  active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE alerts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  rule_id UUID REFERENCES alert_rules(id),
  pdv_id UUID REFERENCES pdvs(id),
  visit_id UUID REFERENCES visits(id),
  alert_type alert_type NOT NULL,
  severity alert_severity NOT NULL DEFAULT 'medium',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  description TEXT,
  status alert_status NOT NULL DEFAULT 'open',
  resolution_notes TEXT,
  resolved_by UUID REFERENCES profiles(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- PONTO ELETRÔNICO
-- clock_in/clock_out (was check_in/check_out)
-- break_start/break_end (was lunch_start/lunch_end)
-- km_total (was total_km)
-- ============================================================
CREATE TABLE time_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id),
  date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  clock_in TIMESTAMPTZ,
  clock_in_lat DECIMAL(10,8),
  clock_in_lng DECIMAL(11,8),
  break_start TIMESTAMPTZ,
  break_end TIMESTAMPTZ,
  clock_out TIMESTAMPTZ,
  clock_out_lat DECIMAL(10,8),
  clock_out_lng DECIMAL(11,8),
  km_start DECIMAL(10,2),
  km_end DECIMAL(10,2),
  km_total DECIMAL(10,2),
  total_hours DECIMAL(5,2),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, date)
);

-- ============================================================
-- CRM (Funil de Vendas)
-- stage: English ENUM values
-- temperature: English ENUM values
-- ============================================================
CREATE TABLE opportunities (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  pdv_id UUID NOT NULL REFERENCES pdvs(id),
  user_id UUID NOT NULL REFERENCES profiles(id),
  title TEXT NOT NULL,
  stage crm_stage NOT NULL DEFAULT 'lead',
  temperature crm_temperature NOT NULL DEFAULT 'cold',
  value DECIMAL(12,2),
  expected_close DATE,
  probability INT DEFAULT 0 CHECK (probability BETWEEN 0 AND 100),
  notes TEXT,
  won_at TIMESTAMPTZ,
  lost_at TIMESTAMPTZ,
  lost_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE crm_activities (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  opportunity_id UUID NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id),
  type TEXT NOT NULL CHECK (type IN ('visita','ligacao','email','whatsapp','reuniao','outro')),
  title TEXT NOT NULL,
  description TEXT,
  scheduled_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- DASHBOARDS / BI
-- ============================================================
CREATE TABLE kpi_configs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  metric TEXT NOT NULL,
  chart_type TEXT NOT NULL DEFAULT 'bar' CHECK (chart_type IN ('bar','line','pie','doughnut','area','number')),
  filters JSONB DEFAULT '{}',
  color TEXT DEFAULT '#ee8418',
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE dashboards (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  user_id UUID REFERENCES profiles(id),
  is_public BOOLEAN DEFAULT false,
  kpis JSONB DEFAULT '[]',
  layout JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- NOTIFICAÇÕES
-- ============================================================
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info','success','warning','error')),
  read BOOLEAN NOT NULL DEFAULT false,
  link TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- ÍNDICES
-- ============================================================
CREATE INDEX idx_visits_promotor_id ON visits(promotor_id);
CREATE INDEX idx_visits_pdv_id ON visits(pdv_id);
CREATE INDEX idx_visits_created_at ON visits(created_at);
CREATE INDEX idx_visits_status ON visits(status);
CREATE INDEX idx_alerts_status ON alerts(status);
CREATE INDEX idx_alerts_pdv_id ON alerts(pdv_id);
CREATE INDEX idx_perfect_store_pdv_scored_at ON perfect_store_scores(pdv_id, scored_at);
CREATE INDEX idx_routes_user_date ON routes(user_id, date);
CREATE INDEX idx_pdvs_active ON pdvs(active);
CREATE INDEX idx_profiles_role ON profiles(role);
CREATE INDEX idx_time_records_user_date ON time_records(user_id, date);

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE pdvs ENABLE ROW LEVEL SECURITY;
ALTER TABLE visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE perfect_store_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE time_records ENABLE ROW LEVEL SECURITY;

-- Políticas: admin vê tudo, promotor vê apenas o seu
CREATE POLICY "Profiles: usuário vê o próprio" ON profiles
  FOR ALL USING (auth.uid() = id OR EXISTS (
    SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role IN ('admin','supervisor')
  ));

CREATE POLICY "PDVs: todos autenticados podem ler" ON pdvs
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "PDVs: apenas admin pode modificar" ON pdvs
  FOR ALL USING (EXISTS (
    SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin'
  ));

CREATE POLICY "Visitas: promotor vê as próprias, admin/supervisor vê todas" ON visits
  FOR ALL USING (
    promotor_id = auth.uid() OR EXISTS (
      SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role IN ('admin','supervisor')
    )
  );

CREATE POLICY "Alertas: todos autenticados podem ler" ON alerts
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Rotas: promotor vê as próprias, gestores veem todas" ON routes
  FOR ALL USING (
    user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role IN ('admin','supervisor')
    )
  );

CREATE POLICY "Ponto: usuário vê o próprio" ON time_records
  FOR ALL USING (
    user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role IN ('admin','supervisor')
    )
  );

CREATE POLICY "Notificações: usuário vê as próprias" ON notifications
  FOR ALL USING (user_id = auth.uid());

CREATE POLICY "CRM: promotor vê os próprios" ON opportunities
  FOR ALL USING (
    user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role IN ('admin','supervisor')
    )
  );

-- ============================================================
-- FUNÇÕES E TRIGGERS
-- ============================================================

-- Criar profile automaticamente ao criar usuário
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'promotor')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Calcular duração da visita ao finalizar
CREATE OR REPLACE FUNCTION calculate_visit_duration()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.check_out_at IS NOT NULL AND NEW.check_in_at IS NOT NULL THEN
    NEW.duration_min := EXTRACT(EPOCH FROM (NEW.check_out_at - NEW.check_in_at)) / 60;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_visit_duration
  BEFORE UPDATE ON visits
  FOR EACH ROW EXECUTE FUNCTION calculate_visit_duration();

-- Atualizar updated_at automaticamente
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_pdvs_updated_at BEFORE UPDATE ON pdvs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_opportunities_updated_at BEFORE UPDATE ON opportunities
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
