const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
export async function readGoogleFeed(url: string, signal: AbortSignal): Promise<{ status: number; xml: string }> {
  const r = await fetch(url, { headers: { "User-Agent": UA }, signal });
  const xml = await r.text();
  return { status: r.status, xml: r.ok && xml.includes("<rss") ? xml : "" };
}
/** Original address behind a Google News article link; null when Google does not reveal it. */
export async function resolveGoogleNewsUrl(link: string, signal: AbortSignal): Promise<string | null> {
  try {
    const id = new URL(link).pathname.split("/").pop() ?? "";
    if (!id) return null;
    const page = await fetch(`https://news.google.com/rss/articles/${id}`, { headers: { "User-Agent": UA }, signal });
    const html = await page.text();
    const signature = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
    const stamp = html.match(/data-n-a-ts="(\d+)"/)?.[1];
    if (!signature || !stamp) return null;
    const inner = JSON.stringify(["garturlreq", [["X", "X", ["X", "X"], null, null, 1, 1, "US:en", null, 1, null, null, null, null, null, 0, 1], "X", "X", 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], id, Number(stamp), signature]);
    const r = await fetch("https://news.google.com/_/DotsSplashUi/data/batchexecute", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", "User-Agent": UA },
      body: `f.req=${encodeURIComponent(JSON.stringify([[["Fbv4je", inner]]]))}`, signal,
    });
    const text = await r.text();
    const found = text.match(/\[\\"garturlres\\",\\"(.*?)\\"/)?.[1];
    if (!r.ok || !found) return null;
    const url = found.replace(/\\\\u003d/g, "=").replace(/\\\\u0026/g, "&").replace(/\\\\/g, "");
    return /^https?:\/\//.test(url) ? url : null;
  } catch { return null; }
}
