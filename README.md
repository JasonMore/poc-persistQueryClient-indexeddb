# IndexedDB todo prototype

A small React app that adds, completes, and deletes todos. It uses
[TanStack Query persistence](https://tanstack.com/query/latest/docs/framework/react/plugins/persistQueryClient)
to save the query cache in IndexedDB. There is no backend.

## Run locally

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:4179/](http://127.0.0.1:4179/). Add a todo, then reload
the page to see it restore. Data stays in the same browser profile and origin
(scheme, host, and port). Clearing site data deletes the todos.
