import { Worker } from 'node:worker_threads';
import { ensure, Fault } from '../core/common.js';
import { PDF_MAX, type PdfResult } from './pdf-types.js';

export class Extractor {
  private readonly workers = new Set<Worker>();
  constructor(private readonly assets: URL) {}

  async extract(bytes: Uint8Array, signal?: AbortSignal): Promise<PdfResult> {
    ensure(bytes.length <= PDF_MAX, 'file_size_limit', 'Select a smaller PDF.');
    ensure(!signal?.aborted, 'job_interrupted', 'Resume the job from the last saved file.');
    const copy = Uint8Array.from(bytes);
    const worker = new Worker(new URL('workers/pdf.mjs', this.assets), {
      workerData: { bytes: copy, assets: this.assets.href },
      transferList: [copy.buffer],
      execArgv: [],
      stdout: true,
      stderr: true,
      resourceLimits: { maxOldGenerationSizeMb: 384 },
    });
    worker.stdout.resume();
    worker.stderr.resume();
    this.workers.add(worker);
    return new Promise<PdfResult>((resolve, reject) => {
      const stop = () => finish(new Fault('job_interrupted', 'Resume the job from the last saved file.'));
      const timer = setTimeout(
        () => finish(new Fault('pdf_timeout', 'This PDF took too long to read and is left out.')),
        120000
      );
      const finish = (error?: unknown, result?: PdfResult) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', stop);
        this.workers.delete(worker);
        void worker.terminate();
        if (result) resolve(result);
        else reject(error);
      };
      signal?.addEventListener('abort', stop, { once: true });
      worker.once('message', ({ result, code }: { result?: PdfResult; code?: string }) => {
        finish(new Fault(code ?? 'pdf_worker_failed', 'This PDF could not be read and is left out.'), result);
      });
      worker.once('error', () => finish(new Fault('pdf_worker_failed', 'Run doctor and retry extraction.')));
      worker.once('exit', () =>
        finish(new Fault('pdf_worker_stopped', 'Restart the server and resume the job.'))
      );
    });
  }

  async close() {
    await Promise.all([...this.workers].map((worker) => worker.terminate()));
  }
}
