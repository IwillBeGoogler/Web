/**
 * Light read-only diagram viewer: `<Viewer slug="…" />`. Fetches `GET <apiBase>/public/:slug` and draws it with React Flow.
 * Deliberately independent of the editor: no stores, sync, sockets or MQTT. Only `lib/theme` (pure) is shared.
 *
 * Zoom/pan never hijack page scroll: the wheel zooms with Ctrl/Cmd (or pinch), or after the person clicks the diagram to activate it;
 * on touch one finger scrolls the page until activated (or fullscreen).
 */
import { Background, BaseEdge, EdgeLabelRenderer, getStraightPath, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, useInternalNode, useNodesInitialized, useReactFlow } from '@xyflow/react';
import type { Edge, EdgeProps, Node, NodeProps } from '@xyflow/react';
import { createContext, forwardRef, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import '@xyflow/react/dist/style.css';
import './viewer.css';
import { resolveTheme } from '../lib/theme';

export interface ViewerProps {
  slug: string;
  theme?: 'light' | 'dark' | 'system';
  /** px number or any CSS length; default: a fixed 16:10 aspect box (no layout shift) */
  height?: number | string;
  /** the diagram API; default `/api/diagrams` */
  apiBase?: string;
  caption?: string;
  /** read `?step=N` and `#node=<id>` from the page URL (use on a page with a single viewer) */
  deepLink?: boolean;
}

const DEFAULT_API_BASE = '/api/diagrams';

/* ---------- data ---------- */
type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** one step of a request-flow walkthrough: which nodes/edges light up and what to say about it */
export interface ViewerStep { title?: string; text?: string; nodes: string[]; edges: string[] }
interface Loaded { title: string; nodes: Node[]; edges: Edge[]; steps: ViewerStep[] }

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : d);

export function toFlow(doc: Raw): Loaded {
  const project = doc.data ?? doc;
  const pages: Raw[] = project.pages ?? [];
  const page = pages.find((p) => p.id === project.activePageId) ?? pages[0] ?? { nodes: [], edges: [] };
  const raw: Raw[] = (page.nodes ?? []).filter((n: Raw) => !n.data?.hidden);
  const nodes: Node[] = raw.map((n) => {
    const w = num(n.width ?? n.style?.width ?? n.measured?.width, n.type === 'group' ? 320 : 150);
    const h = num(n.height ?? n.style?.height ?? n.measured?.height, n.type === 'group' ? 200 : 64);
    const out: Node = {
      id: String(n.id),
      type: 'vw',
      position: n.position ?? { x: 0, y: 0 },
      data: { ...(n.data ?? {}), kind: n.type },
      style: { width: w, height: h },
      width: w,
      height: h,
      draggable: false,
      selectable: false,
      connectable: false,
      focusable: false,
      zIndex: n.type === 'group' ? 0 : 1,
    };
    if (n.parentId) out.parentId = String(n.parentId);
    return out;
  });
  // a parent must precede its children
  const depth = (n: Node, seen = 0): number => (n.parentId && seen < 20 ? 1 + depth(nodes.find((p) => p.id === n.parentId) ?? ({} as Node), seen + 1) : 0);
  nodes.sort((a, b) => depth(a) - depth(b));
  const ids = new Set(nodes.map((n) => n.id));
  const edges: Edge[] = ((page.edges ?? []) as Raw[])
    .filter((e) => ids.has(String(e.source)) && ids.has(String(e.target)))
    .map((e) => {
      const arrows = e.data?.arrows ?? 'end';
      return {
        id: String(e.id),
        source: String(e.source),
        target: String(e.target),
        type: 'vw',
        label: typeof e.label === 'string' ? e.label : undefined,
        data: { color: e.data?.color, dashed: e.data?.dashed || e.data?.strokeStyle === 'dashed' },
        markerEnd: arrows === 'end' || arrows === 'both' ? { type: MarkerType.ArrowClosed, width: 18, height: 18 } : undefined,
        markerStart: arrows === 'start' || arrows === 'both' ? { type: MarkerType.ArrowClosed, width: 18, height: 18 } : undefined,
        focusable: false,
        selectable: false,
      };
    });
  const nodeIds = new Set(nodes.map((n) => n.id));
  const edgeIds = new Set(edges.map((e) => e.id));
  const rawSteps: unknown = project.steps ?? page.steps ?? doc.steps;
  const pick = (v: unknown, ok: Set<string>): string[] => (Array.isArray(v) ? v.map(String).filter((x) => ok.has(x)) : []);
  const steps: ViewerStep[] = (Array.isArray(rawSteps) ? (rawSteps as Raw[]) : [])
    .filter((st) => st && typeof st === 'object')
    .map((st) => {
      const eIds = pick(st.edges, edgeIds);
      // edges imply their end nodes
      const nIds = new Set(pick(st.nodes, nodeIds));
      for (const e of edges) if (eIds.includes(e.id)) (nIds.add(e.source), nIds.add(e.target));
      return { title: typeof st.title === 'string' ? st.title : undefined, text: typeof st.text === 'string' ? st.text : undefined, nodes: [...nIds], edges: eIds };
    })
    .filter((st) => st.nodes.length || st.edges.length);
  return { title: String(doc.title ?? project.name ?? ''), nodes, edges, steps };
}

