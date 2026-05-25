// ============================================================
// TIPOS TYPESCRIPT - SABIAN TRADE
// ============================================================

export type UserRole = 'admin' | 'supervisor' | 'promotor'
export type VisitStatus = 'planejada' | 'em_andamento' | 'concluida' | 'cancelada'
export type AlertSeverity = 'baixa' | 'media' | 'alta' | 'critica'
export type AlertStatus = 'aberto' | 'resolvido' | 'ignorado'
export type AlertType = 'ruptura' | 'preco' | 'validade' | 'planograma' | 'ponto_extra' | 'concorrente'
export type CrmStage = 'prospeccao' | 'qualificacao' | 'proposta' | 'negociacao' | 'fechado_ganho' | 'fechado_perdido'
export type CrmTemperature = 'frio' | 'morno' | 'quente'
export type PdvType = 'supermercado' | 'hipermercado' | 'atacado' | 'minimercado' | 'conveniencia' | 'padaria' | 'restaurante' | 'bar' | 'distribuidora' | 'outro'

export interface Profile {
  id: string
  email: string
  full_name: string
  role: UserRole
  phone?: string
  avatar_url?: string
  region?: string
  active: boolean
  created_at: string
  updated_at: string
}

export interface Team {
  id: string
  name: string
  region?: string
  manager_id?: string
  active: boolean
  created_at: string
  manager?: Profile
  members?: Profile[]
}

export interface PDV {
  id: string
  code?: string
  name: string
  type: PdvType
  chain?: string
  address: string
  city: string
  state: string
  zip_code?: string
  lat?: number
  lng?: number
  contact_name?: string
  contact_phone?: string
  visit_frequency_days: number
  priority: number
  active: boolean
  notes?: string
  created_at: string
  updated_at: string
}

export interface Route {
  id: string
  user_id: string
  date: string
  status: string
  total_pdvs: number
  completed_pdvs: number
  total_km?: number
  notes?: string
  created_at: string
  user?: Profile
  route_pdvs?: RoutePDV[]
}

export interface RoutePDV {
  id: string
  route_id: string
  pdv_id: string
  sequence: number
  planned_time?: string
  actual_time?: string
  status: string
  pdv?: PDV
}

export interface Visit {
  id: string
  user_id: string
  pdv_id: string
  route_id?: string
  status: VisitStatus
  check_in_at?: string
  check_in_lat?: number
  check_in_lng?: number
  check_out_at?: string
  check_out_lat?: number
  check_out_lng?: number
  duration_minutes?: number
  km_start?: number
  km_end?: number
  notes?: string
  created_at: string
  user?: Profile
  pdv?: PDV
  photos?: VisitPhoto[]
  checklist_responses?: ChecklistResponse[]
  perfect_store_score?: PerfectStoreScore
}

export interface VisitPhoto {
  id: string
  visit_id: string
  type: string
  url: string
  lat?: number
  lng?: number
  notes?: string
  created_at: string
}

export interface ChecklistTemplate {
  id: string
  name: string
  description?: string
  pdv_types?: PdvType[]
  active: boolean
  created_by?: string
  created_at: string
  questions?: ChecklistQuestion[]
}

export interface ChecklistQuestion {
  id: string
  template_id: string
  sequence: number
  type: string
  text: string
  required: boolean
  options?: string[]
  conditions?: Record<string, unknown>
  requires_photo: boolean
}

export interface ChecklistResponse {
  id: string
  visit_id: string
  template_id: string
  answers: Record<string, unknown>
  completed: boolean
  completed_at?: string
  created_at: string
  template?: ChecklistTemplate
}

export interface PerfectStorePillar {
  id: string
  name: string
  weight: number
  color: string
  icon: string
}

export interface PerfectStoreConfig {
  id: string
  name: string
  pillars: PerfectStorePillar[]
  active: boolean
  created_at: string
}

export interface PerfectStoreScore {
  id: string
  visit_id: string
  pdv_id: string
  config_id?: string
  date: string
  total_score: number
  pillar_scores: Record<string, number>
  created_at: string
  pdv?: PDV
}

export interface ShelfPhoto {
  id: string
  visit_id: string
  pdv_id: string
  url: string
  section?: string
  created_at: string
  analysis?: ShelfAnalysis
}

export interface ShelfAnalysis {
  id: string
  shelf_photo_id: string
  products_detected: unknown[]
  share_own?: number
  share_competitor?: number
  total_facings: number
  own_facings: number
  out_of_stock: boolean
  price_ok: boolean
  planogram_ok: boolean
  notes?: string
  analyzed_by?: string
  created_at: string
}

export interface PriceSurvey {
  id: string
  visit_id: string
  pdv_id: string
  product_name: string
  is_own_product: boolean
  brand?: string
  price: number
  promo_price?: number
  in_promo: boolean
  notes?: string
  created_at: string
}

export interface Alert {
  id: string
  rule_id?: string
  pdv_id?: string
  visit_id?: string
  type: AlertType
  severity: AlertSeverity
  title: string
  message: string
  status: AlertStatus
  resolved_by?: string
  resolved_at?: string
  created_at: string
  pdv?: PDV
}

export interface TimeRecord {
  id: string
  user_id: string
  date: string
  check_in?: string
  check_in_lat?: number
  check_in_lng?: number
  lunch_start?: string
  lunch_end?: string
  check_out?: string
  check_out_lat?: number
  check_out_lng?: number
  km_start?: number
  km_end?: number
  total_km?: number
  total_hours?: number
  notes?: string
  created_at: string
  user?: Profile
}

export interface Opportunity {
  id: string
  pdv_id: string
  user_id: string
  title: string
  stage: CrmStage
  temperature: CrmTemperature
  value?: number
  expected_close?: string
  probability: number
  notes?: string
  won_at?: string
  lost_at?: string
  lost_reason?: string
  created_at: string
  updated_at: string
  pdv?: PDV
  user?: Profile
}

export interface CrmActivity {
  id: string
  opportunity_id: string
  user_id: string
  type: string
  title: string
  description?: string
  scheduled_at?: string
  completed_at?: string
  created_at: string
  user?: Profile
}

export interface Notification {
  id: string
  user_id: string
  title: string
  message: string
  type: string
  read: boolean
  link?: string
  created_at: string
}

// Dashboard KPIs
export interface DashboardKPI {
  label: string
  value: number | string
  change?: number
  changeLabel?: string
  icon: string
  color: string
}
