import { useEffect } from 'react';

/** Sets the page title, meta description and Open Graph tags for the current route. */
export function useDocumentMeta({ title, description, image } = {}) {
  useEffect(() => {
    const prev = document.title;
    if (title) document.title = title.includes('NEW LIFE COLLEGE') ? title : `${title} | NEW LIFE COLLEGE`;
    const set = (attr, key, content) => {
      if (!content) return;
      let el = document.head.querySelector(`meta[${attr}="${key}"]`);
      if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
      el.setAttribute('content', content);
    };
    set('name', 'description', description);
    set('property', 'og:title', document.title);
    set('property', 'og:description', description);
    set('property', 'og:type', 'website');
    set('property', 'og:image', image);
    return () => { document.title = prev; };
  }, [title, description, image]);
}
