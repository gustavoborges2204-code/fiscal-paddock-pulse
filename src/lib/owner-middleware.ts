import { createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isOwnerEmail } from "./owner";

// Admin server functions: only the owner's verified account may call them.
export const requireOwner = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ context, next }) => {
    const email = (context.claims as { email?: unknown }).email;
    if (!isOwnerEmail(typeof email === "string" ? email : null)) throw new Error("Forbidden: acesso restrito");
    return next();
  });
