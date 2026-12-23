import { lstat, readdir } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';
import { ensure, failure, fromJson, isRefused, json, now } from '../core/common.js';
import { exactPath, inside, resolveChild, stableFile, stamp } from '../core/files.js';
import { isDataFolder } from '../core/product.js';
import type { Catalog, Link } from '../providers/catalog.js';
import type { Job, JobContext, Jobs } from '../storage/jobs.js';
import type { Store } from '../storage/store.js';
import type { Extractor } from './extractor.js';
import { EXTRACTOR, PDF_MAX, type PdfResult } from './pdf-types.js';
import { windowsFileAvailability, type Availability } from './windows-availability.js';

type Root = { id: string; recursive: number; generation: number; status: string };
type IndexedPath = {
  root_id: string;
  name: string;
  stamp: string | null;
  hash: string | null;
  status: string;
};
type Page = {
  hash: string;
  page: number;
  label: string | null;
  raw: string;
  normalized: string;
  offsets: string;
  layout: string;
};

export function normalizedText(raw: string) {
  let text = '';
  const ranges: [number, number, number, number][] = [];
  const tokens = /\p{L}-[ \t]*\r?\n[ \t]*(?=\p{L})|\s+|[^\s][\p{M}]*/gu;
  for (const match of raw.matchAll(tokens)) {
    const original = match[0];
    const start = text.length;
    text += /^\s/u.test(original)
      ? ' '
      : /-\s*\n/u.test(original)
        ? original[0].normalize('NFKC')
        : original.normalize('NFKC');
    const previous = ranges.at(-1);
    const width = text.length - start;
    if (
      previous &&
      previous[1] === start &&
      previous[3] === match.index &&
      width === original.length &&
      previous[1] - previous[0] === previous[3] - previous[2]
    ) {
      previous[1] = text.length;
      previous[3] = match.index + original.length;
    } else {
      ranges.push([start, text.length, match.index, match.index + original.length]);
    }
  }
  return { text, ranges };
}

function passages(text: string) {
  const result: { start: number; text: string }[] = [];
  let start = 0;
  for (const paragraph of text.split(/\n{2,}/u)) {
    for (let index = 0; index < paragraph.length; index += 750) {
      const normalized = normalizedText(paragraph.slice(index, index + 900)).text.trim();
      if (normalized) result.push({ start: start + index, text: normalized });
    }
    start += paragraph.length + (text.slice(start + paragraph.length).match(/^\n{2,}/u)?.[0].length ?? 0);
  }
  return result;
}

export class Indexer {
  constructor(
    readonly store: Store,
    private readonly jobs: Jobs,
    private readonly catalog: Catalog,
    private readonly extractor: Extractor
  ) {
    jobs.on('index', (job, context) => this.run(job, context));
  }

  register(grantId: string, recursive = true) {
    const grant = this.store.grant(grantId, 'library');
    const roots = this.store.all<{ id: string; path: string; recursive: number }>(
      'SELECT g.id,g.path,r.recursive FROM roots r JOIN grants g ON g.id=r.id WHERE g.active=1'
    );
    const parent = roots.find(
      (root) => root.id !== grantId && root.recursive && inside(root.path, grant.path)
    );
    if (parent) return { root_id: parent.id, job_id: this.refresh(parent.id), covered_by_parent: true };
    this.store.run(
      'INSERT INTO roots(id,recursive) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET recursive=excluded.recursive',
      grantId,
      recursive ? 1 : 0
    );
    const jobId = this.refresh(grantId);
    return { root_id: grantId, job_id: jobId, covered_by_parent: false };
  }

  refresh(rootId: string, force = false) {
    this.store.grant(rootId, 'library');
    ensure(
      this.store.one('SELECT id FROM roots WHERE id=?', rootId),
      'root_not_registered',
      'Register the selected library folder first.'
    );
    const jobId = this.jobs.enqueue('index', rootId, { force });
    this.jobs.kick();
    return jobId;
  }

