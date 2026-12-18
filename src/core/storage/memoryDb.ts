/**
 * Storage kept in memory, with the few calls of Dexie this app uses.
 *
 * Only for a host whose browser refuses IndexedDB. Everything is lost when the
 * page closes, which the app says plainly. What survives is the exported
 * backup and, in the Claude artifact, the copy in the person's private space
 * of the artifact's database (`accountSync.ts`).
 */
type Row = Record<string, unknown>;

class MemoryTable<T extends Row> {
  private rows = new Map<unknown, T>();
  constructor(private key: string) {}

  async get(key: unknown): Promise<T | undefined> { return this.rows.get(key); }
  async put(row: T): Promise<unknown> { this.rows.set(row[this.key], structuredClone(row)); return row[this.key]; }
  async bulkPut(rows: T[]): Promise<void> { for (const r of rows) await this.put(r); }
  async delete(key: unknown): Promise<void> { this.rows.delete(key); }
  async clear(): Promise<void> { this.rows.clear(); }
  async toArray(): Promise<T[]> { return [...this.rows.values()].map((r) => structuredClone(r)); }

  orderBy(field: string) {
    const rows = this.toArray();
    const sorted = (descending: boolean) => ({
      toArray: async () => {
        const all = await rows;
        const dir = descending ? -1 : 1;
        return all.sort((a, b) => dir * String(a[field] ?? "").localeCompare(String(b[field] ?? ""), undefined, { numeric: true }));
      },
    });
    return { ...sorted(false), reverse: () => sorted(true) };
  }

  where(field: string) {
    return {
      equals: (value: unknown) => ({
        delete: async () => {
          for (const [k, r] of this.rows) if (r[field] === value) this.rows.delete(k);
        },
      }),
    };
  }
}

export class MemoryDb {
  kv = new MemoryTable<{ key: string; value: unknown }>("key");
  profiles = new MemoryTable<Row & { id: string }>("id");
  versions = new MemoryTable<Row & { id: string }>("id");
  /** No concurrency here, so a transaction is just the work itself. */
  async transaction(_mode: string, ...rest: unknown[]): Promise<void> {
    await (rest[rest.length - 1] as () => Promise<void>)();
  }
}
