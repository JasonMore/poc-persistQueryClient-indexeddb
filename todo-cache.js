import { hashKey } from '@tanstack/react-query'
import { z } from 'zod'

export const todoKey = ['todos']
export const workKey = ['todos', 'work']
export const personalKey = ['todos', 'personal']
export const localHash = hashKey(todoKey)
export const workHash = hashKey(workKey)
const personalHash = hashKey(personalKey)
export const metadataKey = 'react-query:meta'
const legacyKey = 'react-query'

const counter = z.int().nonnegative()
const timestamp = z.int().positive()
const metadata = z.object({ timestamp, buster: z.literal(''), mutations: z.tuple([]) })
const legacy = metadata.omit({ mutations: true }).extend({
  clientState: z.object({ mutations: z.tuple([]), queries: z.array(z.unknown()) }),
})

const nonempty = z.string().min(1)
const localTodo = z.object({ id: nonempty, done: z.boolean() })
const localV1 = z.array(localTodo.extend({ text: nonempty }))
  .transform((todos) => todos.map(({ text, ...todo }) => ({ ...todo, title: text })))
const localV2 = z.array(localTodo.extend({ title: nonempty }))
const workV1 = z.array(nonempty)
const queryState = z.object({
  status: z.literal('success'),
  dataUpdatedAt: timestamp,
  dataUpdateCount: counter,
  errorUpdateCount: counter,
  errorUpdatedAt: counter,
  isInvalidated: z.boolean(),
})

function queryRow(queryHash, queryKey) {
  return z.object({
    queryHash: z.literal(queryHash),
    queryKey,
    dehydratedAt: timestamp.optional(),
    state: queryState.extend({ data: z.unknown() }),
    version: z.int().positive().default(1),
  })
}

const localRow = queryRow(localHash, z.tuple([z.literal('todos')]))
const workRow = queryRow(workHash, z.tuple([z.literal('todos'), z.literal('work')]))

function decodeQuery(raw, schema, versions) {
  const { version, ...query } = schema.parse(raw)
  const payload = versions[version]
  if (!payload) throw new Error(`Unknown schema version ${version} for ${query.queryHash}.`)
  return {
    ...query,
    meta: { persist: true },
    state: {
      ...query.state,
      data: payload.parse(query.state.data),
      error: null,
      fetchFailureCount: 0,
      fetchFailureReason: null,
      fetchMeta: null,
      fetchStatus: 'idle',
    },
  }
}

function isLocalKey(key) {
  return Array.isArray(key) && key.length === 1 && key[0] === 'todos'
}

export function decodeTodoCache(rows) {
  const fromLegacy = rows.has(legacyKey)
  if (fromLegacy && rows.size !== 1) throw new Error('Legacy and split cache rows are both present.')

  const legacyCache = fromLegacy ? legacy.parse(rows.get(legacyKey)) : undefined
  const header = legacyCache ?? metadata.parse(rows.get(metadataKey))
  const entries = legacyCache
    ? legacyCache.clientState.queries.map((row) => [row?.queryHash, row])
    : [...rows.entries()]
  const queries = []
  let localError
  let workError

  try {
    const locals = entries.filter(([key, row]) => {
      if (!fromLegacy && (key === workHash || key === personalHash || key === metadataKey)) return false
      return key === localHash || isLocalKey(key) || row?.queryHash === localHash || isLocalKey(row?.queryKey)
    })
    if (locals.length > 1 || (locals.length === 1 && locals[0][0] !== localHash)) {
      throw new Error('Local todo row does not match its IndexedDB key.')
    }
    if (locals.length) queries.push(decodeQuery(locals[0][1], localRow, { 1: localV1, 2: localV2 }))
  } catch (error) {
    localError = error
  }

  try {
    const work = entries.filter(([key]) => key === workHash)
    if (work.length > 1) throw new Error('Duplicate Work todo rows.')
    if (work.length) queries.push(decodeQuery(work[0][1], workRow, { 1: workV1 }))
  } catch (error) {
    workError = error
  }

  const { timestamp: savedAt, buster } = header
  return { snapshot: { timestamp: savedAt, buster, clientState: { mutations: [], queries } }, localError, workError }
}
