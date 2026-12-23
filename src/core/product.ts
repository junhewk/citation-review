import { lstatSync } from 'node:fs';
import { join } from 'node:path';
import { ensure, envPath } from './common.js';

export const PRODUCT = 'citation-review';
export const TITLE = 'Citation Review';

// Projects started before the rename keep their .med-ref folder and history.
export const DATA_FOLDER = '.citation-review';
export const LEGACY_DATA_FOLDER = '.med-ref';

export function isDataFolder(name: string) {
  const value = name.toLowerCase();
  return value === DATA_FOLDER || value === LEGACY_DATA_FOLDER;
}

// The one data folder of a project. A project with both is never resolved silently.
export function dataFolder(root: string) {
  const found = [DATA_FOLDER, LEGACY_DATA_FOLDER].filter((name) =>
    lstatSync(join(root, name), { throwIfNoEntry: false })
  );
  ensure(
    found.length < 2,
    'two_data_folders',
    'This project has both .citation-review and .med-ref. Keep the folder with the review history and move the other one out of the project.'
  );
  return join(root, found[0] ?? DATA_FOLDER);
}

// MED_REF_* settings from earlier versions are still read.
export function setting(name: 'PYTHON' | 'PUBMED_KEY' | 'OPENALEX_KEY' | 'OFFLINE') {
  return envPath('CITATION_REVIEW_' + name) ?? envPath('MED_REF_' + name);
}

/** The environment asks for no network at all. Either name is enough. */
export const offlineEnvironment = () =>
  ['CITATION_REVIEW_OFFLINE', 'MED_REF_OFFLINE'].some((name) => !/^(?:|0|false)$/iu.test(envPath(name) ?? ''));
