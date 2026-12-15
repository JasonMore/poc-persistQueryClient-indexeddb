import { http, HttpResponse } from 'msw'
import { setupWorker } from 'msw/browser'

const worker = setupWorker(
  http.get('/api/todos/work', () => HttpResponse.json(['Review the release notes'])),
  http.get('/api/todos/personal', () => HttpResponse.json(['Water the plants'])),
)
let ready

export function startMockWorker() {
  return ready ??= worker.start({
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
  })
}
