import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { isOwnerEmail } from "@/lib/owner";

/** True only in the browser when the owner's session is present (header/footer visibility). */
export function useIsOwner() {
  const [owner, setOwner] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setOwner(isOwnerEmail(data.session?.user.email)));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setOwner(isOwnerEmail(s?.user.email)));
    return () => data.subscription.unsubscribe();
  }, []);
  return owner;
}
