
CREATE TABLE public.news_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  bullets text[] NOT NULL DEFAULT '{}',
  source text NOT NULL DEFAULT '',
  url text,
  state text NOT NULL DEFAULT 'BR',
  category text NOT NULL DEFAULT 'tributario',
  tax text,
  section text NOT NULL DEFAULT '',
  read_minutes int NOT NULL DEFAULT 2,
  published_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.news_items TO anon, authenticated;
GRANT ALL ON public.news_items TO service_role;
ALTER TABLE public.news_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "news public read" ON public.news_items FOR SELECT TO anon, authenticated USING (true);
CREATE INDEX news_items_published_idx ON public.news_items (published_at DESC);

CREATE TABLE public.race_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  series text NOT NULL,
  title text NOT NULL,
  modality text NOT NULL DEFAULT 'real',
  starts_at timestamptz NOT NULL,
  duration_minutes int NOT NULL DEFAULT 120,
  channel text NOT NULL,
  stream_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.race_events TO anon, authenticated;
GRANT ALL ON public.race_events TO service_role;
ALTER TABLE public.race_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "races public read" ON public.race_events FOR SELECT TO anon, authenticated USING (true);
CREATE INDEX race_events_starts_idx ON public.race_events (starts_at);

CREATE TABLE public.user_preferences (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  states text[] NOT NULL DEFAULT '{BR,SP}',
  categories text[] NOT NULL DEFAULT '{tributario,dou}',
  send_time text NOT NULL DEFAULT '08:00',
  daily_limit int NOT NULL DEFAULT 5,
  emails text[] NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT true,
  last_sent_on date,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.user_preferences TO service_role;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.email_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL DEFAULT 'test',
  recipients text[] NOT NULL DEFAULT '{}',
  item_count int NOT NULL DEFAULT 0,
  status text NOT NULL,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.email_sends TO service_role;
ALTER TABLE public.email_sends ENABLE ROW LEVEL SECURITY;
CREATE INDEX email_sends_created_idx ON public.email_sends (created_at DESC);

INSERT INTO public.user_preferences (id, states, categories, send_time, daily_limit, emails)
VALUES (1, '{BR,SP,MG,PR}', '{tributario,trabalhista,contabil,dou}', '08:00', 5, '{gustavoborges2204@gmail.com}');

INSERT INTO public.news_items (title, summary, bullets, source, url, state, category, tax, section, read_minutes, published_at) VALUES
('Reforma Tributária: Comitê Gestor detalha transição para 2027',
 'Nova resolução do Comitê Gestor do IBS redefine o cronograma de alíquotas-teste e o aproveitamento de créditos acumulados de ICMS durante a convivência dos dois sistemas.',
 '{"Alíquota-teste de 0,1% de IBS segue em 2026 e CBS assume alíquota cheia em 2027","Créditos de ICMS acumulados terão compensação em 240 meses","Split payment obrigatório para grandes contribuintes"}',
 'Diário Oficial da União','https://www.in.gov.br','BR','tributario','IBS','Legislação Federal',3, '2026-11-27 09:10-03'),
('ICMS em São Paulo: TJSP mantém exigência de cálculo consolidado',
 'Câmara de Direito Público exclui o DIFAL da base e abre precedente para revisão de autos de infração.',
 '{"Decisão afasta DIFAL da base de cálculo do ICMS próprio","Contribuintes autuados podem pedir revisão","Fazenda paulista ainda pode recorrer ao STJ"}',
 'TJSP','https://www.tjsp.jus.br','SP','tributario','ICMS','Tribunais Estaduais',2, '2026-11-27 08:20-03'),
('NFS-e Nacional: Novos prazos publicados no DOU',
 'Municípios que ainda não aderiram ao padrão nacional da NFS-e ganham novo cronograma, alinhado à cobrança do IBS municipal pelo CGIBS.',
 '{"Adesão obrigatória ao emissor nacional até janeiro de 2027","Campos de IBS e CBS passam a ser exigidos no leiaute","Empresas de serviços devem revisar seus ERPs"}',
 'Receita Federal','https://www.gov.br/nfse','BR','tributario','ISS','Obrigações Acessórias',2, '2026-11-26 18:00-03'),
('CBS: Receita publica manual de apuração assistida',
 'Manual explica como o contribuinte confere a apuração pré-preenchida da CBS e contesta divergências antes do vencimento.',
 '{"Apuração assistida chega para todo o Lucro Real em 2027","Divergências podem ser contestadas no portal","Prazo de contestação é de 10 dias"}',
 'Receita Federal','https://www.gov.br/receitafederal','BR','tributario','CBS','Legislação Federal',3, '2026-11-26 11:30-03'),
('RJ prorroga benefício de ICMS para o setor de óleo e gás',
 'Decreto estadual estende o regime especial até a extinção gradual do ICMS prevista na reforma.',
 '{"Benefício vale até dezembro de 2032","Contrapartida de investimento mínimo no estado","Fundo de compensação federal cobre perdas"}',
 'SEFAZ-RJ','https://www.fazenda.rj.gov.br','RJ','tributario','ICMS','Estados',2, '2026-11-26 09:00-03'),
('MG regulamenta transação de débitos de ICMS com descontos de até 70%',
 'Programa mineiro permite parcelar dívidas inscritas em até 120 meses com redução de multas e juros.',
 '{"Adesão até 31 de janeiro de 2027","Desconto maior para pagamento à vista","Inclui débitos em discussão judicial"}',
 'SEF-MG','https://www.fazenda.mg.gov.br','MG','tributario','ICMS','Estados',2, '2026-11-25 15:00-03'),
('PR antecipa cronograma do split payment para o varejo',
 'Paraná integra adquirentes de cartão ao piloto do recolhimento automático do IBS.',
 '{"Piloto começa com 300 empresas","Adquirentes retêm o imposto na liquidação","Resultados guiam a regra nacional"}',
 'SEFA-PR','https://www.fazenda.pr.gov.br','PR','tributario','IBS','Estados',2, '2026-11-25 10:00-03'),
('eSocial: nova versão do leiaute entra em produção em janeiro',
 'Versão S-1.4 traz ajustes nos eventos de remuneração e na consolidação do FGTS Digital.',
 '{"Ambiente de testes já disponível","Mudanças nos eventos S-1200 e S-1210","Empresas devem atualizar folha até dezembro"}',
 'Portal eSocial','https://www.gov.br/esocial','BR','trabalhista',NULL,'Trabalhista',2, '2026-11-26 14:00-03'),
('CPC publica revisão sobre reconhecimento de créditos de IBS e CBS',
 'Orientação técnica explica como contabilizar créditos dos novos tributos no período de transição.',
 '{"Créditos reconhecidos como ativo circulante","Divulgação obrigatória em nota explicativa","Vale para exercícios iniciados em 2027"}',
 'CPC','https://www.cpc.org.br','BR','contabil',NULL,'Contábil',3, '2026-11-24 16:00-03'),
('DREI simplifica alteração contratual de sociedades limitadas',
 'Instrução normativa dispensa reconhecimento de firma e amplia assinatura eletrônica nas Juntas.',
 '{"Assinatura gov.br aceita em todos os atos","Prazo de registro cai para 2 dias úteis","Vale também para EIRELI convertidas"}',
 'DREI','https://www.gov.br/drei','BR','societario',NULL,'Societário',2, '2026-11-24 10:00-03'),
('Copom mantém Selic e sinaliza cortes graduais em 2027',
 'Comitê destaca desaceleração da inflação de serviços e incertezas fiscais.',
 '{"Selic mantida na última reunião do ano","Projeção de IPCA dentro da meta em 2027","Mercado espera início de cortes no 1º trimestre"}',
 'Banco Central','https://www.bcb.gov.br','BR','economia',NULL,'Economia',2, '2026-11-25 19:00-03');

INSERT INTO public.race_events (series, title, modality, starts_at, duration_minutes, channel, stream_url) VALUES
('Stock Car','Stock Car — Etapa Interlagos (Corrida 1)','real','2026-11-28 13:30-03',90,'Band / YouTube','https://www.youtube.com/@StockCarOficial'),
('F1','F1 — GP de Abu Dhabi (Classificação)','real','2026-11-28 15:00-03',75,'BandSports','https://www.band.uol.com.br/esportes/automobilismo/formula-1'),
('Copa Truck','Copa Truck — Corrida 2','real','2026-11-29 12:10-03',60,'SporTV','https://ge.globo.com/motor/'),
('F1','F1 — GP de Abu Dhabi (Corrida)','real','2026-11-29 10:00-03',120,'Band','https://www.band.uol.com.br/esportes/automobilismo/formula-1'),
('iRacing','Copa Brasil iRacing — Spa','virtual','2026-11-29 20:00-03',120,'YouTube IRB Esports','https://www.youtube.com/@IRBEsports'),
('F1BC','F1BC — GP do Brasil (Liga Virtual)','virtual','2026-11-28 21:00-03',100,'Twitch F1BC','https://www.twitch.tv/f1bc'),
('Porsche Cup','Porsche Cup — Final da Temporada','real','2026-12-05 11:00-03',60,'SporTV / YouTube','https://www.youtube.com/@PorscheCupBrasil'),
('Stock Car','Stock Car — Super Final Interlagos','real','2026-12-06 13:30-03',90,'Band / YouTube','https://www.youtube.com/@StockCarOficial'),
('iRacing','Copa Brasil iRacing — Interlagos (Final)','virtual','2026-12-06 20:00-03',120,'YouTube IRB Esports','https://www.youtube.com/@IRBEsports');
