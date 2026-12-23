export const VERSIONS = ["sticker", "travel"] as const;
export type Version = (typeof VERSIONS)[number];

export function readVersion(search: string): Version {
  const asked = new URLSearchParams(search).get("v");
  return VERSIONS.find((version) => version === asked) ?? VERSIONS[0];
}

export function withVersion(href: string, version: Version): string {
  const url = new URL(href);
  url.searchParams.set("v", version);
  return url.pathname + url.search + url.hash;
}
