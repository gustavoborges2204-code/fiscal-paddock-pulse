import { queryOptions } from "@tanstack/react-query";
import { getNews, getPrefs, getRaces, getSends } from "./radar.functions";

export const newsQuery = queryOptions({ queryKey: ["news"], queryFn: () => getNews(), staleTime: 60_000 });
export const racesQuery = queryOptions({ queryKey: ["races"], queryFn: () => getRaces(), staleTime: 60_000 });
export const prefsQuery = queryOptions({ queryKey: ["prefs"], queryFn: () => getPrefs() });
export const sendsQuery = queryOptions({ queryKey: ["sends"], queryFn: () => getSends() });
