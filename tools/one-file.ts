/**
 * The one-file download, put in an order that lets the menu show long before the last byte is in:
 * styles, page, game, and only then the recordings, each as a block of text of its own that the game
 * picks up once it has arrived (see `arrived` in src/audio/clips.ts).
 */
import type { Plugin } from 'vite';

/** Heard first, so first in line; the rest follows by name. */
const FIRST = [/^sfx\//, /^music\/motions$/, /^bed\//];
const place = (name: string): number => (FIRST.findIndex((r) => r.test(name)) + FIRST.length + 1) % (FIRST.length + 1);

function base64(data: Uint8Array): string {
  let raw = '';
  for (let i = 0; i < data.length; i += 8192) raw += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(raw);
}

export function soundsLast(): Plugin {
  const clips = new Map<string, string>();
  return {
    name: 'sounds-last',
    enforce: 'pre',
    async load(id) {
      const m = /\/assets\/audio\/(.+)\.(mp3|m4a)\?url$/.exec(id);
      if (!m) return null;
      const type = m[2] === 'mp3' ? 'audio/mpeg' : 'audio/mp4';
      clips.set(m[1]!, `<script type="${type}" id="clip:${m[1]}">${base64(await this.fs.readFile(id.replace(/\?url$/, '')))}</script>`);
      return `export default ${JSON.stringify(`clip:${m[1]}`)}`;
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const page = bundle['index.html'];
        if (page?.type !== 'asset') return;
        const html = String(page.source);
        const from = html.indexOf('<script type="module"');
        const to = html.indexOf('</script>', from) + '</script>'.length;
        const end = html.lastIndexOf('</body>');
        if (from < 0 || end < to) this.error('index.html is not laid out as expected');
        // `async`: a module otherwise waits for the whole page, sounds and all.
        const game = html.slice(from, to).replace('<script', '<script async');
        const sounds = [...clips].sort(([a], [b]) => place(a) - place(b) || a.localeCompare(b)).map(([, s]) => s);
        page.source = [html.slice(0, from), html.slice(to, end), game, '\n', sounds.join('\n'), '\n', html.slice(end)].join('');
      },
    },
  };
}
