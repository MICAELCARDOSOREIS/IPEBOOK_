/**
 * Garante que `fetch` seja invocado com `globalThis` como contexto (`this`),
 * evitando `TypeError: Failed to execute 'fetch' on 'Window': Illegal invocation`
 * nos navegadores Web quando armazenado como propriedade de instância (`this.fetchFn`).
 */
export function bindFetch(fetchFn?: typeof fetch): typeof fetch {
  const target = fetchFn ?? globalThis.fetch;
  return ((...args: Parameters<typeof fetch>) => Reflect.apply(target, globalThis, args)) as typeof fetch;
}
