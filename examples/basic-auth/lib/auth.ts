import type { Context, Next } from 'hono';

const expectedToken = () => process.env.EXAMPLE_TOKEN ?? 'letmein';

/**
 * Bearer-token guard for agent and workflow routes. Studio callers pass the
 * token with: npx flue-studio --header "Authorization: Bearer letmein"
 */
export async function requireBearer(c: Context, next: Next) {
  const header = c.req.header('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match || match[1] !== expectedToken()) {
    return c.json(
      { error: 'Unauthorized. Run studio with --header "Authorization: Bearer <EXAMPLE_TOKEN>" (default: letmein).' },
      401,
    );
  }
  await next();
}
