import { drawingGroups } from './visual-index.js';

const files = new Map();
for (const [file, ids] of drawingGroups) {
  for (const id of ids.split(' ')) files.set(id, file);
}
const groups = new Map();

export function hasDrawing(id) {
  return files.has(id);
}

export async function loadDrawing(id) {
  const file = files.get(id);
  if (!file) throw new Error('没有这个编号的结构图');
  if (!groups.has(file)) {
    const url = new URL('./assets/drawings/' + file, import.meta.url);
    const group = fetch(url).then(response => {
      if (!response.ok) throw new Error('结构图未能载入');
      return response.json();
    }).catch(error => {
      groups.delete(file);
      throw error;
    });
    groups.set(file, group);
  }
  return (await groups.get(file))[id];
}
