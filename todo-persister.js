import { createStore } from 'idb-keyval'

const cacheStore = createStore('todo-prototype', 'cache')
const metadataKey = 'react-query:meta'

function transact(operation) {
  return cacheStore('readwrite', (store) => new Promise((resolve, reject) => {
    const transaction = store.transaction
    let result
    transaction.oncomplete = () => resolve(result)
    transaction.onabort = () => reject(transaction.error)

    // Queue writes inside the request callback while the transaction is active.
    function run(action) {
      try {
        result = action()
      } catch (error) {
        reject(error)
        transaction.abort()
      }
    }

    run(() => operation(store, run))
  }))
}

function replaceSnapshot(store, { timestamp, buster, clientState: { mutations, queries } }) {
  store.clear()
  store.put({ timestamp, buster, mutations }, metadataKey)
  for (const query of queries) store.put(query, query.queryHash)
}

export function createTodoPersister(legacyHashes, reportError) {
  let restoreFailed = false

  return {
    async persistClient(snapshot) {
      if (restoreFailed) return
      try {
        await transact((store) => replaceSnapshot(store, snapshot))
      } catch (error) {
        reportError('Could not save your todos to IndexedDB.', error)
      }
    },
    async restoreClient() {
      try {
        return await transact((store, run) => {
          const request = store.getAll()
          request.onsuccess = () => run(() => {
            const rows = request.result
            const metadata = rows.find((row) => 'mutations' in row)
            if (metadata) {
              const { timestamp, buster, mutations } = metadata
              const queries = rows.filter((row) => 'queryHash' in row)
              return { timestamp, buster, clientState: { mutations, queries } }
            }

            const legacy = rows.find((row) => 'clientState' in row)
            if (!legacy) return undefined

            const queries = legacy.clientState.queries
              .filter((query) => query.state.status === 'success' && legacyHashes.includes(query.queryHash))
              .map((query) => ({ ...query, meta: { ...query.meta, persist: true } }))
            const migrated = { ...legacy, clientState: { ...legacy.clientState, queries } }
            replaceSnapshot(store, migrated)
            return migrated
          })
        })
      } catch (error) {
        // Do not replace saved data with an incomplete cache after a read failure.
        restoreFailed = true
        reportError('Could not restore your todos from IndexedDB.', error)
      }
    },
    async removeClient() {
      try {
        await transact((store) => { store.clear() })
      } catch (error) {
        reportError('Could not remove the todo cache from IndexedDB.', error)
      }
    },
  }
}
