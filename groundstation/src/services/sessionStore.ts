import { ContainerTelemetry, PocketQubeTelemetry } from '../types/telemetry';

const DB_NAME = 'cansat2027_gs_db';
const DB_VERSION = 1;
const STORE_SESSIONS = 'sessions';

export interface StoredFlightSession {
  id: string;
  createdAt: string;
  updatedAt: string;
  teamId: string;
  containerPackets: ContainerTelemetry[];
  pqPackets: PocketQubeTelemetry[];
}

export interface SessionSummary {
  id: string;
  createdAt: string;
  updatedAt: string;
  teamId: string;
  containerCount: number;
  pqCount: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
        db.createObjectStore(STORE_SESSIONS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function saveSessionSnapshot(session: StoredFlightSession): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SESSIONS, 'readwrite');
      tx.objectStore(STORE_SESSIONS).put(session);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal in private/restricted contexts
  }
}

export async function loadSessionById(id: string): Promise<StoredFlightSession | null> {
  try {
    const db = await openDb();
    const res = await new Promise<StoredFlightSession | null>((resolve, reject) => {
      const tx = db.transaction(STORE_SESSIONS, 'readonly');
      const req = tx.objectStore(STORE_SESSIONS).get(id);
      req.onsuccess = () => resolve((req.result as StoredFlightSession) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res;
  } catch {
    return null;
  }
}

export async function listSessions(): Promise<SessionSummary[]> {
  try {
    const db = await openDb();
    const all = await new Promise<StoredFlightSession[]>((resolve, reject) => {
      const tx = db.transaction(STORE_SESSIONS, 'readonly');
      const req = tx.objectStore(STORE_SESSIONS).getAll();
      req.onsuccess = () => resolve((req.result as StoredFlightSession[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return all
      .map((s) => ({
        id: s.id,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
        teamId: s.teamId,
        containerCount: s.containerPackets.length,
        pqCount: s.pqPackets.length,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function deleteSession(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SESSIONS, 'readwrite');
      tx.objectStore(STORE_SESSIONS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}
