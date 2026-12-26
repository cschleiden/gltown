const versions = JSON.parse(globalThis.document?.getElementById('asset-versions')?.textContent ?? '{}');

export const assetURL = (path) => versions[path] ?? path;
