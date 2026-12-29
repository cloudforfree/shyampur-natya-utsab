// Checks a Cognito ID token: signature, issuer, app, expiry. No outside library needed.
import { createPublicKey, verify } from 'node:crypto';
const part = (s) => JSON.parse(Buffer.from(s, 'base64url').toString());

export const cognitoAuth = ({ region, poolId, clientId, fetchKeys, now = Date.now }) => {
  const issuer = `https://cognito-idp.${region}.amazonaws.com/${poolId}`;
  const load = fetchKeys ?? (async () => (await (await fetch(`${issuer}/.well-known/jwks.json`)).json()).keys);
  let keys = null; let loaded = 0;
  const find = async (kid) => {
    if (!keys?.some((k) => k.kid === kid) && now() - loaded > 60_000) { keys = await load(); loaded = now(); }
    return keys?.find((k) => k.kid === kid);
  };
  return async (header) => {
    const [h, p, s, extra] = String(header ?? '').replace(/^Bearer /, '').split('.');
    if (!h || !p || !s || extra !== undefined) return null;
    try {
      const head = part(h); if (head.alg !== 'RS256') return null;
      const jwk = await find(head.kid); if (!jwk) return null;
      if (!verify('RSA-SHA256', Buffer.from(`${h}.${p}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(s, 'base64url'))) return null;
      const c = part(p);
      if (c.iss !== issuer || c.aud !== clientId || c.token_use !== 'id' || !(c.exp * 1000 > now())) return null;
      const groups = c['cognito:groups'] ?? [];
      return { id: c.sub, name: String(c.name ?? '').slice(0, 80), email: c.email, admin: groups.includes('admin') || groups.includes('superadmin'), superadmin: groups.includes('superadmin') };
    } catch { return null; }
  };
};