type State = { kind: 'idle' } | { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; doc: Loaded };

function useDiagram(slug: string, apiBase: string, enabled: boolean, attempt: number): State {
  const [state, setState] = useState<State>({ kind: 'idle' });
  useEffect(() => {
    if (!enabled) return;
    const ac = new AbortController();
    setState({ kind: 'loading' });
    fetch(`${apiBase.replace(/\/+$/, '')}/public/${encodeURIComponent(slug)}`, { signal: ac.signal, credentials: 'include', headers: { Accept: 'application/json' } })
      .then(async (res) => {
        if (res.status === 404) throw new Error('This diagram is not published, or was taken down.');
        if (!res.ok) throw new Error('Could not open this diagram.');
        const body = (await res.json()) as Raw;
        setState({ kind: 'ready', doc: toFlow(body.data ?? body) });
      })
      .catch((e: unknown) => {
        if (ac.signal.aborted) return;
        const msg = e instanceof TypeError ? 'Cannot reach the server.' : e instanceof Error ? e.message : 'Could not open this diagram.';
        setState({ kind: 'error', message: msg });
      });
    return () => ac.abort();
  }, [slug, apiBase, enabled, attempt]);
  return state;
}

/** true once the box is within ~300px of the viewport (or at once where IntersectionObserver is missing) */
function useNearViewport(ref: React.RefObject<HTMLElement | null>): boolean {
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const el = ref.current;
    if (near || !el) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && (setNear(true), io.disconnect()), { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near, ref]);
  return near;
}

const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ---------- nodes and edges ---------- */
/* ---------- interaction context (hover/focus highlight, click-to-open) ---------- */
interface Hl { id: string; src: 'hover' | 'focus' }
interface StepView { nodes: Set<string>; edges: Set<string>; num: Map<string, number>; cur: number; motion: boolean }
interface Ix { step: StepView | null; hl: Hl | null; near: Set<string>; sel: string | null; setHl: (h: Hl | null) => void; open: (id: string, el: HTMLElement) => void }
const IxCtx = createContext<Ix | null>(null);

const KIND_LABEL: Record<string, string> = { icon: 'Component', group: 'Group', text: 'Text', shape: 'Shape', sticky: 'Note', cluster: 'Cluster', card: 'Card', table: 'Table', class: 'Class', component: 'Component', deployment: 'Deployment node', object: 'Object', state: 'State', usecase: 'Use case', activity: 'Activity', mindmap: 'Mind map topic', frame: 'Frame', stamp: 'Stamp', junction: 'Junction' };
const SHAPE_LABEL: Record<string, string> = { rect: 'Box', rounded: 'Service', ellipse: 'Ellipse', diamond: 'Decision', cylinder: 'Data store', ellipsis: 'Ellipse' };
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : '');

