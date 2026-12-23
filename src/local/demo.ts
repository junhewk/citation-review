import { constants } from 'node:fs';
import { copyFile, mkdir, mkdtemp, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ensure } from '../core/common.js';
import { stableFile } from '../core/files.js';
import { openProject } from '../core/project.js';
import { review } from '../core/review.js';

export async function demo(assets: URL) {
  const practice = await realpath(join(process.cwd(), 'practice')).catch(() => null);
  ensure(
    practice,
    'practice_files_required',
    'Run the demo from the citation-review repository with the synthetic practice files.'
  );
  const workspace = await realpath(await mkdtemp(join(tmpdir(), 'citation-review-practice-')));
  for (const name of ['.citation-review', 'manuscripts', 'output', 'library', 'later', 'records'])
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
  const engine = await openProject(assets, workspace);
  try {
    engine.store.set('offline_only', true);
    const result = await review(engine, {
      manuscript: 'manuscripts/student.docx',
      pdf_dir: 'library',
      references: ['records/' + chosen, 'records/ISO 3950.md'],
      style: 'records/jos-example.json',
    });
    return {
      project_dir: workspace,
      ...result,
      later_pdf: join(workspace, 'later', 'C.pdf'),
      library_directory: join(workspace, 'library'),
    };
  } finally {
    await engine.close();
  }
}
