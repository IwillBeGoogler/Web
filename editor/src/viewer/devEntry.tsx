/** Dev harness: `?slug=<slug>` loads a published diagram; `?mock=1` serves a built-in sample (no backend). Optional `&theme=dark|light`, `&height=360`, `&api=/api/diagrams`. */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Viewer } from './Viewer';
import { SAMPLE_DOC } from './sample';

const q = new URLSearchParams(window.location.search);
const mock = q.get('mock') === '1';
if (mock) {
  const real = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (/\/public\//.test(url)) {
      await new Promise((r) => setTimeout(r, 600));
      if (q.get('fail') === '1') return new Response('', { status: 500 });
      return new Response(JSON.stringify({ data: SAMPLE_DOC }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return real(input, init);
  };
}
const theme = (['light', 'dark', 'system'] as const).find((t) => t === q.get('theme')) ?? 'system';
const h = q.get('height');
const filler = (n: number) => Array.from({ length: n }, (_, i) => <p key={i}>Lorem ipsum dolor sit amet, consectetur adipiscing elit. Scroll over the diagram: the page must keep scrolling.</p>);

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <main style={{ maxWidth: 760, margin: '0 auto', padding: 16, fontFamily: 'system-ui, sans-serif', lineHeight: 1.6 }}>
      <h1>Viewer dev harness</h1>
      {filler(12)}
      <Viewer deepLink slug={q.get('slug') ?? 'sample'} theme={theme} apiBase={q.get('api') ?? '/api/diagrams'} caption="Figure 1. Sample request path" {...(h ? { height: /^\d+$/.test(h) ? Number(h) : h } : {})} />
      {filler(8)}
      <Viewer slug={q.get('slug') ?? 'sample'} theme={theme} apiBase={q.get('api') ?? '/api/diagrams'} caption="Figure 2. A second viewer (only one is active at a time)" height={300} />
      {filler(30)}
    </main>
  </StrictMode>,
);
