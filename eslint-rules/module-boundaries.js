// Code in packages/core/src/<module>/ may reach another module only through <module>/index.ts
// (FE-5 rule 1, ADR 0002). Top-level files in core/src (config.ts, errors.ts) are shared by all.
import path from 'node:path';

const CORE_SRC = `${path.sep}packages${path.sep}core${path.sep}src${path.sep}`;
const INDEX = new Set(['index', 'index.js', 'index.ts']);

/** Returns [module, rest] for a path inside core/src, or undefined. */
function locate(file) {
  const at = file.indexOf(CORE_SRC);
  if (at === -1) return undefined;
  const [module, ...rest] = file.slice(at + CORE_SRC.length).split(path.sep);
  return rest.length ? [module, rest.join('/')] : undefined;
}

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    messages: {
      deep: "Import module '{{module}}' through its index.ts, not '{{source}}'.",
    },
    schema: [],
  },
  create(context) {
    const from = locate(context.filename);
    if (!from) return {};
    const check = (node) => {
      const source = node.source?.value;
      if (typeof source !== 'string' || !source.startsWith('.')) return;
      const to = locate(path.resolve(path.dirname(context.filename), source));
      if (to && to[0] !== from[0] && !INDEX.has(to[1])) {
        context.report({ node: node.source, messageId: 'deep', data: { module: to[0], source } });
      }
    };
    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
    };
  },
};
