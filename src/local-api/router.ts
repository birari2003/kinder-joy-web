/**
 * Minimal in-browser router. Runs the API route handlers directly in the page,
 * so the app is fully static and needs no backend server.
 */
export interface Request {
  headers: Record<string, string | undefined>;
  params: Record<string, string>;
  query: Record<string, string | undefined>;
  // Bodies are validated by each handler (zod), as with a real HTTP request.
  body: any;
}

export interface Response {
  status(code: number): Response;
  json(payload: unknown): void;
}

export interface LocalResult {
  status: number;
  payload: unknown;
}

type Handler = (req: Request, res: Response) => void;
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

function matchPath(pattern: string, path: string): Record<string, string> | null {
  const expected = pattern.split('/');
  const actual = path.split('/');
  if (expected.length !== actual.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < expected.length; i++) {
    if (expected[i].startsWith(':')) {
      if (!actual[i]) return null;
      params[expected[i].slice(1)] = decodeURIComponent(actual[i]);
    } else if (expected[i] !== actual[i]) {
      return null;
    }
  }
  return params;
}

export class LocalRouter {
  private routes: { method: Method; pattern: string; handler: Handler }[] = [];

  private add(method: Method, pattern: string, handler: Handler): void {
    this.routes.push({ method, pattern, handler });
  }

  get(pattern: string, handler: Handler): void {
    this.add('GET', pattern, handler);
  }
  post(pattern: string, handler: Handler): void {
    this.add('POST', pattern, handler);
  }
  put(pattern: string, handler: Handler): void {
    this.add('PUT', pattern, handler);
  }
  patch(pattern: string, handler: Handler): void {
    this.add('PATCH', pattern, handler);
  }

  handle(
    method: string,
    url: string,
    headers: Record<string, string>,
    rawBody?: string
  ): LocalResult {
    const { pathname, searchParams } = new URL(url, 'http://local');
    const result: LocalResult = { status: 200, payload: undefined };
    const res: Response = {
      status(code) {
        result.status = code;
        return res;
      },
      json(payload) {
        // Copy, so the UI never holds live references into the store.
        result.payload = JSON.parse(JSON.stringify(payload));
      },
    };

    try {
      for (const route of this.routes) {
        if (route.method !== method.toUpperCase()) continue;
        const params = matchPath(route.pattern, pathname);
        if (!params) continue;
        route.handler(
          {
            headers,
            params,
            query: Object.fromEntries(searchParams),
            body: rawBody ? JSON.parse(rawBody) : {},
          },
          res
        );
        return result;
      }
      res.status(404).json({
        success: false,
        message: `No route for ${method} ${pathname}`,
        error: { code: 'NOT_FOUND' },
      });
    } catch (err) {
      res.status(500).json({
        success: false,
        message: err instanceof Error ? err.message : 'Unexpected error',
        error: { code: 'INTERNAL_ERROR' },
      });
    }
    return result;
  }
}
