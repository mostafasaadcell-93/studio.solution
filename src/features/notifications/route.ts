import type { Href } from 'expo-router';

/** Where tapping a notification (in-app list or push) goes. */
export function routeFor(n: { type?: string | null; data?: { route?: string } | null }): Href | null {
  const r = n.data?.route;
  if (!r) return null;
  const m = /^\/requests\/(.+)$/.exec(r);
  if (m) return `/quote/send/${m[1]}` as Href;
  // New review → the creative's own profile, opened on the Reviews tab (to reply).
  if (n.type === 'new_review') return `${r}?tab=reviews` as Href;
  return r as Href;
}
