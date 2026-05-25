-- ============================================================
-- DADOS INICIAIS (SEED)
-- ============================================================

-- PDVs de exemplo para SABIAN SABORES
INSERT INTO pdvs (code, name, type, chain, address, city, state, lat, lng, contact_name, visit_frequency_days, priority) VALUES
('SP001', 'Extra Paulista', 'hipermercado', 'GPA', 'Av. Paulista, 1000', 'São Paulo', 'SP', -23.5636, -46.6514, 'João Silva', 7, 5),
('SP002', 'Pão de Açúcar Consolação', 'supermercado', 'GPA', 'R. da Consolação, 500', 'São Paulo', 'SP', -23.5510, -46.6450, 'Maria Santos', 7, 4),
('SP003', 'Carrefour Tatuapé', 'hipermercado', 'Carrefour', 'R. Tuiuti, 315', 'São Paulo', 'SP', -23.5422, -46.5820, 'Carlos Oliveira', 14, 5),
('SP004', 'Mercadão da Vila Madalena', 'minimercado', 'Independente', 'R. Fradique Coutinho, 200', 'São Paulo', 'SP', -23.5570, -46.6880, 'Ana Lima', 7, 3),
('SP005', 'Atacadão Santo André', 'atacado', 'Carrefour', 'Av. Industrial, 600', 'Santo André', 'SP', -23.6560, -46.5380, 'Pedro Costa', 14, 4);

-- Alert rules padrão
INSERT INTO alert_rules (name, alert_type, severity, conditions) VALUES
('Ruptura de produto SABIAN', 'ruptura', 'high', '{"product_brand": "SABIAN", "out_of_stock": true}'),
('Preço abaixo do mínimo', 'preco', 'high', '{"min_price_variance": -0.10}'),
('Produto próximo do vencimento', 'validade', 'medium', '{"days_to_expiry": 30}'),
('Concorrente com ponto extra', 'concorrente', 'medium', '{"competitor_extra_point": true}'),
('Planograma fora do padrão', 'planograma', 'low', '{"planogram_compliance": false}');

-- Checklist template padrão para visita
INSERT INTO checklist_templates (name, description) VALUES
('Visita Padrão SABIAN', 'Checklist obrigatório em todas as visitas aos PDVs');

-- Questões do checklist (serão inseridas após obter o template_id)
-- Execute manualmente após criar o template ou use a interface
