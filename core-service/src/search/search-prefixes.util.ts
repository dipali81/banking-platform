export function searchPrefixes(value: string, maxLength = 16): string[] {
  const text = value.toLowerCase().trim();
  const result = new Set<string>();
  if (!text) return [];
  for (let i = 1; i <= Math.min(text.length, maxLength); i++) result.add(text.slice(0, i));
  for (const word of text.split(/\s+/).filter(Boolean)) {
    for (let i = 1; i <= Math.min(word.length, maxLength); i++) result.add(word.slice(0, i));
  }
  return [...result];
}
