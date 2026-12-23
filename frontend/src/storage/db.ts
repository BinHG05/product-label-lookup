import { LabelingCase, TaxonomyDataset, UserAlias } from '../types/taxonomy';

const DB_NAME = 'product_label_lookup_local_db';
const DB_VERSION = 1;
const STORE_KV = 'kv';

export interface StoredPdfFile {
  name: string;
  size: number;
  lastModified: number;
  data: ArrayBuffer;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Không thể mở IndexedDB cục bộ'));
  });
}

async function kvGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readonly');
    const req = tx.objectStore(STORE_KV).get(key);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

async function kvSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).put(value, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

async function kvDelete(key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).delete(key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export const localDb = {
  getTaxonomy(): Promise<TaxonomyDataset | null> {
    return kvGet<TaxonomyDataset>('taxonomy');
  },
  saveTaxonomy(taxonomy: TaxonomyDataset): Promise<void> {
    return kvSet('taxonomy', taxonomy);
  },
  getPdfFile(): Promise<StoredPdfFile | null> {
    return kvGet<StoredPdfFile>('pdf_file');
  },
  savePdfFile(pdf: StoredPdfFile): Promise<void> {
    return kvSet('pdf_file', pdf);
  },
  deletePdfFile(): Promise<void> {
    return kvDelete('pdf_file');
  },
  async getAliases(): Promise<UserAlias[]> {
    return (await kvGet<UserAlias[]>('aliases')) ?? [];
  },
  saveAliases(aliases: UserAlias[]): Promise<void> {
    return kvSet('aliases', aliases);
  },
  async getCases(): Promise<LabelingCase[]> {
    return (await kvGet<LabelingCase[]>('cases')) ?? [];
  },
  saveCases(cases: LabelingCase[]): Promise<void> {
    return kvSet('cases', cases);
  },
  async clearAllData(): Promise<void> {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  },
};
