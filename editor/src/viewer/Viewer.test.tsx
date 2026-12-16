import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Viewer } from './Viewer';
import { SAMPLE_DOC } from './sample';

const ok = () => new Response(JSON.stringify({ data: SAMPLE_DOC }), { status: 200, headers: { 'content-type': 'application/json' } });
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn(async () => ok());
  vi.stubGlobal('fetch', fetchMock);
  // in view at once
  vi.stubGlobal('IntersectionObserver', class { constructor(private cb: (e: { isIntersecting: boolean }[]) => void) {} observe() { this.cb([{ isIntersecting: true }]); } unobserve() {} disconnect() {} });
});
afterEach(() => vi.unstubAllGlobals());

describe('Viewer', () => {
  it('shows a skeleton, then the diagram', async () => {
    render(<Viewer slug="s" />);
    expect(screen.getByTestId('vw-skeleton')).toBeInTheDocument();
    expect(await screen.findByText('Load balancer')).toBeInTheDocument();
    expect(screen.queryByTestId('vw-skeleton')).toBeNull();
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/diagrams/public/s');
  });

  it('is read-only: nodes are not draggable', async () => {
    render(<Viewer slug="s" />);
    const node = (await screen.findByText('API')).closest('.react-flow__node') as HTMLElement;
    expect(node.className).not.toContain('draggable');
    expect(node.className).not.toContain('selectable');
    expect(document.querySelector('.react-flow__handle.connectable')).toBeNull();
  });

  it('shows an error with Retry that refetches', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 500 }));
    render(<Viewer slug="s" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not open this diagram.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Database')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('has fit, zoom and fullscreen controls (keyboard reachable)', async () => {
    render(<Viewer slug="s" />);
    await screen.findByText('Client');
    for (const n of ['Fit diagram to screen', 'Zoom in', 'Zoom out', 'Open fullscreen']) {
      const b = screen.getByRole('button', { name: n });
      expect(b).not.toHaveAttribute('tabindex', '-1');
    }
    fireEvent.click(screen.getByRole('button', { name: 'Open fullscreen' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('wheel without ctrl does not zoom or block page scroll; ctrl+wheel does', async () => {
    render(<Viewer slug="s" />);
    await screen.findByText('Client');
    const stage = screen.getByTestId('vw-stage');
    const viewport = () => (document.querySelector('.react-flow__viewport') as HTMLElement).style.transform;
    const before = viewport();
    const plain = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true });
    act(() => {
      stage.dispatchEvent(plain);
    });
    expect(plain.defaultPrevented).toBe(false);
    expect(viewport()).toBe(before);
    expect(await screen.findByText(/Ctrl\+scroll to zoom/)).toBeInTheDocument();
    const withCtrl = new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, bubbles: true, cancelable: true });
    act(() => {
      stage.dispatchEvent(withCtrl);
    });
    expect(withCtrl.defaultPrevented).toBe(true);
  });
});

describe('Viewer phase 2', () => {
  const node = async (name: string) => (await screen.findByRole('button', { name })) as HTMLElement;

  it('hover highlights neighbours and dims the rest', async () => {
    render(<Viewer slug="s" />);
    const api = await node('API');
    fireEvent.pointerEnter(api);
    expect(api.className).toContain('vw-hl');
    expect((await node('Cache')).className).toContain('vw-hl');
    expect((await node('Client')).className).toContain('vw-dim');
    fireEvent.pointerLeave(api);
    expect((await node('Client')).className).not.toContain('vw-dim');
  });

  it('click opens the panel with name, technology and description; Esc closes', async () => {
    render(<Viewer slug="s" />);
    fireEvent.click(await node('Cache'));
    const panel = screen.getByRole('dialog', { name: 'Cache details' });
    expect(panel).toHaveTextContent('Redis');
    expect(panel).toHaveTextContent('hot reads');
    expect(panel).toHaveTextContent('API -> Cache: read');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Cache details' })).toBeNull();
  });

  it('Enter on a focused node opens the panel', async () => {
    render(<Viewer slug="s" />);
    const db = await node('Database');
    expect(db).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(db, { key: 'Enter' });
    expect(screen.getByRole('dialog', { name: 'Database details' })).toHaveTextContent('PostgreSQL');
  });

  it('renders descriptions as plain text', async () => {
    const evil = JSON.parse(JSON.stringify(SAMPLE_DOC));
    evil.data.pages[0].nodes[0].data.description = '<img src=x onerror=alert(1)>';
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ data: evil }), { status: 200 }));
    render(<Viewer slug="s" />);
    fireEvent.click(await node('Client'));
    expect(screen.getByRole('dialog', { name: 'Client details' })).toHaveTextContent('<img src=x onerror=alert(1)>');
    expect(document.querySelector('.vw-panel img')).toBeNull();
  });

  it('legend toggles', async () => {
    render(<Viewer slug="s" />);
    const chip = await screen.findByRole('button', { name: 'Legend' });
    const open = chip.getAttribute('aria-expanded') === 'true';
    fireEvent.click(chip);
    expect(chip).toHaveAttribute('aria-expanded', String(!open));
    if (open) expect(screen.queryByRole('list', { name: 'Legend' })).toBeNull();
    else expect(screen.getByRole('list', { name: 'Legend' })).toHaveTextContent('Data store');
  });
});

describe('Viewer steps', () => {
  it('steps through with buttons and arrow keys, highlights step nodes', async () => {
    render(<Viewer slug="s" />);
    await screen.findByText('Client');
    fireEvent.click(screen.getByRole('button', { name: 'Step through' }));
    expect(screen.getByText('1. Request arrives')).toBeInTheDocument();
    expect((await screen.findByRole('button', { name: 'Client' })).className).toContain('vw-hl');
    expect(screen.getByRole('button', { name: 'Worker' }).className).toContain('vw-dim');
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }));
    expect(screen.getByText('2. Routed to the API')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByTestId('vw-stage'), { key: 'ArrowRight' });
    expect(screen.getByText('3. Cache, then database')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByTestId('vw-stage'), { key: 'ArrowLeft' });
    expect(screen.getByText('2. Routed to the API')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');
    fireEvent.click(screen.getByRole('button', { name: 'Exit step through' }));
    expect(screen.getByRole('button', { name: 'Step through' })).toBeInTheDocument();
  });

  it('?step=2 and #node=db deep links', async () => {
    window.history.pushState({}, '', '/?step=2#node=db');
    render(<Viewer slug="s" deepLink />);
    expect(await screen.findByText('2. Routed to the API')).toBeInTheDocument();
    window.history.pushState({}, '', '/');
  });
});
