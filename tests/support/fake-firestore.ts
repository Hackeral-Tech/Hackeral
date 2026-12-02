/* A small in-memory stand-in for Firestore.
 *
 * It implements only what `lib/engine/store.ts`, `publish.ts` and `run.ts` actually call:
 * document get/set with merge, collection add, `where(...).limit(...).get()`, batches and
 * transactions. That is enough to run the real pipeline end to end in a test without a
 * Firebase project, a service account or a network. */

/* eslint-disable @typescript-eslint/no-explicit-any */

type Doc = Record<string, any>;

/**
 * `FieldValue.increment(n)` in firebase-admin v13 is an object with an `operand` field and
 * a `methodName` getter on its prototype (not `_methodName`/`_operand` as in older builds).
 */
function isIncrement(value: unknown): value is { operand: number } {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { methodName?: unknown; operand?: unknown };
  return typeof candidate.methodName === "string" && candidate.methodName.includes("increment");
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) && !isIncrement(value);
}

/** Resolve increments and merge nested maps, the way Firestore's `merge: true` does. */
function mergeValue(existing: unknown, incoming: unknown): unknown {
  if (isIncrement(incoming)) {
    return Number(existing ?? 0) + Number(incoming.operand ?? 0);
  }
  if (isPlainObject(incoming)) {
    const out: Record<string, unknown> = isPlainObject(existing) ? { ...existing } : {};
    for (const [key, value] of Object.entries(incoming)) {
      out[key] = mergeValue(out[key], value);
    }
    return out;
  }
  return incoming;
}

function applyMerge(existing: Doc | undefined, incoming: Doc, merge: boolean): Doc {
  const out: Doc = merge && existing ? { ...existing } : {};
  for (const [key, value] of Object.entries(incoming)) {
    out[key] = mergeValue(merge && existing ? existing[key] : undefined, value);
  }
  return out;
}

export class FakeDocRef {
  constructor(private readonly db: FakeFirestore, public readonly path: string[]) {}

  get id(): string {
    return this.path[this.path.length - 1];
  }

  get key(): string {
    return this.path.join("/");
  }

  async get() {
    const data = this.db.docs.get(this.key);
    return {
      exists: data !== undefined,
      id: this.id,
      ref: this,
      data: () => (data === undefined ? undefined : clone(data)),
    };
  }

  async set(data: Doc, options?: { merge?: boolean }) {
    const existing = this.db.docs.get(this.key);
    this.db.docs.set(this.key, applyMerge(existing, data, Boolean(options?.merge)));
    return this;
  }

  async update(data: Doc) {
    return this.set(data, { merge: true });
  }

  async delete() {
    this.db.docs.delete(this.key);
    return this;
  }

  collection(name: string) {
    return new FakeCollection(this.db, [...this.path, name]);
  }
}

class FakeQuery {
  constructor(
    private readonly db: FakeFirestore,
    private readonly collectionPath: string[],
    private readonly filters: Array<{ field: string; op: string; value: any }> = [],
    private readonly max: number | null = null,
  ) {}

  where(field: string, op: string, value: any) {
    return new FakeQuery(this.db, this.collectionPath, [...this.filters, { field, op, value }], this.max);
  }

  limit(count: number) {
    return new FakeQuery(this.db, this.collectionPath, this.filters, count);
  }

  async get() {
    const prefix = `${this.collectionPath.join("/")}/`;
    const docs: FakeDocRef[] = [];

    for (const [key, data] of this.db.docs.entries()) {
      if (!key.startsWith(prefix)) continue;
      const rest = key.slice(prefix.length);
      if (rest.includes("/")) continue; // a subcollection, not a document of this one
      if (!this.matches(data)) continue;
      docs.push(new FakeDocRef(this.db, key.split("/")));
      if (this.max !== null && docs.length >= this.max) break;
    }

    const snapshot = docs.map((ref) => {
      const data = this.db.docs.get(ref.key) ?? {};
      return {
        id: ref.id,
        ref,
        exists: true,
        data: () => clone(data),
      };
    });

    return {
      docs: snapshot,
      size: snapshot.length,
      empty: snapshot.length === 0,
      forEach: (fn: (doc: (typeof snapshot)[number]) => void) => snapshot.forEach(fn),
    };
  }

  private matches(data: Doc): boolean {
    return this.filters.every(({ field, op, value }) => {
      const actual = data[field];
      if (op === "==") return actual === value;
      if (op === "in") return Array.isArray(value) && value.includes(actual);
      if (op === "<") return actual < value;
      if (op === "<=") return actual <= value;
      if (op === ">") return actual > value;
      if (op === ">=") return actual >= value;
      throw new Error(`FakeQuery: unsupported operator ${op}`);
    });
  }
}

class FakeCollection {
  constructor(private readonly db: FakeFirestore, public readonly path: string[]) {}

  doc(id?: string) {
    return new FakeDocRef(this.db, [...this.path, id ?? this.db.nextId()]);
  }

  async add(data: Doc) {
    const ref = this.doc();
    await ref.set(data);
    return ref;
  }

  where(field: string, op: string, value: any) {
    return new FakeQuery(this.db, this.path).where(field, op, value);
  }

  limit(count: number) {
    return new FakeQuery(this.db, this.path).limit(count);
  }

  async get() {
    return new FakeQuery(this.db, this.path).get();
  }
}

export class FakeFirestore {
  readonly docs = new Map<string, Doc>();
  private counter = 0;

  nextId(): string {
    this.counter += 1;
    return `id${String(this.counter).padStart(4, "0")}`;
  }

  collection(name: string) {
    return new FakeCollection(this, [name]);
  }

  batch() {
    const operations: Array<() => Promise<unknown>> = [];
    return {
      set: (ref: FakeDocRef, data: Doc, options?: { merge?: boolean }) => {
        operations.push(() => ref.set(data, options));
        return this;
      },
      commit: async () => {
        for (const operation of operations) await operation();
        return [];
      },
    };
  }

  async runTransaction<T>(fn: (tx: {
    get: (ref: FakeDocRef) => Promise<any>;
    set: (ref: FakeDocRef, data: Doc, options?: { merge?: boolean }) => void;
    delete: (ref: FakeDocRef) => void;
  }) => Promise<T>): Promise<T> {
    return fn({
      get: (ref) => ref.get(),
      set: (ref, data, options) => {
        // Mutations are applied after the callback, like Firestore's read-then-write model.
        void ref.set(data, options);
      },
      delete: (ref) => {
        void ref.delete();
      },
    });
  }

  /** Convenience for assertions. */
  all(collectionName: string): Doc[] {
    const prefix = `${collectionName}/`;
    const out: Doc[] = [];
    for (const [key, data] of this.docs.entries()) {
      if (!key.startsWith(prefix)) continue;
      if (key.slice(prefix.length).includes("/")) continue;
      out.push({ __id: key.slice(prefix.length), ...clone(data) });
    }
    return out;
  }

  sub(collectionName: string, parentId: string, sub: string): Doc[] {
    const prefix = `${collectionName}/${parentId}/${sub}/`;
    const out: Doc[] = [];
    for (const [key, data] of this.docs.entries()) {
      if (!key.startsWith(prefix)) continue;
      out.push({ __id: key.slice(prefix.length), ...clone(data) });
    }
    return out;
  }
}

export function fakeDb(): FakeFirestore & {
  collection: (name: string) => FakeCollection;
} {
  return new FakeFirestore() as FakeFirestore & { collection: (name: string) => FakeCollection };
}