  roots() {
    return this.store.all<Root>(
      'SELECT r.* FROM roots r JOIN grants g ON g.id=r.id WHERE g.active=1 ORDER BY r.id'
    );
  }

  statusIncomplete() {
    return (
      this.roots().some((root) => root.status !== 'ready') ||
      Boolean(
        this.store.one(
          "SELECT 1 FROM jobs j JOIN grants g ON g.id=j.target WHERE g.active=1 AND j.kind='index' AND j.state IN ('queued','running','paused') LIMIT 1"
        )
      )
    );
  }

  private async walk(root: string, recursive: boolean, context: JobContext) {
    const names: string[] = [];
    const refused: string[] = [];
    let skippedLinks = 0;
    let incomplete = false;
    const directories = [root];
    while (directories.length) {
      context.check();
      const name = directories.pop()!;
      const entries = await exactPath(name, 'directory')
        .then((path) => readdir(path, { withFileTypes: true }))
        .catch((error: unknown) => {
          if (isRefused(error)) refused.push(name);
          return null;
        });
      if (!entries) {
        incomplete = true;
        continue;
      }
      for (const item of entries) {
        if (isDataFolder(item.name)) continue;
        if (item.isSymbolicLink()) {
          skippedLinks++;
          continue;
        }
        if (item.isDirectory() && recursive) directories.push(join(name, item.name));
        if (item.isFile() && extname(item.name).toLowerCase() === '.pdf')
          names.push(relative(root, join(name, item.name)));
      }
      ensure(
        names.length <= 100000 && directories.length <= 100000,
        'root_size_limit',
        'Divide the PDF folder into smaller registered roots.'
      );
    }
    return { names, incomplete, skippedLinks, refused };
  }

