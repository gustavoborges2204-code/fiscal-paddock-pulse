CREATE TABLE public.job_leases (job text PRIMARY KEY, token uuid, expires_at timestamptz, paused_until timestamptz, pause_reason text);
GRANT ALL ON public.job_leases TO service_role;
ALTER TABLE public.job_leases ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.acquire_job_lease(p_job text, p_token uuid) RETURNS boolean LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 INSERT INTO public.job_leases(job, token, expires_at) VALUES(p_job, p_token, now() + interval '20 minutes') ON CONFLICT (job) DO UPDATE SET token = excluded.token, expires_at = excluded.expires_at WHERE job_leases.expires_at IS NULL OR job_leases.expires_at < now();
 RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.acquire_job_lease(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acquire_job_lease(text, uuid) TO service_role;