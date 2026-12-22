// Cloudflare Worker entry point: answers /api/* and leaves everything else to the static site in dist.
import { onRequestPost as scanLabel } from '../functions/api/scan-label.js'

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/api/scan-label') {
      if (request.method === 'POST') return scanLabel({ request, env })
      return Response.json({ error: 'Method not allowed.' }, { status: 405, headers: { Allow: 'POST' } })
    }
    return Response.json({ error: 'Not found.' }, { status: 404 })
  },
}
