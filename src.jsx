import React, { useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { defaultShouldDehydrateQuery, QueryClient, useIsRestoring, useQuery } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createTodoPersister } from './todo-persister.js'
import { personalKey, todoKey, workKey } from './todo-cache.js'

const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })
const empty = []
let storage = { message: '', readOnly: false }
const listeners = new Set()

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function reportStorageError(message, error, readOnly = false) {
  console.error(message, error)
  storage = { message, readOnly }
  for (const listener of listeners) listener()
}

const persistOptions = {
  maxAge: Infinity,
  dehydrateOptions: {
    shouldDehydrateQuery: (query) => query.meta?.persist === true && defaultShouldDehydrateQuery(query),
  },
  persister: createTodoPersister(reportStorageError),
}

function MockTodos({ queryKey, persist, title }) {
  const [, list] = queryKey
  const { data, error, isPending } = useQuery({
    queryKey,
    meta: { persist },
    staleTime: Infinity,
    retry: false,
    async queryFn({ signal }) {
      const { startMockWorker } = await import('./mocks.js')
      await startMockWorker()
      const response = await fetch(`/api/todos/${list}`, { signal })
      if (!response.ok) throw new Error(`Request failed (${response.status}).`)
      return response.json()
    },
  })

  return (
    <section>
      <h2>{title} <code>{JSON.stringify(queryKey)}</code></h2>
      <p>{persist ? 'Saved in IndexedDB' : 'Memory only. Fetches on reload.'}</p>
      {isPending && <p role="status">Loading {list} todos…</p>}
      {error && <p role="alert">Could not load {list} todos: {error.message}</p>}
      {data && <ul>{data.map((text) => <li key={text}>{text}</li>)}</ul>}
    </section>
  )
}

function App() {
  const restoring = useIsRestoring()
  const { message, readOnly } = useSyncExternalStore(subscribe, () => storage)
  const { data: todos = empty } = useQuery({ queryKey: todoKey, enabled: false, meta: { persist: true } })
  const update = (edit) => client.setQueryData(todoKey, (previous = empty) => edit(previous))

  function add(event) {
    event.preventDefault()
    const form = event.currentTarget
    const title = new FormData(form).get('todo')?.trim()
    if (!title || readOnly) return
    update((items) => [...items, { id: crypto.randomUUID(), title, done: false }])
    form.reset()
  }

  return (
    <>
      <h2>Local <code>{JSON.stringify(todoKey)}</code></h2>
      <p>Saved in IndexedDB</p>
      <form onSubmit={add}>
        <input aria-label="New todo" name="todo" placeholder="New todo" required disabled={restoring || readOnly} />
        <button disabled={restoring || readOnly}>Add</button>
      </form>
      {message && <p role="alert">{message}</p>}
      {restoring ? <p role="status">Loading todos…</p> : !readOnly && todos.length === 0 && <p>No todos yet.</p>}
      <ul>
        {todos.map(({ id, title, done }) => (
          <li key={id}>
            <label>
              <input type="checkbox" checked={done} onChange={(event) => {
                const checked = event.currentTarget.checked
                update((items) => items.map((item) => item.id === id ? { ...item, done: checked } : item))
              }} />
              <span>{title}</span>
            </label>
            <button type="button" aria-label={`Delete ${title}`} onClick={() => update((items) => items.filter((item) => item.id !== id))}>Delete</button>
          </li>
        ))}
      </ul>
      <MockTodos queryKey={workKey} title="Work" persist />
      <MockTodos queryKey={personalKey} title="Personal" persist={false} />
    </>
  )
}

createRoot(document.getElementById('app')).render(
  <PersistQueryClientProvider client={client} persistOptions={persistOptions}>
    <App />
  </PersistQueryClientProvider>,
)
