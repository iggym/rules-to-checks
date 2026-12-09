/**
 * Drop paired markdown emphasis so `**NO**` matches as NO.
 * Underscores inside identifiers such as `node_modules` stay put.
 */
export function plainText(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1$2")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/(^|[^_])_([^_\n]+)_(?!_)/g, "$1$2");
}
