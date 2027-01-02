/**
 * Builds the extension, checks the result and writes a reproducible ZIP with its checksum to
 * `.output/release`. It never uploads or publishes anything.
 *
 *   npm run package -- --guest                           for everyone; no sign-in, needs no service
 *   npm run package                                      for development; talks to localhost
 *   WXT_API_URL=https://… npm run package -- --store     for the Chrome Web Store, with sign-in
 *
 * A store build for a name that cannot be public, such as lens.example, is called a rehearsal.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import { build } from 'wxt';

const GUEST = process.argv.includes('--guest');
/** Both kinds can be uploaded to the store. */
const STORE = GUEST || process.argv.includes('--store');
const KIND = GUEST ? 'guest' : STORE ? 'store' : 'local';
if (GUEST) process.env.WXT_API_URL = '';
const RELEASE = '.output/release';
const NOTICES = 'public/THIRD_PARTY_NOTICES.txt';
/** Loaded by every page, so growth here is felt. Raise it knowingly. */
const MAX_BYTES = 700_000;
const PERMISSIONS = [
  ...(GUEST ? [] : ['identity']),
  'storage',
  'sidePanel',
  'alarms',
];
const HOSTS = ['https://github.com/*'];

const problems: string[] = [];
const check = (ok: boolean, problem: string) => {
  if (!ok) problems.push(problem);
};
const read = async (file: string) =>
  JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>;

