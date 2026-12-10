// Turns what people type or paste into a DNS name, or says plainly what is wrong with it.
// Labels are letters, digits and hyphens; underscores are allowed too, because SPF records
// live on names like _spf.google.com.

const LABEL = /^[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?$/;

export function parseDomain(input: string): { name: string } | { error: string } {
  const shown = input.trim().slice(0, 60);
  let name = input
    .trim()
    .toLowerCase()
    .replace(/^mailto:/, '')
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/^[^/?#]*@/, '')
    .split(/[/?#]/)[0]!
    .replace(/:\d*$/, '')
    .replace(/\.$/, '')
    .replace(/^www\./, '');

  if (!name) return { error: 'Type a domain name, like example.com.' };
  if (/\s/.test(name)) return { error: `“${shown}” has a space in it. A domain name has none.` };
  // Internationalized names go to their ASCII (punycode) form, the one DNS stores.
  if (/[^\x00-\x7f]/.test(name)) {
    try {
      name = new URL(`http://${name}`).hostname;
    } catch {
      return { error: `“${shown}” is not a valid internationalized domain name.` };
    }
  }
  if (name.length > 253) return { error: 'That name is longer than the 253 characters DNS allows.' };
  const labels = name.split('.');
  if (labels.length < 2) return { error: `“${shown}” has no top-level part. Try ${name}.com or the full name.` };
  if (/^\d+$/.test(labels.at(-1)!)) return { error: 'That is an IP address. SPF records are published on domain names.' };
  for (const label of labels) {
    if (!label) return { error: `“${shown}” has two dots in a row.` };
    if (label.length > 63) return { error: `“${label.slice(0, 20)}…” is longer than the 63 characters a DNS label allows.` };
    if (!LABEL.test(label)) return { error: `“${label}” is not a valid part of a domain name: use letters, digits and hyphens, with no hyphen at either end.` };
  }
  return { name };
}
