# IndexedDB todo prototype

A small React app that adds, completes, and deletes local todos. It uses
[TanStack Query persistence](https://tanstack.com/query/latest/docs/framework/react/plugins/persistQueryClient)
to save the query cache in IndexedDB. [MSW](https://mswjs.io/) answers the work
and personal todo requests in the browser. There is no backend.

## Run locally

Use Node.js 22.13 or a later LTS release.

```sh
npm ci
npm run dev
```

1. Open [http://127.0.0.1:4179/](http://127.0.0.1:4179/). The page shows three
   keys: `["todos"]`, `["todos","work"]`, and `["todos","personal"]`.
2. Add a local todo and wait for both mock lists to appear. In Chrome DevTools,
   open **Application > IndexedDB > todo-prototype > cache**. The `react-query`
   record holds all three keys in `clientState.queries`.
3. Clear the **Network** log and reload. All three lists restore from IndexedDB
   without new requests to `/api/todos/work` or `/api/todos/personal`.

Data stays in the same browser profile and origin (scheme, host, and port).
Clearing site data deletes the local todos and makes the mock lists fetch again.
