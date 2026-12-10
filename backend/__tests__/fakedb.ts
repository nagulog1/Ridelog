/* A stand-in for the Drizzle client: no database is touched. Every query chain (db.select().from().where()...)
   records its calls, and when awaited it resolves to the next queued result (or [] when the queue is empty). */
export type Call = [method: string, args: unknown[]];
export function fakeDb() {
  const results: unknown[] = [];
  const queries: Call[][] = [];
  const chain = (calls: Call[]): any => new Proxy(function () {}, {
    get(_t, k) {
      if (k === 'then') {
        const r = results.length ? results.shift() : [];
        return (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) =>
          (r instanceof Error ? Promise.reject(r) : Promise.resolve(r)).then(ok, bad);
      }
      return (...args: unknown[]) => { calls.push([String(k), args]); return chain(calls) };
    },
  });
  const db = new Proxy({}, {
    get(_t, k) {
      return (...args: unknown[]) => { const calls: Call[] = [[String(k), args]]; queries.push(calls); return chain(calls) };
    },
  });
  return {
    db,
    /** Queue the results of the next awaited queries, in order. */
    queue: (...r: unknown[]) => { results.push(...r) },
    queries,
    /** The arguments of every call to `method` across all queries. */
    args: (method: string) => queries.flat().filter(([m]) => m === method).map(([, a]) => a),
    reset: () => { results.length = 0; queries.length = 0 },
  };
}