/** the kind shown to people: the shape name for plain icon/shape nodes, else the node kind */
export function kindLabel(d: Raw): string {
  const kind = String(d.kind ?? 'icon');
  const shape = str(d.shape);
  if ((kind === 'icon' || kind === 'shape') && shape && SHAPE_LABEL[shape]) return SHAPE_LABEL[shape]!;
  return KIND_LABEL[kind] ?? kind;
}
const interactive = (kind: string) => kind !== 'group' && kind !== 'text' && kind !== 'junction' && kind !== 'frame';

/** dark or light text for a hex fill, so a pale fill stays readable on the dark theme (and the reverse); undefined for non-hex colours */
function readableOn(fill: string): string | undefined {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(fill.trim());
  if (!m?.[1]) return undefined;
  const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
  return lum > 0.4 ? "#14161f" : "#ffffff";
}

function VwNode({ id, data }: NodeProps) {
  const d = data as Raw;
  const ix = useContext(IxCtx);
  const kind = String(d.kind ?? 'icon');
  const shape = typeof d.shape === 'string' ? d.shape : kind;
  const style: React.CSSProperties = {};
  if (typeof d.fill === 'string' && d.fill) style.background = d.fill;
  if (style.background) style.color = readableOn(String(d.fill));
  if (typeof d.stroke === 'string' && d.stroke) style.borderColor = d.stroke;
  if (typeof d.textColor === 'string' && d.textColor) style.color = d.textColor;
  if (d.strokeStyle === 'dashed' || d.strokeStyle === 'dotted') style.borderStyle = d.strokeStyle;
  const can = !!ix && interactive(kind);
  const stepV = ix?.step ?? null;
  const hl = stepV ? null : ix?.hl;
  const on = stepV ? stepV.nodes.has(id) : !!hl && (hl.id === id || ix!.near.has(id));
  const dim = (!!hl || !!stepV) && can && !on;
  const badge = stepV && can ? stepV.num.get(id) : undefined;
  const name = str(d.label) || kindLabel(d);
  const props: React.HTMLAttributes<HTMLDivElement> = can
    ? {
        role: 'button',
        tabIndex: 0,
        'aria-label': name,
        'aria-haspopup': 'dialog',
        onPointerEnter: (e) => e.pointerType !== 'touch' && ix!.setHl({ id, src: 'hover' }),
        onPointerLeave: (e) => e.pointerType !== 'touch' && ix!.setHl(null),
        onFocus: (e) => e.currentTarget.matches(':focus-visible') && ix!.setHl({ id, src: 'focus' }),
        onBlur: () => ix!.setHl(null),
        onClick: (e) => ix!.open(id, e.currentTarget),
        onKeyDown: (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            ix!.open(id, e.currentTarget);
          }
        },
      }
    : {};
  return (
    <div
      className={`vw-node vw-node--${shape} vw-node--${kind}${can ? ' vw-node--ix' : ''}${on ? ' vw-hl' : ''}${dim ? ' vw-dim' : ''}${ix?.sel === id ? ' vw-sel' : ''}`}
      data-src={stepV ? 'focus' : hl?.src}
      style={style}
      {...props}
    >
      <Handle type="target" position={Position.Left} isConnectable={false} style={{ visibility: 'hidden' }} />
      <Handle type="source" position={Position.Right} isConnectable={false} style={{ visibility: 'hidden' }} />
      {d.label ? <b>{String(d.label)}</b> : null}
      {d.subtitle ? <small>{String(d.subtitle)}</small> : null}
      {badge ? <span className={`vw-badge${on ? ' vw-badge--on' : ''}`} aria-hidden="true">{badge}</span> : null}
    </div>
  );
}

