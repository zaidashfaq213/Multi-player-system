import { API_BASE_PATH } from '@/shared/constants';

export const dynamic = 'force-dynamic';

/** Swagger UI (R01.6). Assets come from a pinned CDN build; the spec is served by this API. */
export function GET() {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Club League API — Docs</title>
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui.min.css">
<style>body{margin:0;background:#0f1216}.swagger-ui .topbar{display:none}</style></head>
<body><div id="swagger-ui"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui-bundle.min.js" crossorigin></script>
<script>window.ui=SwaggerUIBundle({url:'${API_BASE_PATH}/openapi.json',dom_id:'#swagger-ui',deepLinking:true,persistAuthorization:true,withCredentials:true,syntaxHighlight:{theme:'obsidian'}});</script>
</body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
}
