export function normalizeAppOrigin(url: string | undefined | null): string | null {
  if (!url) return null;
  const trimmed = url.trim().replace(/\/+$/, "");
  return trimmed || null;
}

export function getPublicAppOrigin(runtimeOrigin?: string): string {
  const configured = normalizeAppOrigin(process.env.NEXT_PUBLIC_APP_URL);
  if (configured) return configured;

  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }

  if (runtimeOrigin) {
    return runtimeOrigin.replace(/\/+$/, "");
  }

  return "https://comandax-marksai.vercel.app";
}
