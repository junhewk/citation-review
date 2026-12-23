import { ensure, failure, fromJson, id, json, now, wait } from '../core/common.js';
import type { Store } from './store.js';

type JobKind = 'index' | 'audit';
type State = 'queued' | 'running' | 'paused' | 'cancelled' | 'failed' | 'complete';
export type Job = {
  id: string;
  kind: JobKind;
  target: string;
  state: State;
  owner: string | null;
  lease: number | null;
  created: number;
  updated: number;
  attempts: number;
  payload: string;
  summary: string;
  error: string | null;
};
export type JobContext = { check(): void; update(summary: unknown): void; signal: AbortSignal };
type Handler = (job: Job, context: JobContext) => Promise<unknown>;
const LEASE = 12000;

export class Jobs {
  private readonly owner = id();
  private readonly running = new Map<JobKind, { controller: AbortController; promise: Promise<void> }>();
  private readonly handlers = new Map<JobKind, Handler>();
  private readonly timer: ReturnType<typeof setInterval>;
  private stopped = false;

  constructor(private readonly store: Store) {
    this.timer = setInterval(() => this.kick(), 500);
    this.timer.unref();
  }

  on(kind: JobKind, handler: Handler) {
    this.handlers.set(kind, handler);
  }

  get busy() {
    return this.running.size > 0;
  }

  enqueue(kind: JobKind, target: string, payload: unknown) {
    return this.store.tx(() => {
      const existing = this.store.one<Job>(
        "SELECT * FROM jobs WHERE kind=? AND target=? AND state IN ('queued','running','paused')",
        kind,
        target
      );
      if (existing) return existing.id;
      const jobId = id();
      const time = now();
      this.store.run(
        "INSERT INTO jobs VALUES (?,?,?,'queued',NULL,NULL,?,?,0,?,'{}',NULL)",
        jobId,
        kind,
        target,
        time,
        time,
        json(payload)
      );
      return jobId;
    });
  }

  get(jobId: string) {
    const job = this.store.one<Job>('SELECT * FROM jobs WHERE id=?', jobId);
    ensure(job, 'unknown_job', 'Use a job ID returned by the server.');
    return job;
  }

  status(jobId: string) {
    const job = this.get(jobId);
    const counts = this.store.all<{ state: string; count: number }>(
      'SELECT state, COUNT(*) AS count FROM job_items WHERE job_id=? GROUP BY state ORDER BY state',
      jobId
    );
    const progress = this.store.one<{ processed: number; remaining: number; pages: number }>(
      "SELECT coalesce(sum(state<>'pending'),0) processed,coalesce(sum(state='pending'),0) remaining,coalesce(sum(page_count),0) pages FROM job_items WHERE job_id=?",
      jobId
    )!;
    return {
      job_id: job.id,
      kind: job.kind,
      target_id: job.target,
      state: job.state,
      attempts: job.attempts,
      updated: job.updated,
      summary: fromJson<object>(job.summary),
      files: counts,
      progress,
      error: job.error ? fromJson<{ code: string; recovery: string }>(job.error) : null,
      next:
        job.state === 'paused' || job.state === 'failed'
          ? 'resume_job'
          : job.state === 'complete' && job.kind === 'audit'
            ? 'next_check'
            : 'job_status',
    };
  }

  resume(jobId: string) {
    const job = this.get(jobId);
    if (job.state === 'paused' || job.state === 'failed') {
      this.store.tx(() => {
        const superseding = this.store.one<Job>(
          "SELECT * FROM jobs WHERE kind=? AND target=? AND id<>? AND state IN ('queued','running','paused')",
          job.kind,
          job.target,
          jobId
        );
        ensure(!superseding, 'job_superseded', 'Use the current job for this input.');
        this.store.run(
          "UPDATE jobs SET state='queued',owner=NULL,lease=NULL,error=NULL,updated=? WHERE id=? AND state IN ('paused','failed')",
          now(),
          jobId
        );
        this.store.run(
          "UPDATE job_items SET state='pending' WHERE job_id=? AND state NOT IN ('ready','skipped','pending')",
          jobId
        );
      });
    }
    this.kick();
    return this.status(jobId);
  }

