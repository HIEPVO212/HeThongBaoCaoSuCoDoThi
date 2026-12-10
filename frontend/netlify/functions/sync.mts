import { getStore } from '@netlify/blobs';
import type { Config, Context } from '@netlify/functions';

interface SyncState {
  version: number;
  initialized: boolean;
  incidents: any[];
  auditLogs: any[];
  users: any[];
}

interface SyncMeta {
  version: number;
  initialized: boolean;
  incidentCount: number;
}

const STORE_NAME = 'dt030-urban-sync';
const BLOB_REGION = 'ap-southeast-1';
const STATE_KEY = 'state';
const META_KEY = 'meta';

const DEFAULT_STATE: SyncState = {
  version: 0,
  initialized: false,
  incidents: [],
  auditLogs: [],
  users: [],
};

const jsonResponse = (payload: unknown, status = 200) =>
  Response.json(payload, {
    status,
    headers: {
      'Cache-Control': 'no-store',
    },
  });

const openSyncStore = () =>
  getStore({
    name: STORE_NAME,
    consistency: 'strong',
    region: BLOB_REGION,
  });

export default async (req: Request, _context: Context) => {
  const urlPath = new URL(req.url).pathname;
  const store = openSyncStore();

  try {
    if (req.method === 'GET' && urlPath === '/api/sync/version') {
      const meta = (await store.get(META_KEY, {
        type: 'json',
        consistency: 'strong',
      })) as SyncMeta | null;

      return jsonResponse({
        success: true,
        data: meta || { version: 0, initialized: false, incidentCount: 0 },
      });
    }

    if (req.method === 'GET' && urlPath === '/api/sync/state') {
      const state = (await store.get(STATE_KEY, {
        type: 'json',
        consistency: 'strong',
      })) as SyncState | null;

      return jsonResponse({
        success: true,
        data: state || DEFAULT_STATE,
      });
    }

    if (req.method === 'POST' && urlPath === '/api/sync/seed') {
      const body = (await req.json()) as Partial<SyncState>;
      const existing = (await store.get(STATE_KEY, {
        type: 'json',
        consistency: 'strong',
      })) as SyncState | null;

      if (existing?.initialized) {
        return jsonResponse({ success: true, data: existing });
      }

      const nextState: SyncState = {
        version: Math.max(1, (existing?.version || 0) + 1),
        initialized: true,
        incidents: Array.isArray(body.incidents) ? body.incidents : [],
        auditLogs: Array.isArray(body.auditLogs) ? body.auditLogs : [],
        users: Array.isArray(body.users) ? body.users : [],
      };
      const meta: SyncMeta = {
        version: nextState.version,
        initialized: true,
        incidentCount: nextState.incidents.length,
      };
      await Promise.all([
        store.setJSON(STATE_KEY, nextState),
        store.setJSON(META_KEY, meta),
      ]);
      return jsonResponse({ success: true, data: nextState });
    }

    if (req.method === 'POST' && urlPath === '/api/sync/create-incident') {
      const body = (await req.json()) as {
        incident?: any;
        auditLogs?: any[];
        users?: any[];
      };
      if (!body.incident) {
        return jsonResponse(
          { success: false, message: 'Missing incident' },
          400,
        );
      }

      const state =
        ((await store.get(STATE_KEY, {
          type: 'json',
          consistency: 'strong',
        })) as SyncState | null) || { ...DEFAULT_STATE };

      const maxId = state.incidents.reduce(
        (m, i) => Math.max(m, Number(i.id) || 0),
        0,
      );
      const nextId = maxId + 1;
      const storedIncident = {
        ...body.incident,
        id: nextId,
        incidentCode: `SC-20261029-${String(nextId).padStart(4, '0')}`,
        statusLogs: Array.isArray(body.incident.statusLogs)
          ? body.incident.statusLogs.map((l: any) => ({
              ...l,
              incidentId: nextId,
            }))
          : [],
      };

      state.incidents.unshift(storedIncident);
      state.initialized = true;
      if (Array.isArray(body.auditLogs)) {
        body.auditLogs.forEach((l) => state.auditLogs.unshift(l));
      }
      if (Array.isArray(body.users)) {
        state.users = body.users;
      }
      state.version = (state.version || 0) + 1;

      const meta: SyncMeta = {
        version: state.version,
        initialized: true,
        incidentCount: state.incidents.length,
      };
      await Promise.all([
        store.setJSON(STATE_KEY, state),
        store.setJSON(META_KEY, meta),
      ]);

      return jsonResponse({
        success: true,
        data: { incident: storedIncident, version: state.version },
      });
    }

    if (req.method === 'POST' && urlPath === '/api/sync/upsert-incident') {
      const body = (await req.json()) as {
        incident?: any;
        auditLogs?: any[];
        users?: any[];
      };
      const state =
        ((await store.get(STATE_KEY, {
          type: 'json',
          consistency: 'strong',
        })) as SyncState | null) || { ...DEFAULT_STATE };

      if (body.incident) {
        const idx = state.incidents.findIndex(
          (i) =>
            i.id === body.incident.id ||
            i.incidentCode === body.incident.incidentCode,
        );
        if (idx >= 0) {
          state.incidents[idx] = body.incident;
        } else {
          state.incidents.unshift(body.incident);
        }
        state.initialized = true;
      }
      if (Array.isArray(body.auditLogs)) {
        state.auditLogs = body.auditLogs;
      }
      if (Array.isArray(body.users)) {
        state.users = body.users;
      }
      state.version = (state.version || 0) + 1;

      const meta: SyncMeta = {
        version: state.version,
        initialized: state.initialized,
        incidentCount: state.incidents.length,
      };
      await Promise.all([
        store.setJSON(STATE_KEY, state),
        store.setJSON(META_KEY, meta),
      ]);

      return jsonResponse({
        success: true,
        data: { incident: body.incident || null, version: state.version },
      });
    }

    return jsonResponse(
      { success: false, message: 'Unknown sync endpoint' },
      404,
    );
  } catch (err) {
    return jsonResponse(
      {
        success: false,
        message: err instanceof Error ? err.message : 'Sync function error',
      },
      500,
    );
  }
};

export const config: Config = {
  path: '/api/sync/*',
};
