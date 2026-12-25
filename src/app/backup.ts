import { exportSave, importSave } from '../storage/save';
import { el, save, sfx, store, ui } from './core';
import { settingsPage } from './settingsPage';

/** What this part needs of the game that is running. */
export interface Host {
  readonly chooseGfx: ReturnType<typeof settingsPage>['chooseGfx'];
}

/** Save backup: export to a file, import from one. */
export function backup(g: Host) {
  const { chooseGfx } = g;
  // Save backup: export to a file, import from one.
  const saveNote = el('saveNote');
  const note = (text: string): void => {
    saveNote.textContent = text;
    saveNote.hidden = false;
    el('slotsNote').textContent = text;
  };
  el('btnExport').addEventListener('click', () => {
    const blob = new Blob([exportSave(save)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `bombay-remains-save-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    note('Save exported. Keep the file somewhere safe.');
  });
  const importFile = el('importFile') as HTMLInputElement;
  el('btnImport').addEventListener('click', () => importFile.click());
  importFile.addEventListener('change', () => {
    const file = importFile.files?.[0];
    importFile.value = '';
    if (!file) return;
    void file.text().then((text) => {
      const next = importSave(text);
      if (!next) {
        note('That file is not a Bombay Remains save.');
        sfx.thud();
        return;
      }
      // Swap the imported save in place, so anything that saves before the reload keeps it.
      Object.assign(save, next);
      store.save(save);
      note('Save imported. Reloading…');
      window.setTimeout(() => window.location.reload(), 700);
    });
  });
  ui.btnGfxMed.addEventListener('click', () => chooseGfx('medium'));
  ui.btnGfxLow.addEventListener('click', () => chooseGfx('low'));
}
