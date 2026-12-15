import React, { useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, useIsRestoring, useQuery } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createStore, del, get, set } from 'idb-keyval'

const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })
const todoKey = ['todos']
const store = createStore('todo-prototype', 'cache')
const cacheKey = 'react-query'
const empty = []
let storageError = ''
const listeners = new Set()

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function reportStorageError(message, error) {
  console.error(message, error)
  storageError = message
  for (const listener of listeners) listener()
}

const persistOptions = {
  maxAge: Infinity,
  persister: {
    async persistClient(cache) {
      try {
        await set(cacheKey, cache, store)
      } catch (error) {
        reportStorageError('Could not save your todos to IndexedDB.', error)
      }
    },
    async restoreClient() {
      try {
        return await get(cacheKey, store)
      } catch (error) {
        reportStorageError('Could not read your todos from IndexedDB.', error)
        // A read failure does not mean the stored data should be deleted.
        return undefined
      }
    },
    removeClient: () => del(cacheKey, store),
  },
}

function MockTodos({ list, title }) {
  const queryKey = ['todos', list]
  const { data, error, isPending } = useQuery({
    queryKey,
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
      {isPending && <p role="status">Loading {list} todos…</p>}
      {error && <p role="alert">Could not load {list} todos: {error.message}</p>}
      {data && <ul>{data.map((text) => <li key={text}>{text}</li>)}</ul>}
    </section>
  )
}

function App() {
  const restoring = useIsRestoring()
  const error = useSyncExternalStore(subscribe, () => storageError)
  const { data: todos = empty } = useQuery({ queryKey: todoKey, enabled: false })
  const update = (edit) => client.setQueryData(todoKey, (previous = empty) => edit(previous))

  function add(event) {
    event.preventDefault()
    const form = event.currentTarget
    const text = new FormData(form).get('todo')?.trim()
    if (!text) return
    update((items) => [...items, { id: crypto.randomUUID(), text, done: false }])
    form.reset()
  }

  return (
    <>
      <h2>Local <code>{JSON.stringify(todoKey)}</code></h2>
      <form onSubmit={add}>
        <input aria-label="New todo" name="todo" placeholder="New todo" required disabled={restoring} />
        <button disabled={restoring}>Add</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {restoring ? <p role="status">Loading todos…</p> : todos.length === 0 && <p>No todos yet.</p>}
      <ul>
        {todos.map(({ id, text, done }) => (
          <li key={id}>
            <label>
              <input type="checkbox" checked={done} onChange={(event) => {
                const checked = event.currentTarget.checked
                update((items) => items.map((item) => item.id === id ? { ...item, done: checked } : item))
              }} />
              <span>{text}</span>
            </label>
            <button type="button" aria-label={`Delete ${text}`} onClick={() => update((items) => items.filter((item) => item.id !== id))}>Delete</button>
          </li>
        ))}
      </ul>
      <MockTodos list="work" title="Work" />
      <MockTodos list="personal" title="Personal" />
    </>
  )
}

createRoot(document.getElementById('app')).render(
  <PersistQueryClientProvider client={client} persistOptions={persistOptions}>
    <App />
  </PersistQueryClientProvider>,
)
