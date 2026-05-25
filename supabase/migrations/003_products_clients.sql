-- ============================================================
-- Migration 003: Produtos, Clientes, Mix PDV, Pedidos
-- SABIAN SABORES Trade Marketing
-- ============================================================

-- ============================================================
-- PRODUCTS — catálogo de produtos SABIAN
-- ============================================================
CREATE TABLE IF NOT EXISTS products (
  id            uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  sku           text UNIQUE,
  name          text NOT NULL,
  description   text,
  category      text,                    -- ex: Temperos, Molhos, Caldos, Farinhas
  subcategory   text,
  unit          text DEFAULT 'un',       -- un, kg, g, ml, l, cx, fardo
  weight_g      numeric,                 -- peso em gramas
  price_cost    numeric(10,2),           -- preço de custo
  price_suggested numeric(10,2),         -- preço sugerido ao consumidor
  price_trade   numeric(10,2),           -- preço ao PDV/distribuidor
  photo_url     text,
  barcode       text,
  active        boolean DEFAULT true,
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now()
);

ALTER TABLE products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated can view products"
  ON products FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin/supervisor can manage products"
  ON products FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin','supervisor'))
  );

-- ============================================================
-- CLIENTS — clientes corporativos (redes, distribuidores)
-- ============================================================
CREATE TABLE IF NOT EXISTS clients (
  id            uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  code          text UNIQUE,
  name          text NOT NULL,
  trade_name    text,                    -- nome fantasia
  client_type   text DEFAULT 'retailer', -- retailer, distributor, wholesale, foodservice, other
  cnpj          text,
  ie            text,                    -- inscrição estadual
  contact_name  text,
  contact_phone text,
  contact_email text,
  address       text,
  city          text,
  state         text,
  zip_code      text,
  credit_limit  numeric(10,2),
  payment_term  text,                    -- ex: 30/60/90 dias
  notes         text,
  active        boolean DEFAULT true,
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now()
);

ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated can view clients"
  ON clients FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin/supervisor can manage clients"
  ON clients FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin','supervisor'))
  );

-- Link PDV → Client (um PDV pode pertencer a um cliente/rede)
ALTER TABLE pdvs ADD COLUMN IF NOT EXISTS client_id uuid REFERENCES clients(id) ON DELETE SET NULL;

-- ============================================================
-- PDV_PRODUCTS — mix de produtos por PDV
-- Quais produtos devem estar presentes em cada PDV
-- ============================================================
CREATE TABLE IF NOT EXISTS pdv_products (
  id            uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  pdv_id        uuid REFERENCES pdvs(id) ON DELETE CASCADE NOT NULL,
  product_id    uuid REFERENCES products(id) ON DELETE CASCADE NOT NULL,
  target_qty    integer DEFAULT 1,       -- quantidade alvo (facing / unidades mínimas)
  min_stock     integer,                 -- estoque mínimo esperado
  is_featured   boolean DEFAULT false,   -- produto destaque / ponta de gôndola
  active        boolean DEFAULT true,
  added_by      uuid REFERENCES profiles(id),
  created_at    timestamptz DEFAULT now(),
  UNIQUE(pdv_id, product_id)
);

ALTER TABLE pdv_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated can view pdv_products"
  ON pdv_products FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin/supervisor can manage pdv_products"
  ON pdv_products FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin','supervisor'))
  );

-- ============================================================
-- ORDERS — pedidos registrados por visita ou cliente
-- ============================================================
CREATE TABLE IF NOT EXISTS orders (
  id            uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  order_number  text UNIQUE DEFAULT ('PED-' || to_char(now(), 'YYYYMMDD') || '-' || floor(random()*9000+1000)::text),
  pdv_id        uuid REFERENCES pdvs(id) ON DELETE SET NULL,
  client_id     uuid REFERENCES clients(id) ON DELETE SET NULL,
  visit_id      uuid REFERENCES visits(id) ON DELETE SET NULL,
  created_by    uuid REFERENCES profiles(id),
  status        text DEFAULT 'draft',    -- draft, confirmed, processing, delivered, cancelled
  payment_method text,                   -- dinheiro, boleto, pix, cartao, prazo
  payment_term  text,
  subtotal      numeric(10,2) DEFAULT 0,
  discount      numeric(10,2) DEFAULT 0,
  total         numeric(10,2) DEFAULT 0,
  notes         text,
  delivery_date date,
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now()
);

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own orders"
  ON orders FOR SELECT TO authenticated
  USING (
    created_by = auth.uid()
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin','supervisor'))
  );
CREATE POLICY "Authenticated can insert orders"
  ON orders FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY "Users can update own orders"
  ON orders FOR UPDATE TO authenticated
  USING (
    created_by = auth.uid()
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin','supervisor'))
  );

