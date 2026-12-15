# IndexedDB todo prototype

A small React app that adds, completes, and deletes local todos. It uses
[TanStack Query persistence](https://tanstack.com/query/latest/docs/framework/react/plugins/persistQueryClient)
to save the Local and Work query results in IndexedDB. Personal stays in memory.
[MSW](https://mswjs.io/) answers Work and Personal requests in the browser.
There is no backend.

## Run locally

Use Node.js 22.13 or a later LTS release.

```sh
npm ci
npm run dev
```

1. Open [http://127.0.0.1:4179/](http://127.0.0.1:4179/). The page shows three
   keys: `["todos"]`, `["todos","work"]`, and `["todos","personal"]`.
2. Add a local todo and wait for both mock lists to appear. In Chrome DevTools,
   open **Application > IndexedDB > todo-prototype > cache**. The store
   has one row per saved query hash (`["todos"]` and `["todos","work"]`)
   plus the `react-query:meta` row. Use **Refresh** in the IndexedDB view if the
   rows do not appear. Personal has no row.
3. Clear the **Network** log and reload. Local and Work restore from IndexedDB.
   The page requests `/api/todos/personal` again, but not `/api/todos/work`.

Data stays in the same browser profile and origin (scheme, host, and port).
On the first load after an upgrade, the app replaces the old `react-query`
record with separate rows for Local and Work. It does not restore Personal
from the old record. Clearing site data deletes the local todos.
