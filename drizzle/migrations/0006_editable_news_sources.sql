CREATE TABLE public.news_sources (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, url text NOT NULL UNIQUE, kind text NOT NULL CHECK(kind IN ('RSS','Página')), state text NOT NULL DEFAULT 'BR', category text NOT NULL DEFAULT 'tributario', active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.news_sources TO service_role;
ALTER TABLE public.news_sources ENABLE ROW LEVEL SECURITY;
INSERT INTO public.news_sources(name,url,kind,state,category) VALUES
('Receita Federal','https://www.gov.br/receitafederal/pt-br/assuntos/noticias/RSS','RSS','BR','tributario'),
('Agência Câmara','https://www.camara.leg.br/noticias/rss/dinamico/ECONOMIA','RSS','BR','tributario'),
('Agência Brasil','https://agenciabrasil.ebc.com.br/rss/economia/feed.xml','RSS','BR','tributario'),
('Conselho Federal de Contabilidade','https://cfc.org.br/feed/','RSS','BR','contabil'),
('Agência Senado','https://www12.senado.leg.br/noticias/feed/todasnoticias/RSS','RSS','BR','tributario'),
('Secretaria da Economia/GO','https://goias.gov.br/economia/feed/','RSS','GO','tributario'),
('Diário Oficial da União','https://www.in.gov.br/servicos/diario-oficial-da-uniao/destaques-do-diario-oficial-da-uniao','Página','BR','dou'),
('Ministério da Fazenda','https://www.gov.br/fazenda/pt-br/assuntos/noticias','Página','BR','tributario'),
('SEF/MG','https://www.fazenda.mg.gov.br/noticias/','Página','MG','tributario'),
('SEFA/PR','https://www.fazenda.pr.gov.br/Noticias','Página','PR','tributario'),
('Receita Estadual/RS','https://receita.fazenda.rs.gov.br/noticias','Página','RS','tributario'),
('SEF/SC','https://www.sef.sc.gov.br/noticias','Página','SC','tributario'),
('SEFAZ/ES','https://sefaz.es.gov.br/Noticias','Página','ES','tributario'),
('Secretaria de Economia/DF','https://www.economia.df.gov.br/noticias','Página','DF','tributario'),
('SEFAZ/MS','https://www.sefaz.ms.gov.br/noticias-nfcon/','Página','MS','tributario'),
('SEFAZ/PE','https://www.sefaz.pe.gov.br/Noticias','Página','PE','tributario'),
('DREI','https://www.gov.br/empresas-e-negocios/pt-br/drei/noticias','Página','BR','societario'),
('Comitê de Pronunciamentos Contábeis','https://www.cpc.org.br/CPC','Página','BR','contabil'),
('IFRS Foundation','https://www.ifrs.org/news-and-events/news/','Página','BR','contabil');