  private async run(job: Job, context: JobContext) {
    const root = this.store.one<Root>('SELECT * FROM roots WHERE id=?', job.target)!;
    const grant = this.store.grant(root.id, 'library');
    const force = fromJson<{ force: boolean }>(job.payload).force;
    const list = await this.walk(grant.path, Boolean(root.recursive), context);
    if (list.incomplete && list.names.length === 0 && !list.refused.length) {
      this.store.run("UPDATE roots SET status='offline' WHERE id=?", root.id);
      ensure(false, 'root_offline', 'Reconnect the selected folder and resume the job.');
    }
    const generation = root.generation + 1;
    this.store.tx(() => {
      context.check();
      for (const name of list.names)
        this.store.run(
          "INSERT OR IGNORE INTO job_items(job_id,name,state) VALUES (?,?,'pending')",
          job.id,
          name
        );
    });
    list.names.sort();
    const batchSize = 512;
    let availability: Availability[] = [];
    for (const [index, name] of list.names.entries()) {
      context.check();
      if (process.platform === 'win32' && index % batchSize === 0) {
        const batch = list.names.slice(index, index + batchSize).map((file) => join(grant.path, file));
        availability = await windowsFileAvailability(batch);
        context.check();
      }
      const item = this.store.one<{ state: string }>(
        'SELECT state FROM job_items WHERE job_id=? AND name=?',
        job.id,
        name
      )!;
      const previous = this.store.one<IndexedPath>(
        'SELECT * FROM paths WHERE root_id=? AND name=?',
        root.id,
        name
      );
      let status = 'ready';
      let currentStamp: string | null = null;
      let hash: string | null = null;
      let result: PdfResult | undefined;
      let pageCount = 0;
      try {
        const storage = availability[index % batchSize];
        ensure(
          storage !== 'offline',
          'pdf_placeholder',
          'Make the PDF available offline before indexing it.'
        );
        ensure(
          storage !== 'unknown',
          'pdf_attributes_unavailable',
          'Check the Windows file attributes and PowerShell availability.'
        );
        const path = await resolveChild(grant.path, name);
        const stat = await lstat(path, { bigint: true });
        currentStamp = stamp(stat);
        ensure(
          process.platform === 'win32' || stat.size === 0n || stat.blocks > 0n,
          'pdf_placeholder',
          'Make the PDF available offline before indexing it.'
        );
        const known =
          previous?.hash &&
          this.store.one<{ page_count: number }>(
            'SELECT page_count FROM blobs WHERE hash=? AND extractor=?',
            previous.hash,
            EXTRACTOR
          );
        if (
          (!force || item.state === 'ready') &&
          known &&
          previous.stamp === currentStamp &&
          previous.status === 'ready'
        ) {
          hash = previous.hash;
          pageCount = known.page_count;
        } else {
          let file;
          for (let attempt = 0; attempt < 2; attempt++) {
            try {
              file = await stableFile(path, PDF_MAX, grant.path);
              break;
            } catch (error) {
              if (failure(error).code !== 'file_changed' || attempt) throw error;
            }
          }
          hash = file!.hash;
          currentStamp = file!.stamp;
          const cached = this.store.one<{ page_count: number }>(
            'SELECT page_count FROM blobs WHERE hash=? AND extractor=?',
            hash,
            EXTRACTOR
          );
          if (cached) pageCount = cached.page_count;
          else {
            result = await this.extractor.extract(file!.bytes, context.signal);
            pageCount = result.pages.length;
          }
        }
      } catch (error) {
        const issue = failure(error);
        if (context.signal.aborted) context.check();
        status = issue.code === 'operation_failed' ? 'pdf_inaccessible' : issue.code;
        hash = null;
      }
      this.store.tx(() => {
        context.check();
        this.store.grant(root.id, 'library');
        if (result && hash) this.saveBlob(hash, result, false);
        this.store.run(
          `INSERT INTO paths VALUES (?,?,?,?,?,?) ON CONFLICT(root_id,name)
          DO UPDATE SET stamp=excluded.stamp,hash=coalesce(excluded.hash,paths.hash),generation=excluded.generation,status=excluded.status`,
          root.id,
          name,
          currentStamp,
          hash,
          generation,
          status
        );
        this.store.run(
          'UPDATE job_items SET state=?,page_count=?,extracted=max(extracted,?) WHERE job_id=? AND name=?',
          status,
          pageCount,
          result ? 1 : 0,
          job.id,
          name
        );
      });
    }
    return this.store.tx(() => {
      context.check();
      if (!list.incomplete)
        this.store.run(
          "UPDATE paths SET status='missing' WHERE root_id=? AND generation<?",
          root.id,
          generation
        );
      const failed = this.store.one<{ n: number }>(
        "SELECT COUNT(*) n FROM job_items WHERE job_id=? AND state<>'ready'",
        job.id
      )!.n;
      // Folders and files the system refused, as the project knows them.
      const blocked = [
        ...list.refused,
        ...this.store
          .all<{ name: string }>("SELECT name FROM job_items WHERE job_id=? AND state='permission_denied'", job.id)
          .map((item) => join(grant.path, item.name)),
      ].map((path) => relative(this.store.projectDir ?? grant.path, path).split(sep).join('/'));
      const state = blocked.length ? 'blocked' : list.incomplete || failed ? 'incomplete' : 'ready';
      this.store.run(
        'UPDATE roots SET status=?,generation=?,finished=? WHERE id=?',
        state,
        generation,
        now(),
        root.id
      );
      const counts = this.store.one<{
        files: number;
        contents: number;
        ambiguous: number;
        unidentified: number;
        compound_candidates: number;
        image_only: number;
      }>(
        `SELECT
        COUNT(*) AS files, COUNT(DISTINCT p.hash) AS contents,
        COUNT(DISTINCT CASE WHEN b.status IN ('ambiguous','compound_candidate') THEN b.hash END) AS ambiguous,
        COUNT(DISTINCT CASE WHEN b.status='unidentified' THEN b.hash END) AS unidentified,
        COUNT(DISTINCT CASE WHEN b.status='compound_candidate' THEN b.hash END) AS compound_candidates,
        COUNT(DISTINCT CASE WHEN b.status='image_only' THEN b.hash END) AS image_only
        FROM paths p JOIN blobs b ON b.hash=p.hash WHERE p.root_id=? AND p.status='ready'`,
        root.id
      )!;
      const versions = this.store.one<{ n: number }>(
        `SELECT COUNT(DISTINCT l.version_id) n FROM file_links l
        JOIN paths p ON p.hash=l.hash WHERE p.root_id=? AND p.status='ready' AND l.status IN ('matched','confirmed')`,
        root.id
      )!.n;
      const progress = this.store.one<{ pages: number; extracted: number }>(
        'SELECT coalesce(sum(page_count),0) pages,coalesce(sum(extracted),0) extracted FROM job_items WHERE job_id=?',
        job.id
      )!;
      return {
        ...counts,
        ...progress,
        discovered: list.names.length,
        versions,
        duplicate_paths: counts.files - counts.contents,
        failed,
        skipped_links: list.skippedLinks,
        incomplete: state !== 'ready',
        ...(blocked.length ? { blocked } : {}),
      };
    });
  }

