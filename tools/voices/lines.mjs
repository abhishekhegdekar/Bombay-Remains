/** Prints every spoken line of the story as JSON for make.py: file name, speaker, mood, words. */
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { storyLines } = await vite.ssrLoadModule('/tools/audio-lines.ts');
const { clipId, clipVoice } = await vite.ssrLoadModule('/src/audio/clipId.ts');
const { moodOf } = await vite.ssrLoadModule('/src/systems/staging.ts');
await vite.close();
process.stdout.write(JSON.stringify(storyLines().map((l) => ({ id: clipId(l), who: clipVoice(l), mood: moodOf(l), text: l.text }))), () => process.exit(0));
