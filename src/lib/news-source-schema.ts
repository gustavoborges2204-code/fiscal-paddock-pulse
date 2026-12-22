import { z } from 'zod';
import { googleNewsDomain, officialUrl } from './official-news';
import { CATEGORIES, NATIONAL, STATES } from './radar';
export const newsSourceSchema = z.object({
  id: z.string().uuid().optional(), name: z.string().trim().min(2).max(100),
  url: z.string().url().refine(value => officialUrl(value) || !!googleNewsDomain(value), 'Use um endereço HTTPS de fonte oficial aberta'),
  kind: z.enum(['RSS', 'Página']), state: z.enum([NATIONAL, ...STATES]),
  category: z.string().refine(value => CATEGORIES.some(c => c.id === value)), active: z.boolean(),
});
export type NewsSourceDraft = z.infer<typeof newsSourceSchema>;
