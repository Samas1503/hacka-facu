import { createFromRoot } from 'codama';
import { rootNodeFromAnchor } from '@codama/nodes-from-anchor';
import { renderVisitor } from '@codama/renderers-js';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageFolder = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(packageFolder, '..', '..');
const sourceIdl = join(repoRoot, 'contracts', 'target', 'idl', 'consortium_builder.json');
const packagedIdl = join(packageFolder, 'idl', 'consortium_builder.json');
mkdirSync(join(packageFolder, 'idl'), { recursive: true });
copyFileSync(sourceIdl, packagedIdl);

const anchorIdl = JSON.parse(readFileSync(packagedIdl, 'utf-8'));
const codama = createFromRoot(rootNodeFromAnchor(anchorIdl));
await codama.accept(renderVisitor(packageFolder, { syncPackageJson: false }));
console.log('Generated Codama client in src/generated');
