import { readFile } from 'node:fs/promises';
import { briefs, illustration } from '../../data/briefs.js';

export function getStaticPaths() {
  return briefs.filter(({ day }) => illustration(day)).map(({ day }) => ({ params: { day } }));
}

export async function GET({ params }: { params: { day: string } }) {
  const data = await readFile(`src/data/auto/briefs/${params.day}.jpg`);
  return new Response(new Uint8Array(data), { headers: { 'Content-Type': 'image/jpeg' } });
}
