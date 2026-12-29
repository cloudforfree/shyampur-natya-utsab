// A one-time address for uploading one file straight to S3 (AWS Signature Version 4, "presigned URL").
// The type and the exact size are part of the signature, so the address is good for nothing else.
import { createHash, createHmac } from 'node:crypto';

const hash = (v) => createHash('sha256').update(v).digest('hex');
const hmac = (key, v) => createHmac('sha256', key).update(v).digest();
const enc = (v) => encodeURIComponent(v).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export const presignPut = ({ bucket, region, key, type, size, credentials, seconds = 3600, at = new Date() }) => {
  const host = `${bucket}.s3.${region}.amazonaws.com`; const time = at.toISOString().replace(/[-:]|\.\d{3}/g, ''); const day = time.slice(0, 8); const scope = `${day}/${region}/s3/aws4_request`;
  const headers = { 'content-length': String(size), 'content-type': type, host }; const names = Object.keys(headers).join(';'); const path = `/${key.split('/').map(enc).join('/')}`;
  const query = Object.entries({ 'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Content-Sha256': 'UNSIGNED-PAYLOAD', 'X-Amz-Credential': `${credentials.accessKeyId}/${scope}`, 'X-Amz-Date': time, 'X-Amz-Expires': String(seconds),
    ...(credentials.sessionToken && { 'X-Amz-Security-Token': credentials.sessionToken }), 'X-Amz-SignedHeaders': names }).map(([k, v]) => `${enc(k)}=${enc(v)}`).sort().join('&');
  const ask = ['PUT', path, query, ...Object.entries(headers).map(([k, v]) => `${k}:${v}`), '', names, 'UNSIGNED-PAYLOAD'].join('\n');
  const secret = [day, region, 's3', 'aws4_request'].reduce(hmac, `AWS4${credentials.secretAccessKey}`);
  return `https://${host}${path}?${query}&X-Amz-Signature=${hmac(secret, ['AWS4-HMAC-SHA256', time, scope, hash(ask)].join('\n')).toString('hex')}`;
};
