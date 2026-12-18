import { parentPort, workerData } from 'node:worker_threads'
import { extractText, getDocumentProxy } from 'unpdf'

// Parse untrusted, user-supplied résumé bytes off the CLI thread. Do not load external URLs.
if (parentPort) {
  const doc = await getDocumentProxy(new Uint8Array(workerData), { verbosity: 0 })
  if (doc.numPages > 30) throw new Error('Large PDF')
  const { text } = await extractText(doc, { mergePages: true })
  parentPort.postMessage(text.slice(0, 200_000))
}
