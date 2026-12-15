import { constants } from 'node:fs';
import { copyFile, mkdir, mkdtemp, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ensure } from '../core/common.js';
import { stableFile } from '../core/files.js';
import { Engine } from '../core/engine.js';

export async function demo(assets: URL) {
  const practice = await realpath(join(process.cwd(), 'practice')).catch(() => null);
  ensure(
    practice,
    'practice_files_required',
    'Run the demo from the med-ref repository with the synthetic practice files.'
  );
  const workspace = await realpath(await mkdtemp(join(tmpdir(), 'med-ref-practice-')));
  for (const name of ['data', 'manuscripts', 'output', 'library', 'later', 'records'])
    await mkdir(join(workspace, name), { mode: 0o700 });
  for (const name of ['student.docx', 'student.md', 'corrected.docx', 'corrected.md']) {
    const source = join(practice, name);
    await stableFile(source, 8 * 1024 * 1024, practice);
    await copyFile(source, join(workspace, 'manuscripts', name), constants.COPYFILE_EXCL);
  }
  for (const name of ['A', 'B', 'D', 'E', 'E2']) {
    const source = join(practice, 'library', name + '.pdf');
    await stableFile(source, 8 * 1024 * 1024, practice);
    await copyFile(source, join(workspace, 'library', name + '.pdf'), constants.COPYFILE_EXCL);
  }
  const later = join(practice, 'later', 'C.pdf');
  await stableFile(later, 8 * 1024 * 1024, practice);
  await copyFile(later, join(workspace, 'later', 'C.pdf'), constants.COPYFILE_EXCL);
  const chosen = 'mock-records.json';
  for (const name of [chosen, 'ISO 3950.md', 'jos-example.json']) {
    const source = join(practice, name);
    await stableFile(source, 8 * 1024 * 1024, practice);
    await copyFile(source, join(workspace, 'records', name), constants.COPYFILE_EXCL);
  }
  const home = join(workspace, 'data');
  const engine = await Engine.open(assets, { home, create: true });
  try {
    engine.store.set('offline_only', true);
    engine.localPolicy({ externalMetadata: false, publicFullText: false, modelEvidence: true });
    const outputGrant = await engine.localGrant('output', join(workspace, 'output'));
    const libraryGrant = await engine.localGrant('library', join(workspace, 'library'));
    const refs = await engine.localGrant('references', join(workspace, 'records', chosen));
    const note = await engine.localGrant('note', join(workspace, 'records', 'ISO 3950.md'));
    const style = await engine.localGrant('style', join(workspace, 'records', 'jos-example.json'));
    await engine.importReferences(refs);
    await engine.importReferences(note);
    const prepared = await engine.prepareStyle({ preset: 'journal_of_oral_science_2026_06', grantId: style });
    const inputGrants: Record<string, string> = {};
    for (const filename of ['student.docx', 'student.md', 'corrected.docx', 'corrected.md']) {
      inputGrants[filename] = await engine.localGrant('manuscript', join(workspace, 'manuscripts', filename));
    }
    const indexing = engine.index.register(libraryGrant);
    const rootJob = await engine.jobs.wait(indexing.job_id);
    ensure(rootJob.state === 'complete', 'practice_index_failed', 'Run doctor for the practice library.');
    const scan = await engine.scanManuscript(inputGrants['student.docx']);
    const audit = engine.audits.start(scan.project_id, { styleId: prepared.style_id });
    const review = await engine.jobs.wait(audit.job_id);
    ensure(review.state === 'complete', 'practice_audit_failed', 'Run job_status for the practice audit.');
    return {
      MED_REF_HOME: home,
      library_id: engine.store.about().library_id,
      root_id: indexing.root_id,
      output_id: outputGrant,
      style_id: prepared.style_id,
      project_id: scan.project_id,
      audit_id: audit.audit_id,
      manuscript_grants: inputGrants,
      reference_input: chosen,
      next: 'next_check',
      later_pdf: join(workspace, 'later', 'C.pdf'),
      library_directory: join(workspace, 'library'),
    };
  } finally {
    await engine.close();
  }
}
