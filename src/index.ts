// The entry file. An app may start it with whichever Node.js it finds first. When that one is too
// old, the same command continues under a supported one on this computer, so nobody has to change
// a path. Nothing else is loaded before this is settled.
import { findNode, relaunch, supported } from './runtime.js';

if (supported(process.versions.node)) {
  const { main } = await import('./main.js');
  await main(new URL('.', import.meta.url));
} else {
  const node = process.env.CITATION_REVIEW_RELAUNCHED ? null : findNode();
  if (node) relaunch(node);
  else {
    process.stderr.write(
      JSON.stringify({
        code: 'node_version_unsupported',
        recovery: `Node.js ${process.versions.node} is too old and no newer one was found. Install Node.js 22.23.4 or newer.`,
      }) + '\n'
    );
    process.exitCode = 1;
  }
}