/** the point where the line from `from` (a rect centre) towards `to` leaves the rect */
function edgePoint(c: { x: number; y: number }, hw: number, hh: number, to: { x: number; y: number }) {
  const dx = to.x - c.x;
  const dy = to.y - c.y;
  if (!dx && !dy) return c;
  const k = 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
  return { x: c.x + dx * k, y: c.y + dy * k };
}

function VwEdge({ id, source, target, markerEnd, markerStart, label, data }: EdgeProps) {
  const ix = useContext(IxCtx);
  const s = useInternalNode(source);
  const t = useInternalNode(target);
  if (!s || !t) return null;
  const box = (n: typeof s) => {
    const w = n.measured?.width ?? n.width ?? 150;
    const h = n.measured?.height ?? n.height ?? 64;
    return { c: { x: n.internals.positionAbsolute.x + w / 2, y: n.internals.positionAbsolute.y + h / 2 }, hw: w / 2, hh: h / 2 };
  };
  const a = box(s);
  const b = box(t);
  const p1 = edgePoint(a.c, a.hw, a.hh, b.c);
  const p2 = edgePoint(b.c, b.hw, b.hh, a.c);
  const [path, lx, ly] = getStraightPath({ sourceX: p1.x, sourceY: p1.y, targetX: p2.x, targetY: p2.y });
  const d = (data ?? {}) as Raw;
  const stepV = ix?.step ?? null;
  const hl = stepV ? null : ix?.hl;
  const on = stepV ? stepV.edges.has(id) : !!hl && (hl.id === source || hl.id === target);
  const dimmed = (!!hl || !!stepV) && !on;
  const cls = `vw-edge${on ? ' vw-hl' : ''}${dimmed ? ' vw-dim' : ''}`;
  return (
    <g className={cls} data-src={stepV ? 'focus' : hl?.src}>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} markerStart={markerStart} style={{ stroke: d.color || 'var(--vw-muted)', strokeWidth: 1.75, strokeDasharray: d.dashed ? '6 4' : undefined }} />
      {stepV && on && stepV.motion ? (
        <circle r="5" className="vw-dot">
          <animateMotion dur="1.4s" repeatCount="indefinite" path={path} />
        </circle>
      ) : null}
      {label ? (
        <EdgeLabelRenderer>
          <div className={`vw-edge-pill${dimmed ? ' vw-dim' : ''}`} data-src={stepV ? 'focus' : hl?.src} style={{ position: 'absolute', transform: `translate(-50%,-50%) translate(${lx}px,${ly}px)`, fontSize: 11, padding: '1px 6px', borderRadius: 6, background: 'var(--vw-bg)', color: 'var(--vw-fg)', pointerEvents: 'none' }}>
            {String(label)}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </g>
  );
}

const nodeTypes = { vw: VwNode };
const edgeTypes = { vw: VwEdge };

/* ---------- one-active-at-a-time ---------- */
const ACTIVATE = 'vw:activate';

/* ---------- canvas ---------- */
interface CanvasProps { doc: Loaded; full: boolean; onFull: (v: boolean) => void; label: string; deepLink?: boolean }

function Canvas({ doc, full, onFull, label, deepLink }: CanvasProps) {
  const rf = useReactFlow();
  const wrap = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [active, setActive] = useState(false);
  const [hint, setHint] = useState(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [hl, setHl] = useState<Hl | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [live, setLive] = useState('');
  const triggerEl = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const selRef = useRef<string | null>(null);
  selRef.current = sel;
  const [legendOpen, setLegendOpen] = useState(false);
  // tapping anywhere outside the legend folds it again, so it never keeps covering the diagram
  useEffect(() => {
    if (!legendOpen) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.(".vw-legend")) setLegendOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [legendOpen]);
  const near = useMemo(() => {
    const out = new Set<string>();
    if (hl) for (const e of doc.edges) { if (e.source === hl.id) out.add(e.target); else if (e.target === hl.id) out.add(e.source); }
    return out;
  }, [hl, doc.edges]);
  const byId = useMemo(() => new Map(doc.nodes.map((n) => [n.id, n])), [doc.nodes]);
  const selNode = sel ? byId.get(sel) : undefined;
  const open = useCallback((nid: string, el: HTMLElement) => {
    triggerEl.current = el;
    setSel(nid);
    const n = byId.get(nid);
    setLive(`${str((n?.data as Raw | undefined)?.label) || 'Node'} details opened`);
  }, [byId]);
  const closePanel = useCallback((refocus: boolean) => {
    setSel(null);
    setLive('');
    if (refocus) triggerEl.current?.focus();
  }, []);
  // step-through
  const steps = doc.steps;
  const [stepIdx, setStepIdx] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const still = reduced();
  const stepView = useMemo<StepView | null>(() => {
    if (stepIdx === null || !steps[stepIdx]) return null;
    const num = new Map<string, number>();
    steps.forEach((st, i) => st.nodes.forEach((nid) => num.has(nid) || num.set(nid, i + 1)));
    const cur = steps[stepIdx]!;
    return { nodes: new Set(cur.nodes), edges: new Set(cur.edges), num, cur: stepIdx, motion: !still };
  }, [stepIdx, steps, still]);
  const goStep = useCallback((i: number | null) => {
    setStepIdx(i === null ? null : Math.max(0, Math.min(steps.length - 1, i)));
    if (i === null) setPlaying(false);
    setSel(null);
    setHl(null);
  }, [steps.length]);
  useEffect(() => {
    if (!playing || stepIdx === null) return;
    if (stepIdx >= steps.length - 1) { setPlaying(false); return; }
    const t = setTimeout(() => setStepIdx(stepIdx + 1), 2600);
    return () => clearTimeout(t);
  }, [playing, stepIdx, steps.length]);
  // deep links: ?step=N (1-based) and #node=<id>, only when the host asks for them
  const deepDone = useRef(false);
  useEffect(() => {
    if (!deepLink || deepDone.current) return;
    deepDone.current = true;
    const q = Number(new URLSearchParams(window.location.search).get('step'));
    if (steps.length && Number.isInteger(q) && q >= 1 && q <= steps.length) setStepIdx(q - 1);
    const hid = /(?:^#|&)node=([^&]+)/.exec(window.location.hash)?.[1];
    const nid = hid ? decodeURIComponent(hid) : '';
    if (nid && byId.has(nid)) { setSel(nid); setLive(`${str((byId.get(nid)?.data as Raw | undefined)?.label) || 'Node'} details opened`); }
  }, [deepLink, steps.length, byId]);
  const ix = useMemo<Ix>(() => ({ step: stepView, hl, near, sel, setHl, open }), [stepView, hl, near, sel, open]);
  const legend = useMemo(() => {
    const m = new Map<string, { label: string; fill: string; stroke: string; shape: string }>();
    for (const n of doc.nodes) {
      const d = n.data as Raw;
      const k = String(d.kind ?? 'icon');
      if (!interactive(k) && k !== 'group') continue;
      if (k === 'group') continue;
      const label = kindLabel(d);
      const fill = str(d.fill);
      const key = `${label}|${fill}`;
      if (!m.has(key)) m.set(key, { label, fill, stroke: str(d.stroke), shape: str(d.shape) || k });
    }
    const all = [...m.values()];
    const dup = (l: string) => all.filter((x) => x.label === l).length > 1;
    return all.map((l) => (dup(l.label) && l.fill ? { ...l, label: `${l.label} (${l.fill})` } : l));
  }, [doc.nodes]);
  const free = active || full;
  const freeRef = useRef(free);
  freeRef.current = free;

  const fit = useCallback(() => {
    void rf.fitView({ padding: '5%', duration: reduced() ? 0 : 200, maxZoom: 1.25 });
  }, [rf]);

  // once node sizes are measured, fit again (the first fit ran on declared sizes)
  const measured = useNodesInitialized();
  useEffect(() => {
    if (!measured) return;
    const raf = requestAnimationFrame(() => void rf.fitView({ padding: '5%', duration: 0, maxZoom: 1.25 }));
    return () => cancelAnimationFrame(raf);
  }, [measured, rf]);

  // fit on load and whenever the box changes size (responsive column, rotate, fullscreen)
  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => void rf.fitView({ padding: '5%', duration: 0, maxZoom: 1.25 }));
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [rf]);

  const zoomBy = useCallback(
    (factor: number, at?: { x: number; y: number }) => {
      const v = rf.getViewport();
      const k = Math.min(4, Math.max(0.1, v.zoom * factor));
      const box = wrap.current?.getBoundingClientRect();
      const px = at ? at.x : (box?.width ?? 0) / 2;
      const py = at ? at.y : (box?.height ?? 0) / 2;
      void rf.setViewport({ zoom: k, x: px - ((px - v.x) * k) / v.zoom, y: py - ((py - v.y) * k) / v.zoom }, { duration: 0 });
    },
    [rf],
  );

  // wheel: zoom only with Ctrl/Cmd (also a trackpad pinch) or once activated; otherwise the page scrolls and a hint shows
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.stopPropagation(); // React Flow's own (hijacking) wheel handling never sees it
      if (e.ctrlKey || e.metaKey || freeRef.current) {
        e.preventDefault();
        const r = el.getBoundingClientRect();
        zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), { x: e.clientX - r.left, y: e.clientY - r.top });
      } else {
        setHint(true);
        clearTimeout(hintTimer.current);
        hintTimer.current = setTimeout(() => setHint(false), 1400);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false, capture: true });
    return () => {
      el.removeEventListener('wheel', onWheel, { capture: true });
      clearTimeout(hintTimer.current);
    };
  }, [zoomBy]);

  // only one viewer is active at a time; a click outside (or Esc) deactivates
  useEffect(() => {
    const onOther = (e: Event) => (e as CustomEvent<string>).detail !== id && setActive(false);
    const onDown = (e: PointerEvent) => !wrap.current?.contains(e.target as globalThis.Node) && setActive(false);
    window.addEventListener(ACTIVATE, onOther);
    document.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener(ACTIVATE, onOther);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [id]);
  const activate = () => {
    setActive(true);
    window.dispatchEvent(new CustomEvent(ACTIVATE, { detail: id }));
  };

  // fullscreen: Esc closes, page scroll locked, focus moves in and returns
  useEffect(() => {
    if (!full) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const trigger = openRef.current;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !selRef.current && onFull(false);
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
      trigger?.focus();
    };
  }, [full, onFull]);

  useEffect(() => {
    if (!sel) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closePanel(true);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sel, closePanel]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === '+' || e.key === '=') zoomBy(1.25);
    else if (e.key === '-') zoomBy(0.8);
    else if (e.key === '0') fit();
    else if (steps.length && stepIdx !== null && e.target === e.currentTarget && (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === ' ')) {
      e.preventDefault();
      if (e.key === ' ') setPlaying((p) => !p);
      else goStep(stepIdx + (e.key === 'ArrowRight' ? 1 : -1));
    } else if (e.key === 'Escape') selRef.current ? closePanel(true) : setActive(false);
  };

  return (
    <IxCtx.Provider value={ix}>
    <div ref={wrap} className="vw-stage" data-active={free} data-testid="vw-stage" tabIndex={0} role="group" aria-label={label} onKeyDown={onKeyDown} onPointerDown={activate}>
      <ReactFlow
        nodes={doc.nodes}
        edges={doc.edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        disableKeyboardA11y
        panOnDrag={free}
        panOnScroll={false}
        zoomOnScroll={false}
        zoomOnDoubleClick={false}
        zoomOnPinch
        preventScrolling={false}
        minZoom={0.1}
        maxZoom={4}
        fitView
        fitViewOptions={{ padding: '5%', maxZoom: 1.25 }}
        onInit={fit}
        onPaneClick={() => closePanel(false)}
        proOptions={{ hideAttribution: false }}
      >
        <Background gap={24} size={1} />
      </ReactFlow>
      <div className="vw-hint" role="status" style={{ opacity: hint ? 1 : 0 }}>{hint ? 'Ctrl+scroll to zoom (Cmd on Mac), or click the diagram' : ''}</div>
      <div className="vw-controls">
        <button type="button" className="vw-btn" aria-label="Zoom in" onClick={() => zoomBy(1.25)}>+</button>
        <button type="button" className="vw-btn" aria-label="Zoom out" onClick={() => zoomBy(0.8)}>{'−'}</button>
        <button type="button" className="vw-btn" aria-label="Fit diagram to screen" onClick={fit}>Fit</button>
        {!full && (
          <button ref={openRef} type="button" className="vw-btn" aria-label="Open fullscreen" onClick={() => onFull(true)}>{'⛶'}</button>
        )}
      </div>
      {full && (
        <button ref={closeRef} type="button" className="vw-btn vw-close vw-primary" aria-label="Close fullscreen" onClick={() => onFull(false)}>{'✕'}</button>
      )}
    </div>
    <div className="vw-sr" role="status" aria-live="polite">{live}</div>
    {steps.length > 0 && (
      <div className="vw-steps" data-on={stepIdx !== null} role="group" aria-label="Step through the request flow">
        {stepIdx === null ? (
          <button type="button" className="vw-btn vw-primary vw-steps-start" onClick={() => { goStep(0); if (!full && window.matchMedia?.('(max-width: 520px)').matches) onFull(true); }}>Step through</button>
        ) : (
          <>
            <div className="vw-steps-bar">
              <button type="button" className="vw-btn" aria-label="Previous step" disabled={stepIdx === 0} onClick={() => goStep(stepIdx - 1)}>{'‹'}</button>
              {!still && (
                <button type="button" className="vw-btn" aria-label={playing ? 'Pause' : 'Play'} onClick={() => { if (!playing && stepIdx >= steps.length - 1) setStepIdx(0); setPlaying((p) => !p); }}>{playing ? '❚❚' : '▶'}</button>
              )}
              <button type="button" className="vw-btn" aria-label="Next step" disabled={stepIdx >= steps.length - 1} onClick={() => goStep(stepIdx + 1)}>{'›'}</button>
              <span className="vw-steps-count" aria-hidden="true">{stepIdx + 1} / {steps.length}</span>
              <button type="button" className="vw-btn" aria-label="Exit step through" onClick={() => goStep(null)}>{'✕'}</button>
            </div>
            <div className="vw-steps-cap" role="status" aria-live="polite">
              <b>{`${stepIdx + 1}. ${steps[stepIdx]!.title ?? 'Step'}`}</b>
              {steps[stepIdx]!.text ? <span>{steps[stepIdx]!.text}</span> : null}
            </div>
            <div className="vw-steps-prog" role="progressbar" aria-label="Step progress" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={stepIdx + 1}>
              <i style={{ width: `${((stepIdx + 1) / steps.length) * 100}%` }} />
            </div>
          </>
        )}
      </div>
    )}
    {legend.length >= 2 && (
      <div className="vw-legend" data-open={legendOpen} data-stepping={stepIdx !== null}>
        <button type="button" className="vw-legend-chip" aria-expanded={legendOpen} onClick={() => setLegendOpen((v) => !v)}>Legend</button>
        {legendOpen && (
          <ul className="vw-legend-list" aria-label="Legend">
            {legend.map((l) => (
              <li key={`${l.label}|${l.fill}`}>
                <span className={`vw-swatch vw-swatch--${l.shape}`} style={{ background: l.fill || undefined, borderColor: l.stroke || undefined }} aria-hidden="true" />
                {l.label}
              </li>
            ))}
          </ul>
        )}
      </div>
    )}
    {selNode && (
      <NodePanel ref={panelRef} node={selNode} edges={doc.edges} byId={byId} onClose={() => closePanel(true)} />
    )}
    </IxCtx.Provider>
  );
}

