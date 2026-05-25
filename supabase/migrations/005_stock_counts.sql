-- ============================================================
-- Migration 005: Contagem de estoque por visita
-- Scanner de código de barras pelos promotores
-- ============================================================

CREATE TABLE IF NOT EXISTS stock_counts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_id      uuid REFERENCES visits(id) ON DELETE CASCADE,
  pdv_id        uuid NOT NULL REFERENCES pdvs(id) ON DELETE CASCADE,
  product_id    uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  counted_by    uuid REFERENCES profiles(id),

  qty_shelf     int NOT NULL DEFAULT 0,       -- quantidade na gôndola
  qty_storage   int NOT NULL DEFAULT 0,       -- quantidade no depósito
  price_found   numeric(10,2),                -- preço encontrado na etiqueta
  expiry_date   date,                         -- validade do item mais antigo (PEPS)

  barcode_used  text,                         -- código de barras escaneado
  notes         text,

  counted_at    timestamptz NOT NULL DEFAULT now(),
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_stock_counts_visit    ON stock_counts(visit_id);
CREATE INDEX IF NOT EXISTS idx_stock_counts_pdv      ON stock_counts(pdv_id);
CREATE INDEX IF NOT EXISTS idx_stock_counts_product  ON stock_counts(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_counts_date     ON stock_counts(counted_at);

-- RLS
ALTER TABLE stock_counts ENABLE ROW LEVEL SECURITY;

-- Admin e supervisor: lêem tudo
CREATE POLICY "admin_supervisor_read_stock_counts" ON stock_counts
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin','supervisor'))
  );

-- Promotor: lê apenas suas próprias contagens
CREATE POLICY "promotor_read_own_stock_counts" ON stock_counts
  FOR SELECT USING (
    counted_by = auth.uid()
  );

-- Qualquer usuário autenticado pode inserir
CREATE POLICY "auth_insert_stock_counts" ON stock_counts
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- Promotor pode atualizar suas próprias contagens (mesma sessão)
CREATE POLICY "promotor_update_own_stock_counts" ON stock_counts
  FOR UPDATE USING (counted_by = auth.uid());

-- Admin pode deletar
CREATE POLICY "admin_delete_stock_counts" ON stock_counts
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- View útil para relatórios: última contagem por produto/PDV
CREATE OR REPLACE VIEW latest_stock_counts AS
SELECT DISTINCT ON (pdv_id, product_id)
  sc.id,
  sc.pdv_id,
  sc.product_id,
  sc.visit_id,
  sc.qty_shelf,
  sc.qty_storage,
  sc.qty_shelf + sc.qty_storage AS qty_total,
  sc.price_found,
  sc.expiry_date,
  sc.counted_at,
  p.name  AS product_name,
  p.sku   AS product_sku,
  p.category AS product_category,
  pdv.name AS pdv_name
FROM stock_counts sc
JOIN products p   ON p.id = sc.product_id
JOIN pdvs pdv     ON pdv.id = sc.pdv_id
ORDER BY pdv_id, product_id, counted_at DESC;
