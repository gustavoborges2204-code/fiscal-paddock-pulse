import { queryOptions } from "@tanstack/react-query";
import { getDigestAlert, getNewsSources, getNews, getOwnerPrefs, getPrefs, getRaces, getSends, getSources, getSystemHealth } from "./radar.functions";

export const newsQuery = queryOptions({ queryKey: ["news"], queryFn: () => getNews(), staleTime: 60_000 });
export const racesQuery = queryOptions({ queryKey: ["races"], queryFn: () => getRaces(), staleTime: 60_000 });
export const prefsQuery = queryOptions({ queryKey: ["prefs"], queryFn: () => getPrefs() });
export const ownerPrefsQuery = queryOptions({ queryKey: ["prefs", "owner"], queryFn: () => getOwnerPrefs() });
export const sendsQuery = queryOptions({ queryKey: ["sends"], queryFn: () => getSends() });
export const alertQuery = queryOptions({ queryKey: ["digest-alert"], queryFn: () => getDigestAlert(), refetchInterval: 60_000 });
export const sourcesQuery = queryOptions({ queryKey: ["sources"], queryFn: () => getSources() });
export const healthQuery = queryOptions({ queryKey: ["health"], queryFn: () => getSystemHealth(), staleTime: 30_000, refetchInterval: 60_000 });

export const newsSourcesQuery = queryOptions({ queryKey: ["news-sources"], queryFn: () => getNewsSources() });