const service = process.env.WXT_API_URL ?? 'http://localhost:8321';
if (STORE && !GUEST && !service.startsWith('https://')) {
  console.error(
    'A store package needs WXT_API_URL set to the public https:// address of the sign-in service.',
  );
  process.exit(1);
}
// These names never exist on the public internet, so such a package can only be a rehearsal.
const REHEARSAL =
  !GUEST &&
  /(?:^|\.)(?:example|test|invalid|localhost|local|internal|example\.(?:com|net|org))$|^[\d.]+$|^\[/.test(
    new URL(service).hostname,
  );
// The store refuses a manifest with a key and gives the extension its own ID.
if (STORE) process.env.LENS_STORE = '1';

/** Styles and fonts do not appear as modules. */
const packages = new Set(['@fontsource-variable/figtree', 'tailwindcss']);
await build({
  ...(STORE && { outDir: `.output/${KIND}` }),
  hooks: {
    'vite:build:extendConfig': (_, config) => {
      config.plugins ??= [];
      config.plugins.push({
        name: 'list-packages',
        generateBundle(_, bundle) {
          for (const item of Object.values(bundle)) {
            if (item.type !== 'chunk') continue;
            for (const id of Object.keys(item.modules)) {
              const name = /.*\/node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(
                id.replaceAll('\\', '/'),
              )?.[1];
              if (name) packages.add(name);
            }
          }
        },
      });
    },
  },
});
const folder = STORE ? `.output/${KIND}/chrome-mv3` : '.output/chrome-mv3';

const notices = await makeNotices([...packages].sort());
if ((await readFile(NOTICES, 'utf8').catch(() => '')) !== notices) {
  await writeFile(NOTICES, notices);
  problems.push(
    `${NOTICES} was out of date and has been rewritten. Run again.`,
  );
}

const files = (await readdir(folder, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) =>
    path
      .relative(folder, path.join(entry.parentPath, entry.name))
      .replaceAll('\\', '/'),
  )
  .sort();
const contents = new Map<string, Buffer>();
for (const file of files)
  contents.set(file, await readFile(path.join(folder, file)));

const { version } = await read('package.json');
const manifest = await read(path.join(folder, 'manifest.json'));
check(manifest.version === version, 'The manifest has another version.');
check(manifest.manifest_version === 3, 'The manifest is not version 3.');
check(
  JSON.stringify([
    manifest.permissions,
    manifest.host_permissions,
    manifest.optional_permissions,
  ]) === JSON.stringify([PERMISSIONS, HOSTS, ['notifications']]),
  'The permissions differ from the documented ones.',
);
for (const key of [
  'optional_host_permissions',
  'content_scripts',
  'externally_connectable',
  'web_accessible_resources',
  'update_url',
])
  check(manifest[key] === undefined, `The manifest has ${key}.`);
check(
  STORE === (manifest.key === undefined),
  'Only a store package may omit the key.',
);
const policy = JSON.stringify(manifest.content_security_policy);
check(
  policy.includes("script-src 'self';"),
  'Scripts may load from elsewhere.',
);
check(
  policy.includes(
    GUEST
      ? 'connect-src https://api.github.com;'
      : `connect-src ${new URL(service).origin} https://api.github.com;`,
  ),
  'The policy allows other addresses than GitHub and the service.',
);
check(!/unsafe|localhost(?!:8321)/.test(policy), 'The policy is too loose.');
if (STORE) check(!policy.includes('localhost'), 'The policy names localhost.');

let size = 0;
for (const [file, content] of contents) {
  size += content.length;
  check(
    /\.(?:js|css|html|json|png|woff2|txt)$/.test(file),
    `Unexpected file: ${file}`,
  );
  if (!/\.(?:js|html|json)$/.test(file)) continue;
  const text = content.toString('utf8');
  check(!/<script[^>]+src="https?:/.test(text), `Remote script in ${file}`);
  check(!/\beval\(|new Function\(/.test(text), `Runs text as code: ${file}`);
  check(!/sourceMappingURL/.test(text), `Source map in ${file}`);
  check(
    !/gh[pousr]_[A-Za-z0-9]{20}|github_pat_|sk-ant-|PRIVATE KEY|client_secret/.test(
      text,
    ),
    `Something like a secret in ${file}`,
  );
  if (GUEST)
    check(!text.includes('Connect GitHub'), `Sign-in is offered in ${file}`);
  if (file !== 'manifest.json' && STORE)
    check(!text.includes('localhost:'), `localhost in ${file}`);
}
check(size <= MAX_BYTES, `The build has ${String(size)} bytes.`);

if (problems.length > 0) {
  console.error(problems.map((problem) => `FAIL ${problem}`).join('\n'));
  process.exit(1);
}

const zip = makeZip(contents);
const name = `opensource-lens-${String(version)}-${REHEARSAL && STORE ? 'rehearsal' : KIND}.zip`;
const sum = createHash('sha256').update(zip).digest('hex');
await rm(path.join(RELEASE, name), { force: true });
await mkdir(RELEASE, { recursive: true });
await writeFile(path.join(RELEASE, name), zip);
await writeFile(path.join(RELEASE, `${name}.sha256`), `${sum}  ${name}\n`);
console.log(
  `\n${name}: ${String(files.length)} files, ${String(size)} bytes, ${String(zip.length)} zipped\nsha256 ${sum}\nAll checks passed. Nothing was published.${STORE && REHEARSAL ? `\nREHEARSAL ONLY: ${service} is not a public address. Do not upload this file.` : ''}`,
);

/** The license of every package whose code is in the build, as its authors ask. */
async function makeNotices(names: string[]) {
  const parts = await Promise.all(
    names.map(async (name) => {
      const root = path.join('node_modules', name);
      const about = await read(path.join(root, 'package.json'));
      const file = (await readdir(root)).find((f) => /^licen[sc]e/i.test(f));
      const text = file
        ? (await readFile(path.join(root, file), 'utf8'))
            .replaceAll('\r\n', '\n')
            .trim()
        : null;
      return `${name} ${String(about.version)}\nLicense: ${String(about.license)}\n\n${text ?? 'The package has no license file. Its license is named above.'}\n`;
    }),
  );
  return `OpenSource Lens includes the work below.\nThis file is written by scripts/package.ts.\n\n${parts.join(`\n${'-'.repeat(72)}\n\n`)}`;
}

/** Fixed dates and order, so the same source always gives the same file. */
function makeZip(entries: Map<string, Buffer>) {
  const DATE = 0x5c21; // 2026-01-01
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [file, content] of entries) {
    const name = Buffer.from(file);
    const data = deflateRawSync(content, { level: 9 });
    // Fields shared by both headers: version, UTF-8 flag, deflate, time, date, checksum, sizes, name.
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0);
    shared.writeUInt16LE(0x0800, 2);
    shared.writeUInt16LE(8, 4);
    shared.writeUInt16LE(DATE, 8);
    shared.writeUInt32LE(crc32(content), 10);
    shared.writeUInt32LE(data.length, 14);
    shared.writeUInt32LE(content.length, 18);
    shared.writeUInt16LE(name.length, 22);
    const head = Buffer.concat([Buffer.from('PK\x03\x04'), shared, name]);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    central.push(
      Buffer.concat([
        Buffer.from('PK\x01\x02'),
        Buffer.from([20, 0]),
        shared,
        tail,
        name,
      ]),
    );
    local.push(head, data);
    offset += head.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(entries.size, 8);
  end.writeUInt16LE(entries.size, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}
