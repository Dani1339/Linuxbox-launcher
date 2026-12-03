import { createHash } from 'node:crypto';

const CROCKFORD_ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz';

export interface AppxIdentity {
  name: string;
  publisher: string;
  version: string;
  architecture: string;
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function attribute(tag: string, name: string): string | undefined {
  const match = new RegExp(
    `\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`,
    'i'
  ).exec(tag);
  const value = match?.[1] ?? match?.[2];
  return value ? decodeXmlEntities(value).trim() : undefined;
}

/** Parse the package identity from an AppxManifest or MicrosoftGame.Config. */
export function parseAppxIdentity(xml: string): AppxIdentity | undefined {
  const tag = /<Identity\b[^>]*>/i.exec(xml)?.[0];
  if (!tag) {
    return undefined;
  }
  const name = attribute(tag, 'Name');
  const publisher = attribute(tag, 'Publisher');
  const version = attribute(tag, 'Version');
  if (!name || !publisher || !version) {
    return undefined;
  }
  return {
    name,
    publisher,
    version,
    architecture: attribute(tag, 'ProcessorArchitecture') ?? 'x64'
  };
}

function base32Crockford(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += CROCKFORD_ALPHABET[(value >> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += CROCKFORD_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

/**
 * Windows package family publisher id: Crockford base32 of the first 8 bytes
 * of SHA-256 over the publisher string encoded as UTF-16LE.
 */
export function appxPublisherId(publisher: string): string {
  const digest = createHash('sha256')
    .update(publisher, 'utf16le')
    .digest();
  return base32Crockford(digest.subarray(0, 8));
}

export function appxPackageFamilyName(identity: AppxIdentity): string {
  return `${identity.name}_${appxPublisherId(identity.publisher)}`;
}

export function appxPackageFullName(identity: AppxIdentity): string {
  return `${identity.name}_${identity.version}_${identity.architecture}__${appxPublisherId(
    identity.publisher
  )}`;
}
