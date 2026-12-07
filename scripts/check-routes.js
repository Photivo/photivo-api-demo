import { pathToFileURL } from 'node:url';

import { OPERATIONS } from '../server/photivo/operations.js';
import { REQUESTED } from '../server/photivo/scopes.js';

function declaredScopes(document) {
  const scheme = document?.components?.securitySchemes?.oauth2;
  return Object.keys(scheme?.flows?.authorizationCode?.scopes || {});
}

function operationScopes(operation) {
  return (operation?.security || []).flatMap((entry) => entry.oauth2 || []);
}

// Returns a list of human-readable problems. An empty list means the document
// has every method + path this demo calls and every scope it requests.
export function checkDocument(document, operations = OPERATIONS, requested = REQUESTED) {
  const problems = [];
  const paths = document?.paths || {};

  for (const { method, path, scope } of operations) {
    const label = `${method.toUpperCase()} ${path}`;
    const item = paths[path];

    if (!item) {
      problems.push(`missing path for ${label}`);
      continue;
    }

    const operation = item[method];

    if (!operation) {
      problems.push(`missing method for ${label}`);
      continue;
    }

    if (scope && !operationScopes(operation).includes(scope)) {
      problems.push(`${label} does not require scope ${scope}`);
    }
  }

  const declared = new Set(declaredScopes(document));

  for (const scope of requested) {
    if (!declared.has(scope)) {
      problems.push(`scope ${scope} is not declared in the oauth2 security scheme`);
    }
  }

  return problems;
}

async function main() {
  const base = String(process.env.PHOTIVO_API_BASE_URL || 'https://app.photivo.com/api/v1')
    .trim()
    .replace(/\/$/, '');

  let response;

  try {
    response = await fetch(`${base}/openapi.json`);
  } catch (err) {
    console.error(`Could not fetch ${base}/openapi.json. ${err.message}`);
    process.exit(1);
  }

  if (!response.ok) {
    console.error(`OpenAPI request failed with ${response.status}.`);
    process.exit(1);
  }

  const document = await response.json();
  const problems = checkDocument(document);

  if (problems.length) {
    console.error(`OpenAPI at ${base} does not match this demo:\n${problems.join('\n')}`);
    process.exit(1);
  }

  console.log(
    `OpenAPI at ${base} has the ${OPERATIONS.length} operations and ${REQUESTED.length} scopes this demo uses.`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
