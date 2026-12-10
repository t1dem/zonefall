import { useEffect, useState } from 'react';

// State that can be linked lives in the hash: #/<view>/<name>?<params>.
// The hash is typed by whoever sends the link, so decoding never throws.

export type View = 'home' | 'check' | 'what-if' | 'findings';

function parse(hash: string) {
  const raw = hash.replace(/^#\/?/, '');
  const q = raw.indexOf('?');
  const [view, ...rest] = (q < 0 ? raw : raw.slice(0, q)).split('/');
  let arg = '';
  try {
    arg = decodeURIComponent(rest.join('/'));
  } catch {
    // a malformed escape: treat as no name
  }
  return {
    view: (view === '' || view === 'what-if' || view === 'findings' ? view || 'home' : 'check') as View,
    arg: arg.slice(0, 300),
    params: new URLSearchParams(q < 0 ? '' : raw.slice(q + 1)),
  };
}

export function useRoute() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => setHash(location.hash);
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  return parse(hash);
}

export function href(view: View, arg = '', params: Record<string, string | null | undefined> = {}) {
  const query = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1]))).toString();
  return `#/${view}${arg ? `/${encodeURIComponent(arg)}` : ''}${query ? `?${query}` : ''}`;
}
