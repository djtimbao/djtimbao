// Ruta: functions/api/auth/google-callback.js
// ¿Qué es?: Endpoint de autenticación que recibe el retorno de Google en modo redirección.
// Responsabilidades:
// 1. Recibir el POST de Google Identity Services en modo ux_mode: 'redirect'.
// 2. Validar CSRF (cookie g_csrf_token o cabecera Origin para Safari ITP) y verificar el JWT + Client ID (aud).
// 3. Guardar el token en sessionStorage segun el modulo de origen y redirigir con location.replace sin exponer el JWT en URL.

const FALLBACK_CLIENT_ID = '274539249936-hi50mbgmp0a20ldrp0thfvj96o8ulm93.apps.googleusercontent.com';

const SECURITY_HEADERS = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'Pragma': 'no-cache',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff'
};

function getCookieValue(cookieHeader, name) {
    if (!cookieHeader) return '';
    const cookies = cookieHeader.split(';');
    for (const part of cookies) {
        const [k, ...rest] = part.trim().split('=');
        if (k === name) {
            return decodeURIComponent(rest.join('=') || '');
        }
    }
    return '';
}

function renderErrorPage(message, status = 400) {
    const safeMsg = String(message || 'No se pudo completar el inicio de sesion.')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Error de acceso | DJ Timbao</title>
    <meta name="color-scheme" content="dark only">
    <style>
        body {
            margin: 0;
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            background: #09090b;
            color: #e4e4e7;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            padding: 24px;
            text-align: center;
        }
        .card {
            max-width: 360px;
            width: 100%;
            background: #18181b;
            border: 1px solid #27272a;
            border-radius: 16px;
            padding: 28px 24px;
        }
        h1 { font-size: 16px; text-transform: uppercase; letter-spacing: 0.06em; color: #e3bb3e; margin: 0 0 10px; }
        p { font-size: 13px; color: #a1a1aa; line-height: 1.5; margin: 0 0 20px; }
        a {
            display: inline-block;
            background: #e3bb3e;
            color: #09090b;
            text-decoration: none;
            font-weight: 800;
            font-size: 12px;
            text-transform: uppercase;
            letter-spacing: 0.06em;
            padding: 12px 20px;
            border-radius: 10px;
        }
    </style>
</head>
<body>
    <div class="card">
        <h1>Error al iniciar sesion</h1>
        <p>${safeMsg}</p>
        <a id="retry-link" href="/top100">Volver e intentar de nuevo</a>
    </div>
    <script>
        (function () {
            var ALLOWED_PATHS = ['/top100', '/top100.html', '/pedidos', '/pedidos.html', '/admin', '/admin.html', '/'];
            var rawReturn = '';
            try { rawReturn = sessionStorage.getItem('djtimbao_auth_return') || ''; } catch (e) {}
            try { if (!rawReturn) rawReturn = localStorage.getItem('djtimbao_auth_return') || ''; } catch (e) {}
            if (rawReturn && rawReturn.charAt(0) === '/' && rawReturn.charAt(1) !== '/') {
                var pathOnly = rawReturn.split('?')[0].split('#')[0];
                if (ALLOWED_PATHS.indexOf(pathOnly) !== -1) {
                    var link = document.getElementById('retry-link');
                    if (link) link.href = rawReturn;
                }
            }
        })();
    </script>
</body>
</html>`;

    return new Response(html, { status, headers: SECURITY_HEADERS });
}

export async function onRequestGet(context) {
    const url = new URL(context.request.url);
    return Response.redirect(`${url.origin}/`, 302);
}

export async function onRequestPost(context) {
    try {
        const { request, env } = context;
        const bodyText = await request.text();
        const params = new URLSearchParams(bodyText);

        const credential = (params.get('credential') || '').trim();
        const bodyCsrf = (params.get('g_csrf_token') || '').trim();
        const cookieCsrf = getCookieValue(request.headers.get('Cookie'), 'g_csrf_token');
        const origin = (request.headers.get('Origin') || '').trim();

        if (!credential || !bodyCsrf) {
            return renderErrorPage('Google no devolvio credenciales completas. Intenta iniciar sesion nuevamente.', 400);
        }

        // Validacion CSRF: si la cookie llega, debe coincidir exactamente;
        // si Safari ITP/modo privado la omitio en el POST cross-site, validamos Origin oficial de Google.
        if (cookieCsrf) {
            if (cookieCsrf !== bodyCsrf) {
                return renderErrorPage('La verificacion de seguridad (CSRF) no coincide. Intenta nuevamente.', 400);
            }
        } else if (origin !== 'https://accounts.google.com') {
            return renderErrorPage('Origen de autenticacion no verificado.', 403);
        }

        // Verificacion real del ID Token contra Google y validacion de Client ID (aud)
        const googleRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
        if (!googleRes.ok) {
            return renderErrorPage('Google rechazo el token de acceso. Intenta iniciar sesion nuevamente.', 401);
        }

        const payload = await googleRes.json();
        const expectedClientId = env.GOOGLE_CLIENT_ID || FALLBACK_CLIENT_ID;
        if (!payload || payload.aud !== expectedClientId) {
            return renderErrorPage('El token no pertenece a esta aplicacion.', 401);
        }

        const safeTokenJson = JSON.stringify(credential).replace(/</g, '\\u003c');

        const bridgeHtml = `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Iniciando sesion... | DJ Timbao</title>
    <meta name="color-scheme" content="dark only">
    <style>
        body {
            margin: 0;
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            background: #09090b;
            color: #e4e4e7;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            text-align: center;
            padding: 24px;
        }
        .spinner {
            width: 28px;
            height: 28px;
            margin: 0 auto 14px;
            border: 3px solid #e3bb3e;
            border-top-color: transparent;
            border-radius: 9999px;
            animation: spin 0.8s linear infinite;
        }
        p { font-size: 13px; color: #a1a1aa; margin: 0; }
        @keyframes spin { to { transform: rotate(360deg); } }
    </style>
</head>
<body>
    <div>
        <div class="spinner"></div>
        <p>Completando inicio de sesion...</p>
    </div>
    <script>
        (function () {
            var token = ${safeTokenJson};
            var ALLOWED_PATHS = ['/top100', '/top100.html', '/pedidos', '/pedidos.html', '/admin', '/admin.html', '/'];
            var rawReturn = '';
            var rawKey = '';

            try {
                rawReturn = sessionStorage.getItem('djtimbao_auth_return') || '';
                rawKey = sessionStorage.getItem('djtimbao_auth_storage_key') || '';
                sessionStorage.removeItem('djtimbao_auth_return');
                sessionStorage.removeItem('djtimbao_auth_storage_key');
            } catch (e) {}

            try {
                if (!rawReturn) rawReturn = localStorage.getItem('djtimbao_auth_return') || '';
                if (!rawKey) rawKey = localStorage.getItem('djtimbao_auth_storage_key') || '';
                localStorage.removeItem('djtimbao_auth_return');
                localStorage.removeItem('djtimbao_auth_storage_key');
            } catch (e) {}

            var safeReturn = '/top100';
            if (rawReturn && rawReturn.charAt(0) === '/' && rawReturn.charAt(1) !== '/') {
                var pathOnly = rawReturn.split('?')[0].split('#')[0];
                if (ALLOWED_PATHS.indexOf(pathOnly) !== -1) {
                    safeReturn = rawReturn;
                }
            }

            var targetKey = (rawKey === 'djtimbao_admin_jwt' || safeReturn.indexOf('/admin') === 0)
                ? 'djtimbao_admin_jwt'
                : 'djtimbao_jwt';

            try {
                sessionStorage.setItem(targetKey, token);
            } catch (e) {}

            window.location.replace(safeReturn);
        })();
    </script>
</body>
</html>`;

        return new Response(bridgeHtml, { status: 200, headers: SECURITY_HEADERS });
    } catch (error) {
        console.error('[GOOGLE CALLBACK] Error procesando login:', error.message);
        return renderErrorPage('Ocurrio un error inesperado al iniciar sesion. Intenta nuevamente.', 500);
    }
}