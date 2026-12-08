import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getDb } from '../db/database';
import { exportBackup, exportCsv, getSettings, importBackup } from '../db/repo';

const stamp = () => new Date().toISOString().slice(0, 10);

async function shareText(name: string, content: string, mimeType: string): Promise<void> {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name });
}

/** Writes a full JSON backup and opens the share sheet (save to Drive, email, Files...). */
export async function shareBackup(): Promise<void> {
  const db = await getDb();
  const backup = await exportBackup(db, new Date().toISOString());
  await shareText(`ironlog-backup-${stamp()}.json`, JSON.stringify(backup), 'application/json');
}

export async function shareCsv(): Promise<void> {
  const db = await getDb();
  const { unit } = await getSettings(db);
  await shareText(`ironlog-sets-${stamp()}.csv`, await exportCsv(db, unit), 'text/csv');
}

/** Lets the user pick a backup file and replaces local data with it. Returns false if they cancelled. */
export async function pickAndRestoreBackup(): Promise<boolean> {
  const result = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true });
  if (result.canceled || !result.assets?.length) return false;
  const text = await new File(result.assets[0].uri).text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file is not an Ironlog backup.');
  }
  await importBackup(await getDb(), data);
  return true;
}
