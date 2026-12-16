/** A small built-in diagram (client, LB, API, cache, DB, queue) for the dev harness and the tests. Same envelope as `GET /public/:slug`. */
const n = (id: string, label: string, x: number, y: number, extra: Record<string, unknown> = {}) => ({ id, type: 'icon', position: { x, y }, data: { label, ...extra }, width: 150, height: 64 });
const e = (id: string, source: string, target: string, label?: string) => ({ id, source, target, ...(label ? { label } : {}), data: {} });

export const SAMPLE_DOC = {
  file_id: 'sample',
  slug: 'sample',
  title: 'Sample architecture',
  description: '',
  tags: [],
  kind: 'diagram',
  author: { id: 1, username: 'demo', display_name: 'Demo', avatar_url: '' },
  data: {
    version: 2,
    id: 'sample',
    name: 'Sample architecture',
    createdAt: 0,
    updatedAt: 0,
    activePageId: 'p1',
    steps: [
      { title: 'Request arrives', text: 'The browser sends an HTTPS request to the load balancer.', nodes: ['client', 'lb'], edges: ['e1'] },
      { title: 'Routed to the API', text: 'Nginx picks a healthy Go instance.', nodes: ['lb', 'api'], edges: ['e2'] },
      { title: 'Cache, then database', text: 'The API tries Redis first and falls back to PostgreSQL.', nodes: ['api', 'cache', 'db'], edges: ['e3', 'e4'] },
      { title: 'Background work', text: 'Slow work goes onto Kafka and a worker picks it up.', nodes: ['api', 'queue', 'worker'], edges: ['e5', 'e6'] },
    ],
    pages: [
      {
        id: 'p1',
        name: 'Page 1',
        nodes: [
          n('client', 'Client', 0, 120, { shape: 'rounded', subtitle: 'Web browser', description: 'Users open the app in a web browser and talk to the system over HTTPS.', role: 'Entry point' }),
          n('lb', 'Load balancer', 240, 120, { shape: 'rounded', technology: 'Nginx', description: 'Spreads incoming requests across API instances and terminates TLS.' }),
          n('api', 'API', 480, 120, { shape: 'rounded', technology: 'Go service', description: 'Stateless HTTP API. Reads through the cache and writes to the database.' }),
          n('cache', 'Cache', 720, 20, { shape: 'rounded', fill: '#fde8e8', technology: 'Redis', description: 'Keeps hot reads in memory to protect the database.' }),
          n('db', 'Database', 720, 130, { shape: 'cylinder', fill: '#e0ecff', technology: 'PostgreSQL', description: 'Source of truth for all persistent data.' }),
          n('queue', 'Queue', 720, 250, { shape: 'rounded', fill: '#fde8e8', technology: 'Kafka', description: 'Buffers background jobs so the API stays fast.' }),
          n('worker', 'Worker', 960, 250, { shape: 'rounded', technology: 'Consumer', description: 'Consumes jobs from the queue and processes them asynchronously.' }),
        ],
        edges: [e('e1', 'client', 'lb', 'HTTPS'), e('e2', 'lb', 'api'), e('e3', 'api', 'cache', 'read'), e('e4', 'api', 'db', 'SQL'), e('e5', 'api', 'queue', 'publish'), e('e6', 'queue', 'worker', 'consume')],
      },
    ],
  },
};
