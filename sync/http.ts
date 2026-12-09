const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class HttpError extends Error {
  constructor(
    public status: number,
    url: string,
  ) {
    super(`HTTP ${status} for ${url}`);
  }
}

/** GET with retries (network errors and 5xx). 403/429 stop immediately: we don't insist. */
export async function getText(url: string, opts: { accept?: string; retries?: number } = {}): Promise<string> {
  const retries = opts.retries ?? 3;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": UA,
          Accept: opts.accept ?? "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-GB,en;q=0.9",
        },
        signal: AbortSignal.timeout(45_000),
      });
      if (res.status === 403 || res.status === 429) throw new HttpError(res.status, url);
      if (!res.ok) throw new HttpError(res.status, url);
      return await res.text();
    } catch (e) {
      lastErr = e;
      if (e instanceof HttpError && e.status < 500) throw e;
      if (attempt < retries) await sleep(2000 * (attempt + 1) + Math.random() * 1000);
    }
  }
  throw lastErr;
}

export async function getJson<T>(url: string): Promise<T> {
  return JSON.parse(await getText(url, { accept: "application/json" })) as T;
}
