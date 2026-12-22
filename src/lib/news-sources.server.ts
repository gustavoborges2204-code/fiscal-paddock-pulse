import { supabaseAdmin } from '@/integrations/supabase/client.server';
export async function loadNewsSources(activeOnly = false) {
  let query = supabaseAdmin.from('news_sources').select('id,name,url,kind,state,category,active,paused_until,pause_reason,consecutive_pauses,needs_review,last_saved_at,last_note').order('created_at').order('id').limit(200);
  if (activeOnly) query = query.eq('active', true);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}
