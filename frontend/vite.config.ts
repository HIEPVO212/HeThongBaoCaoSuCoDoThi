import fs from 'fs';
import path from 'path';
import type { IncomingMessage, ServerResponse } from 'http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

interface SyncState {
  version: number;
  initialized: boolean;
  incidents: any[];
  auditLogs: any[];
  users: any[];
}

function createSyncMiddleware() {
  const storePath = path.join(__dirname, '.sync-store.json');
  let state: SyncState = {
    version: 0,
    initialized: false,
    incidents: [],
    auditLogs: [],
    users: [],
  };

  try {
    if (fs.existsSync(storePath)) {
      const parsed = JSON.parse(fs.readFileSync(storePath, 'utf8'));
      if (parsed && Array.isArray(parsed.incidents)) {
        state = parsed;
      }
    }
  } catch {
    // Ignore stale store file
  }

  const saveStore = () => {
    try {
      fs.writeFileSync(storePath, JSON.stringify(state), 'utf8');
    } catch {
      // Ignore write failure
    }
  };

  const sendJson = (res: ServerResponse, statusCode: number, payload: unknown) => {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(payload));
  };

  const readJson = (req: IncomingMessage): Promise<any> =>
    new Promise((resolve, reject) => {
      let raw = '';
      req.on('data', (chunk) => {
        raw += chunk;
        if (raw.length > 15 * 1024 * 1024) reject(new Error('Payload too large'));
      });
      req.on('end', () => {
        try {
          resolve(raw ? JSON.parse(raw) : {});
        } catch (err) {
          reject(err);
        }
      });
      req.on('error', reject);
    });

  return async (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ) => {
    const urlPath = (req.url || '').split('?')[0];
    if (!urlPath.startsWith('/api/sync/')) {
      next();
      return;
    }

    if (req.method === 'GET' && urlPath === '/api/sync/version') {
      sendJson(res, 200, {
        success: true,
        data: {
          version: state.version,
          initialized: state.initialized,
          incidentCount: state.incidents.length,
        },
      });
      return;
    }

    if (req.method === 'GET' && urlPath === '/api/sync/state') {
      sendJson(res, 200, { success: true, data: state });
      return;
    }

    if (req.method === 'POST' && urlPath === '/api/sync/seed') {
      try {
        const body = await readJson(req);
        if (!state.initialized && Array.isArray(body.incidents)) {
          state.incidents = body.incidents;
          state.auditLogs = Array.isArray(body.auditLogs) ? body.auditLogs : [];
          state.users = Array.isArray(body.users) ? body.users : [];
          state.initialized = true;
          state.version = Math.max(1, state.version + 1);
          saveStore();
        }
        sendJson(res, 200, { success: true, data: state });
      } catch (err) {
        sendJson(res, 400, { success: false, message: (err as Error).message });
      }
      return;
    }

    if (req.method === 'POST' && urlPath === '/api/sync/create-incident') {
      try {
        const body = await readJson(req);
        const inc = body.incident;
        if (!inc) {
          sendJson(res, 400, { success: false, message: 'Missing incident' });
          return;
        }
        const maxId = state.incidents.reduce(
          (m, i) => Math.max(m, Number(i.id) || 0),
          0,
        );
        const nextId = maxId + 1;
        const storedIncident = {
          ...inc,
          id: nextId,
          incidentCode: `SC-20261029-${String(nextId).padStart(4, '0')}`,
          statusLogs: Array.isArray(inc.statusLogs)
            ? inc.statusLogs.map((l: any) => ({ ...l, incidentId: nextId }))
            : [],
        };
        state.incidents.unshift(storedIncident);
        state.initialized = true;
        if (Array.isArray(body.auditLogs)) {
          body.auditLogs.forEach((l: any) => state.auditLogs.unshift(l));
        }
        if (Array.isArray(body.users)) {
          state.users = body.users;
        }
        state.version += 1;
        saveStore();
        sendJson(res, 200, {
          success: true,
          data: { incident: storedIncident, version: state.version },
        });
      } catch (err) {
        sendJson(res, 400, { success: false, message: (err as Error).message });
      }
      return;
    }

    if (req.method === 'POST' && urlPath === '/api/sync/upsert-incident') {
      try {
        const body = await readJson(req);
        const inc = body.incident;
        if (inc) {
          const idx = state.incidents.findIndex(
            (i) => i.id === inc.id || i.incidentCode === inc.incidentCode,
          );
          if (idx >= 0) {
            state.incidents[idx] = inc;
          } else {
            state.incidents.unshift(inc);
          }
          state.initialized = true;
        }
        if (Array.isArray(body.auditLogs)) {
          state.auditLogs = body.auditLogs;
        }
        if (Array.isArray(body.users)) {
          state.users = body.users;
        }
        state.version += 1;
        saveStore();
        sendJson(res, 200, {
          success: true,
          data: { incident: inc || null, version: state.version },
        });
      } catch (err) {
        sendJson(res, 400, { success: false, message: (err as Error).message });
      }
      return;
    }

    next();
  };
}

function syncMiddlewarePlugin(): Plugin {
  const middleware = createSyncMiddleware();
  return {
    name: 'dt030-cross-device-sync',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig({
  plugins: [react(), syncMiddlewarePlugin()],
  resolve: {
    alias: {
      'lucide-react': path.resolve(
        __dirname,
        'node_modules/lucide-react/dist/cjs/lucide-react.js',
      ),
    },
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'lucide-react'],
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    allowedHosts: true,
  },
});
