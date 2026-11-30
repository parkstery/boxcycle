type CompanionDistances = Readonly<{ aheadM: number | null; behindM: number | null }>;

let displayed: CompanionDistances | null = null;
const listeners = new Set<() => void>();

export function subscribeCompanionDistances(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getCompanionDistances(): CompanionDistances | null {
  return displayed;
}

export function publishCompanionDistances(distances: CompanionDistances | null): void {
  const aheadM = distances?.aheadM == null ? null : Math.max(1, Math.round(distances.aheadM));
  const behindM = distances?.behindM == null ? null : Math.max(1, Math.round(distances.behindM));
  if (aheadM === (displayed?.aheadM ?? null) && behindM === (displayed?.behindM ?? null)) return;
  displayed = aheadM == null && behindM == null ? null : { aheadM, behindM };
  listeners.forEach((listener) => listener());
}