  stop(jobId: string, pause: boolean) {
    const job = this.get(jobId);
    const changed = this.store.run(
      "UPDATE jobs SET state=?,owner=NULL,lease=NULL,updated=? WHERE id=? AND state IN ('queued','running','paused','failed')",
      pause ? 'paused' : 'cancelled',
      now(),
      jobId
    );
    if (changed && job.kind === 'audit')
      this.store.run(
        "UPDATE audits SET state=?,updated=? WHERE id=? AND state IN ('queued','running','failed','paused')",
        pause ? 'paused' : 'cancelled',
        now(),
        job.target
      );
    return this.status(jobId);
  }

  kick() {
    if (this.stopped) return;
    for (const [kind, handler] of this.handlers) {
      if (this.running.has(kind)) continue;
      let claimed: Job | undefined;
      try {
        const eligible = this.store.one(
          "SELECT id FROM jobs WHERE kind=? AND (state='queued' OR (state='running' AND lease<?)) LIMIT 1",
          kind,
          now()
        );
        if (!eligible) continue;
        claimed = this.store.tx(() => {
          const row = this.store.one<Job>(
            "SELECT * FROM jobs WHERE kind=? AND (state='queued' OR (state='running' AND lease<?)) ORDER BY created,id LIMIT 1",
            kind,
            now()
          );
          if (!row) return undefined;
          this.store.run(
            "UPDATE jobs SET state='running',owner=?,lease=?,attempts=attempts+1,updated=? WHERE id=?",
            this.owner,
            now() + LEASE,
            now(),
            row.id
          );
          return row;
        });
      } catch {
        continue;
      }
      if (!claimed) continue;
      const job = claimed;
      const controller = new AbortController();
      const check = () => {
        const current = this.get(job.id);
        ensure(
          !controller.signal.aborted &&
            current.owner === this.owner &&
            current.state === 'running' &&
            (current.lease ?? 0) >= now(),
          'job_interrupted',
          'Resume the job from its last checkpoint.'
        );
      };
      const heartbeat = setInterval(() => {
        try {
          const changed = this.store.run(
            "UPDATE jobs SET lease=?,updated=? WHERE id=? AND state='running' AND owner=? AND lease>=?",
            now() + LEASE,
            now(),
            job.id,
            this.owner,
            now()
          );
          if (!changed) controller.abort();
        } catch {
          // The next heartbeat or checkpoint will check ownership again.
        }
      }, 2000);
      heartbeat.unref();
      const promise = Promise.resolve()
        .then(async () => {
          try {
            const result = await handler(job, {
              check,
              signal: controller.signal,
              update: (summary) =>
                this.store.run(
                  "UPDATE jobs SET summary=? WHERE id=? AND owner=? AND state='running'",
                  json(summary),
                  job.id,
                  this.owner
                ),
            });
            check();
            this.store.run(
              "UPDATE jobs SET state='complete',summary=?,owner=NULL,lease=NULL,updated=? WHERE id=? AND owner=? AND state='running'",
              json(result),
              now(),
              job.id,
              this.owner
            );
          } catch (error) {
            const issue = failure(error);
            this.store.run(
              "UPDATE jobs SET state=?,error=?,owner=NULL,lease=NULL,updated=? WHERE id=? AND owner=? AND state='running'",
              issue.code === 'job_interrupted' ? 'queued' : 'failed',
              json(issue),
              now(),
              job.id,
              this.owner
            );
            if (job.kind === 'audit' && issue.code !== 'job_interrupted') {
              this.store.run(
                "UPDATE audits SET state='failed',reason=?,updated=? WHERE id=? AND state IN ('queued','running')",
                issue.code,
                now(),
                job.target
              );
            }
          } finally {
            clearInterval(heartbeat);
            this.running.delete(kind);
          }
        })
        .catch(() => {
          /* The lease permits recovery after a database failure. */
        });
      this.running.set(kind, { controller, promise });
    }
  }

  async wait(jobId: string, signal?: AbortSignal) {
    for (;;) {
      const job = this.get(jobId);
      if (job.state !== 'queued' && job.state !== 'running') return job;
      ensure(!signal?.aborted, 'job_interrupted', 'Resume the job from its last checkpoint.');
      this.kick();
      await wait(50);
    }
  }

  async close() {
    this.stopped = true;
    clearInterval(this.timer);
    const tasks = [...this.running.values()];
    for (const { controller } of tasks) controller.abort();
    await Promise.all(tasks.map(({ promise }) => promise));
    this.store.run(
      "UPDATE jobs SET state='queued',owner=NULL,lease=NULL WHERE owner=? AND state='running'",
      this.owner
    );
  }
}
