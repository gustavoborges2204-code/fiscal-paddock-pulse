export const OWNER_EMAIL = "gustavoborges2204@gmail.com";
export const isOwnerEmail = (email: string | null | undefined) => (email ?? "").trim().toLowerCase() === OWNER_EMAIL;
