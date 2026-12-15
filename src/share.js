// Share links carry the whole configuration, so there is no backend at all.
// The config is JSON -> deflate-raw (CompressionStream) -> base64url, in the #hash
// so the server never sees it and the link works from any static host.

function toBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function deflate(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return await new Response(stream).text();
}

const canCompress = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

export async function encodeConfig(config) {
  const json = JSON.stringify(config);
  if (!canCompress) return 'j' + toBase64Url(new TextEncoder().encode(json));
  return 'z' + toBase64Url(await deflate(json));
}

export async function decodeConfig(token) {
  if (!token) return null;
  try {
    const kind = token[0];
    const payload = fromBase64Url(token.slice(1));
    let json;
    if (kind === 'z') {
      if (!canCompress) return null;
      json = await inflate(payload);
    } else if (kind === 'j') {
      json = new TextDecoder().decode(payload);
    } else {
      return null;
    }
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export async function buildShareUrl(config) {
  const token = await encodeConfig(config);
  const url = new URL(location.href);
  url.hash = `t=${token}`;
  return url.toString();
}

export async function readConfigFromLocation() {
  const hash = location.hash.replace(/^#/, '');
  const params = new URLSearchParams(hash);
  const token = params.get('t');
  if (!token) return null;
  return await decodeConfig(token);
}
