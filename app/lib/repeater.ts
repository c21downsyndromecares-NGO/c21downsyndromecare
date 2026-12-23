// Immutable list helpers behind the admin repeater editors. Editors never see JSON; these keep the stored payload identical.
export function moveItem<T>(list: readonly T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return [...list];
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
export const removeItem = <T,>(list: readonly T[], index: number): T[] => list.filter((_, i) => i !== index);
export const updateItem = <T,>(list: readonly T[], index: number, patch: Partial<T>): T[] => list.map((item, i) => (i === index ? { ...item, ...patch } : item));
export const addItem = <T,>(list: readonly T[], item: T, max: number): T[] => (list.length >= max ? [...list] : [...list, item]);
