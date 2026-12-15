import { createStore } from 'idb-keyval'
import { decodeTodoCache, localHash, metadataKey } from './todo-cache.js'

const cacheStore = createStore('todo-prototype', 'cache')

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
  for (const query of queries) {
    store.put({ ...query, version: query.queryHash === localHash ? 2 : 1 }, query.queryHash)
  }
}

export function createTodoPersister(reportError) {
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
          const keys = store.getAllKeys()
          const request = store.getAll()
          request.onsuccess = () => run(() => {
            const rows = new Map(keys.result.map((key, index) => [key, request.result[index]]))
            if (!rows.size) return undefined

            const { snapshot, localError, workError } = decodeTodoCache(rows)
            if (workError) console.warn('Could not restore the Work cache. It will be fetched again.', workError)
            if (localError) {
              restoreFailed = true
              reportError('Could not restore your local todos. The original cache is unchanged. Local editing is disabled.', localError, true)
            } else {
              replaceSnapshot(store, snapshot)
            }
            return snapshot
          })
        })
      } catch (error) {
        // Do not replace saved data with an incomplete cache after a read failure.
        restoreFailed = true
        reportError('Could not read the todo cache. The original cache is unchanged. Local editing is disabled.', error, true)
      }
    },
    async removeClient() {
      if (restoreFailed) return
      try {
        await transact((store) => { store.clear() })
      } catch (error) {
        reportError('Could not remove the todo cache from IndexedDB.', error)
      }
    },
  }
}