-- ============================================================
-- ORDER_ITEMS — itens de cada pedido
-- ============================================================
CREATE TABLE IF NOT EXISTS order_items (
  id            uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id      uuid REFERENCES orders(id) ON DELETE CASCADE NOT NULL,
  product_id    uuid REFERENCES products(id) ON DELETE RESTRICT NOT NULL,
  qty           numeric(10,3) NOT NULL DEFAULT 1,
  unit_price    numeric(10,2) NOT NULL DEFAULT 0,
  discount_pct  numeric(5,2) DEFAULT 0,
  total         numeric(10,2) GENERATED ALWAYS AS (
                  ROUND(qty * unit_price * (1 - discount_pct / 100), 2)
                ) STORED,
  notes         text,
  created_at    timestamptz DEFAULT now()
);

ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view order items"
  ON order_items FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = order_id
      AND (o.created_by = auth.uid()
           OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin','supervisor')))
    )
  );
CREATE POLICY "Users can insert order items"
  ON order_items FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = order_id AND o.created_by = auth.uid()
    )
  );
CREATE POLICY "Users can update order items"
  ON order_items FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = order_id
      AND (o.created_by = auth.uid()
           OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin','supervisor')))
    )
  );
CREATE POLICY "Users can delete order items"
  ON order_items FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM orders o
      WHERE o.id = order_id AND o.created_by = auth.uid()
    )
  );

-- ============================================================
-- TRIGGERS — updated_at automático
-- ============================================================
CREATE TRIGGER set_updated_at_products
  BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER set_updated_at_clients
  BEFORE UPDATE ON clients
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER set_updated_at_orders
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- TRIGGER — recalcular totais do pedido ao inserir/atualizar itens
-- ============================================================
CREATE OR REPLACE FUNCTION recalc_order_totals()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  UPDATE orders SET
    subtotal = (SELECT COALESCE(SUM(total), 0) FROM order_items WHERE order_id = COALESCE(NEW.order_id, OLD.order_id)),
    total    = (SELECT COALESCE(SUM(total), 0) FROM order_items WHERE order_id = COALESCE(NEW.order_id, OLD.order_id)) - COALESCE(discount, 0),
    updated_at = now()
  WHERE id = COALESCE(NEW.order_id, OLD.order_id);
  RETURN NEW;
END;
$$;

CREATE TRIGGER recalc_totals_on_item_change
  AFTER INSERT OR UPDATE OR DELETE ON order_items
  FOR EACH ROW EXECUTE FUNCTION recalc_order_totals();

-- ============================================================
-- SEED — produtos de exemplo SABIAN SABORES
-- ============================================================
INSERT INTO products (sku, name, category, subcategory, unit, weight_g, price_suggested, price_trade, active) VALUES
  ('SAB-001', 'Tempero Completo SABIAN 1kg',       'Temperos', 'Tempero Completo', 'un', 1000, 12.90, 8.50, true),
  ('SAB-002', 'Tempero Completo SABIAN 500g',       'Temperos', 'Tempero Completo', 'un', 500,   7.90, 5.20, true),
  ('SAB-003', 'Tempero Completo SABIAN 200g',       'Temperos', 'Tempero Completo', 'un', 200,   3.90, 2.50, true),
  ('SAB-004', 'Tempero Completo SABIAN Sachê 10g',  'Temperos', 'Tempero Completo', 'cx', 200,   8.90, 5.80, true),
  ('SAB-005', 'Tempero de Frango SABIAN 1kg',       'Temperos', 'Tempero Específico', 'un', 1000,13.90, 9.10, true),
  ('SAB-006', 'Tempero de Carne SABIAN 1kg',        'Temperos', 'Tempero Específico', 'un', 1000,13.90, 9.10, true),
  ('SAB-007', 'Sal Temperado SABIAN 1kg',           'Temperos', 'Sal Temperado',    'un', 1000,  9.90, 6.50, true),
  ('SAB-008', 'Alho em Pó SABIAN 200g',             'Especiarias', 'Alho',          'un', 200,   6.90, 4.40, true),
  ('SAB-009', 'Colorau SABIAN 200g',                'Especiarias', 'Colorau',       'un', 200,   4.90, 3.10, true),
  ('SAB-010', 'Mix Tempero Churrasco SABIAN 500g',  'Temperos', 'Churrasco',        'un', 500,  11.90, 7.80, true)
ON CONFLICT (sku) DO NOTHING;

-- Seed clients de exemplo
INSERT INTO clients (code, name, trade_name, client_type, contact_name, city, state, active) VALUES
  ('CLI-001', 'GPA Comércio e Indústria Ltda', 'Pão de Açúcar / Extra', 'retailer',     'Compras GPA',     'São Paulo',    'SP', true),
  ('CLI-002', 'Atacadão S.A.',                  'Atacadão',              'wholesale',    'Compras Atacadão','São Paulo',    'SP', true),
  ('CLI-003', 'Carrefour Comércio Ltda',        'Carrefour',             'retailer',     'Compras Carrefour','São Paulo',   'SP', true),
  ('CLI-004', 'Makro Atacado S.A.',              'Makro',                 'wholesale',    'Compras Makro',   'Santo André',  'SP', true),
  ('CLI-005', 'Distribuidora Central Alimentos', 'Distribuidora Central', 'distributor', 'Carlos Mendes',   'Campinas',     'SP', true)
ON CONFLICT (code) DO NOTHING;