  saveBlob(hash: string, result: PdfResult, cached: boolean) {
    const recognized = this.store.one('SELECT 1 FROM blobs WHERE hash=? AND extractor=?', hash, EXTRACTOR);
    if (recognized) return;
    this.store.run(
      `INSERT INTO blobs VALUES (?,?,?,?,?,?) ON CONFLICT(hash) DO UPDATE SET
      extractor=excluded.extractor,page_count=excluded.page_count,status=excluded.status,identity=excluded.identity`,
      hash,
      EXTRACTOR,
      result.pages.length,
      'unidentified',
      json(result.identity),
      cached ? 1 : 0
    );
    this.store.run('DELETE FROM pages WHERE hash=?', hash);
    this.store.run('DELETE FROM page_fts WHERE hash=?', hash);
    this.store.run('DELETE FROM page_grams WHERE hash=?', hash);
    for (const page of result.pages) {
      const normalized = normalizedText(page.raw);
      this.store.run(
        'INSERT INTO pages VALUES (?,?,?,?,?,?,?)',
        hash,
        page.page,
        page.label,
        page.raw,
        normalized.text,
        json(normalized.ranges),
        page.layout
      );
      for (const item of passages(page.raw)) {
        this.store.run('INSERT INTO page_fts VALUES (?,?,?,?)', hash, page.page, item.start, item.text);
      }
      if (normalized.text.trim())
        this.store.run('INSERT INTO page_grams VALUES (?,?,?)', hash, page.page, normalized.text);
    }
    this.catalog.matchBlob(hash, result.identity, result.pages.length);
  }

  page(link: Link, page: number) {
    ensure(
      Number.isInteger(page) && page >= link.first_page && page <= link.last_page,
      'invalid_page',
      'Use a physical page within the linked edition.'
    );
    const item = this.store.one<Page>('SELECT * FROM pages WHERE hash=? AND page=?', link.hash, page);
    ensure(item, 'page_unavailable', 'Refresh the selected PDF index.');
    return item;
  }

