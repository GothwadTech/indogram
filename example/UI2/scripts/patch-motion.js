import fs from 'fs';
import path from 'path';

/**
 * Universal patcher for motion-dom and motion.
 * Safely guards against undefined props/options/context access without creating syntax errors or duplicate nesting.
 */

function patchFile(filePath) {
  try {
    let content = fs.readFileSync(filePath, 'utf8');
    const original = content;

    // Guard VisualElement resolveVariantFromProps line: resolveVariantFromProps(this.props, initial, this.presenceContext?.custom)
    if (content.includes('this.presenceContext.custom') && !content.includes('this.presenceContext ? this.presenceContext.custom : undefined')) {
      content = content.replace(/this\.presenceContext\.custom/g, '(this.presenceContext ? this.presenceContext.custom : undefined)');
    }

    if (content.includes('options.custom') && !content.includes('options?.custom')) {
      content = content.replace(/options\.custom/g, 'options?.custom');
    }

    if (content.includes('const props = visualElement.getProps();')) {
      content = content.replace(
        'const props = visualElement.getProps();',
        'const props = visualElement?.getProps ? visualElement.getProps() : {};'
      );
    }

    if (content !== original) {
      fs.writeFileSync(filePath, content, 'utf8');
      console.log(`[patch-motion] Patched: ${path.relative(process.cwd(), filePath)}`);
    }
  } catch (err) {
    // Ignore read errors
  }
}

function walkDir(dir) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDir(fullPath);
    } else if (entry.isFile() && /\.(mjs|js|cjs)$/.test(entry.name)) {
      patchFile(fullPath);
    }
  }
}

console.log('[patch-motion] Scanning motion packages...');
const root = process.cwd();
const dirsToScan = [
  path.join(root, 'node_modules/motion-dom'),
  path.join(root, 'node_modules/motion'),
];

for (const d of dirsToScan) {
  walkDir(d);
}

console.log('[patch-motion] Motion packages checked.');