const NodePanel = forwardRef<HTMLElement, { node: Node; edges: Edge[]; byId: Map<string, Node>; onClose: () => void }>(function NodePanel({ node, edges, byId, onClose }, ref) {
  const d = node.data as Raw;
  const name = str(d.label) || kindLabel(d);
  const nm = (id: string) => str((byId.get(id)?.data as Raw | undefined)?.label) || id;
  const rows: [string, string][] = [
    ['Kind', kindLabel(d)],
    ['Role', str(d.role)],
    ['Technology', str(d.technology) || str(d.tech) || str(d.stack) || str(d.subtitle)],
    ['Description', str(d.description) || str(d.notes) || str(d.note)],
  ];
  const conns = edges.filter((e) => e.source === node.id || e.target === node.id);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), [node.id]);
  return (
    <aside ref={ref} className="vw-panel" role="dialog" aria-label={`${name} details`}>
      <div className="vw-panel-head">
        <h3 className="vw-panel-title">{name}</h3>
        <button ref={closeRef} type="button" className="vw-btn vw-panel-close" aria-label="Close details" onClick={onClose}>{'✕'}</button>
      </div>
      <dl className="vw-panel-body">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {conns.length > 0 && (
        <>
          <h4 className="vw-panel-sub">Connections</h4>
          <ul className="vw-panel-conns">
            {conns.map((e) => (
              <li key={e.id}>{`${nm(e.source)} -> ${nm(e.target)}${typeof e.label === 'string' && e.label ? `: ${e.label}` : ''}`}</li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
});

/* ---------- shell ---------- */
export function Viewer({ deepLink = false, slug, theme = 'system', height, apiBase = DEFAULT_API_BASE, caption }: ViewerProps) {
  const box = useRef<HTMLDivElement>(null);
  const near = useNearViewport(box);
  const [attempt, setAttempt] = useState(0);
  const [full, setFull] = useState(false);
  const state = useDiagram(slug, apiBase, near, attempt);

  const [dark, setDark] = useState(() => !!window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    if (theme !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => setDark(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, [theme]);
  const resolved = resolveTheme(theme, dark);

  const phStyle = useMemo<React.CSSProperties>(() => (height === undefined ? { aspectRatio: '16 / 10' } : { height }), [height]);
  const label = caption || (state.kind === 'ready' && state.doc.title) || 'Diagram';

  return (
    <figure className="vw-fig sdd-root" style={{ margin: 0 }}>
      <div className="vw-box" style={phStyle} ref={box}>
        <div className={`vw${full ? ' vw-full' : ''}`} data-theme={resolved} style={{ height: '100%' }} {...(full ? { role: 'dialog', 'aria-modal': true, 'aria-label': String(label) } : {})}>
          {state.kind === 'ready' ? (
            <ReactFlowProvider>
              <Canvas doc={state.doc} full={full} onFull={setFull} label={`${label}. Diagram, read only.`} deepLink={deepLink} />
            </ReactFlowProvider>
          ) : state.kind === 'error' ? (
            <div className="vw-error" role="alert">
              <p>{state.message}</p>
              <button type="button" className="vw-btn vw-primary" onClick={() => setAttempt((n) => n + 1)}>Retry</button>
            </div>
          ) : (
            <div className="vw-skel" data-testid="vw-skeleton" aria-busy="true" aria-label="Loading diagram" role="status" />
          )}
        </div>
      </div>
      {caption ? <figcaption className="vw-caption">{caption}</figcaption> : null}
    </figure>
  );
}

export default Viewer;