  find(link: Link, queries: string[], size = 8) {
    const matches = new Map<number, { page: number; start: number; score: number }>();
    for (const query of queries.slice(0, 8)) {
      const terms =
        query
          .normalize('NFKC')
          .match(/[\p{L}\p{N}]+/gu)
          ?.slice(0, 20) ?? [];
      if (!terms.length) continue;
      const fts = terms.map((term) => '"' + term + '"').join(' OR ');
      const hits = this.store.all<{ page: number; start: number; score: number }>(
        'SELECT page,start,bm25(page_fts) score FROM page_fts WHERE page_fts MATCH ? AND hash=? AND page BETWEEN ? AND ? ORDER BY score LIMIT ?',
        fts,
        link.hash,
        link.first_page,
        link.last_page,
        size * 3
      );
      const grams = terms
        .filter((term) => term.length >= 3 && /\p{Script=Hangul}/u.test(term))
        .map((term) => '"' + term + '"')
        .join(' OR ');
      if (grams)
        hits.push(
          ...this.store.all<{ page: number; start: number; score: number }>(
            'SELECT page,0 start,bm25(page_grams) score FROM page_grams WHERE page_grams MATCH ? AND hash=? AND page BETWEEN ? AND ? ORDER BY score LIMIT ?',
            grams,
            link.hash,
            link.first_page,
            link.last_page,
            size
          )
        );
      if (!hits.length) {
        const literal = terms.join(' ');
        hits.push(
          ...this.store.all<{ page: number; start: number; score: number }>(
            `SELECT page,
          max(0,instr(lower(normalized),lower(?))-1) start, 0 score FROM pages
          WHERE hash=? AND page BETWEEN ? AND ? AND instr(lower(normalized),lower(?))>0 LIMIT ?`,
            literal,
            link.hash,
            link.first_page,
            link.last_page,
            literal,
            size
          )
        );
      }
      for (const hit of hits)
        if (!matches.has(hit.page) || matches.get(hit.page)!.score > hit.score) matches.set(hit.page, hit);
    }
    return [...matches.values()]
      .sort((a, b) => a.score - b.score || a.page - b.page)
      .slice(0, size)
      .map((hit) => ({ ...hit, data: this.page(link, hit.page) }));
  }

  paths(hash: string) {
    return this.store.all<{ root: string; name: string }>(
      `SELECT g.path root,p.name FROM paths p
      JOIN grants g ON g.id=p.root_id WHERE p.hash=? AND p.status='ready' AND g.active=1 ORDER BY p.root_id,p.name`,
      hash
    );
  }

  async inspectBlob(hash: string): Promise<'ready' | 'changed' | 'unavailable'> {
    let changed = false;
    let refused: unknown;
    const paths = this.store.all<{ root: string; name: string }>(
      `SELECT g.path root,p.name FROM paths p
      JOIN grants g ON g.id=p.root_id WHERE p.hash=? AND g.active=1 ORDER BY p.root_id,p.name`,
      hash
    );
    for (const item of paths) {
      try {
        const path = await resolveChild(item.root, item.name);
        if (process.platform === 'win32') {
          if ((await windowsFileAvailability([path]))[0] !== 'ready') continue;
        } else {
          const stat = await lstat(path, { bigint: true });
          if (stat.size > 0n && stat.blocks === 0n) continue;
        }
        if ((await stableFile(path, PDF_MAX, item.root)).hash === hash) return 'ready';
        changed = true;
      } catch (error) {
        // Try another registered copy.
        if (isRefused(error)) refused = error;
      }
    }
    const cached = this.store.one("SELECT 1 FROM cache_files WHERE hash=? AND state='ready'", hash);
    if (cached) {
      try {
        if ((await stableFile(join(this.store.home, 'public-pdf', hash + '.pdf'), PDF_MAX)).hash === hash)
          return 'ready';
        changed = true;
      } catch {
        /* The cache may be on an unavailable drive. */
      }
    }
    if (refused && !changed) throw refused;
    return changed ? 'changed' : 'unavailable';
  }

  async checkBlob(hash: string) {
    return (await this.inspectBlob(hash)) === 'ready';
  }

  localFiles(offset = 0, size = 30) {
    return this.store.all<{ hash: string; page_count: number; status: string; identity: string }>(
      `SELECT DISTINCT b.hash,
      b.page_count,b.status,b.identity FROM blobs b JOIN paths p ON p.hash=b.hash JOIN grants g ON g.id=p.root_id
      WHERE p.status='ready' AND g.active=1 ORDER BY b.hash LIMIT ? OFFSET ?`,
      size,
      offset
    );
  }
}
