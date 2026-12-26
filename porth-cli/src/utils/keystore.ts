import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import forge from 'node-forge';

export interface KeystoreInfo {
  privateKey: forge.pki.rsa.PrivateKey;
  certificate: forge.pki.Certificate;
}

const KEYSTORE_ALIAS = 'porth';

function generate(): KeystoreInfo {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = `${Date.now()}`;
  cert.validity.notBefore = new Date();
  cert.validity.notAfter = new Date(Date.now() + 25 * 365 * 24 * 60 * 60 * 1000);

  const attributes = [
    { name: 'commonName', value: 'Porth App' },
    { name: 'organizationName', value: 'Porth' },
    { shortName: 'C', value: 'US' },
  ];
  cert.setSubject(attributes);
  cert.setIssuer(attributes);
  cert.sign(keys.privateKey, forge.md.sha256.create());

  return { privateKey: keys.privateKey, certificate: cert };
}

function protect({ privateKey, certificate }: KeystoreInfo, password: string): Buffer {
  const p12 = forge.pkcs12.toPkcs12Asn1(privateKey, [certificate], password, {
    friendlyName: KEYSTORE_ALIAS, algorithm: 'aes256', count: 100000,
  });
  return Buffer.from(forge.asn1.toDer(p12).getBytes(), 'binary');
}

function parseKeystore(keystoreBuffer: Buffer): KeystoreInfo {
  const p12Der = forge.util.createBuffer(keystoreBuffer.toString('binary'));
  const p12Asn1 = forge.asn1.fromDer(p12Der);
  const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, '');

  const keyBags = p12.getBags({
    bagType: forge.pki.oids.pkcs8ShroudedKeyBag,
    friendlyName: KEYSTORE_ALIAS,
  }).friendlyName;
  const certBags = p12.getBags({
    bagType: forge.pki.oids.certBag,
    friendlyName: KEYSTORE_ALIAS,
  }).friendlyName;

  const privateKey = keyBags?.[0]?.key;
  const certificate = certBags?.[0]?.cert;
  const count = p12.safeContents.reduce((total, entry) => total + entry.safeBags.length, 0);
  if (count !== 2 || !privateKey || !certificate) {
    throw new Error('Invalid keystore: missing key or certificate');
  }
  return { privateKey, certificate };
}

export interface Signing {
  filename: string;
  alias: string;
  storePassword: string;
  keyPassword: string;
  data: string;
}

function passwordFile(bytes: Buffer) {
  const fingerprint = createHash('sha256').update(bytes).digest('hex');
  return path.join(homedir(), '.porth', 'signing', fingerprint + '.pass');
}

async function managedKey(file: string, existing?: Buffer) {
  const credentials = existing ? parseKeystore(existing) : generate();
  const password = randomBytes(32).toString('hex');
  const bytes = protect(credentials, password);
  const secret = passwordFile(bytes);
  await fs.ensureDir(path.dirname(secret), { mode: 0o700 });
  await fs.writeFile(secret, password, { mode: 0o600, flag: 'wx' });
  const temporary = file + '.' + randomUUID();
  try {
    await fs.writeFile(temporary, bytes, { mode: 0o600, flag: 'wx' });
    if (existing) await fs.rename(temporary, file);
    else await fs.link(temporary, file);
  } finally {
    await fs.remove(temporary);
  }
  console.log('Back up the signing key and its password separately:', file, secret);
  return { password, bytes };
}

export async function resolveSigning(cwd: string, config: { keystorePath: string; keystoreAlias?: string }): Promise<Signing> {
  const file = path.resolve(cwd, config.keystorePath);
  const filename = 'release' + path.extname(file).toLowerCase();
  if (!/^release\.(p12|pfx|jks)$/.test(filename)) throw new Error('Use a PKCS12 or JKS keystore.');
  const alias = config.keystoreAlias ?? KEYSTORE_ALIAS;
  const managed = file === path.join(cwd, '.porth', 'keystore', 'release.p12') && alias === KEYSTORE_ALIAS;
  let password = process.env.PORTH_STORE_PASSWORD;
  let bytes: Buffer;
  if (await fs.pathExists(file)) {
    bytes = await fs.readFile(file);
    if (managed) {
      await fs.chmod(file, 0o600);
      const secret = passwordFile(bytes);
      if (!password && await fs.pathExists(secret)) password = await fs.readFile(secret, 'utf8');
      if (!password) {
        // Only upgrade the old passwordless Porth format after parsing it.
        try { ({ bytes, password } = await managedKey(file, bytes)); }
        catch { throw new Error('Cannot unlock signing key. Restore ' + secret + ' or set PORTH_STORE_PASSWORD.'); }
      }
    }
  } else {
    if (!managed) throw new Error('Configured keystore not found: ' + file);
    await fs.ensureDir(path.dirname(file), { mode: 0o700 });
    ({ bytes, password } = await managedKey(file));
  }
  const keyPassword = process.env.PORTH_KEY_PASSWORD ?? password;
  if (!password || !keyPassword || /[\r\n]/.test(password + keyPassword)) {
    throw new Error('Provide a single-line PORTH_STORE_PASSWORD and optional PORTH_KEY_PASSWORD.');
  }
  return { filename, alias, storePassword: password, keyPassword, data: bytes.toString('base64') };
}
