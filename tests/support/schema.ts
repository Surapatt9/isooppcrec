import fs from 'fs';
import path from 'path';

const dir = path.join(__dirname, '../../supabase/migrations');

/** อ่านชื่อตารางและคอลัมน์จาก SQL ของ Supabase เพื่อเทียบกับฐานข้อมูลในมือถือ */
export function cloudColumns(): Map<string, string[]> {
  const sql = fs.readdirSync(dir).sort().map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n').replace(/--.*$/gm, '');
  const tables = new Map<string, string[]>();
  for (const m of sql.matchAll(/create table (\w+)\.(\w+) \(([\s\S]*?)\n\);/g)) {
    const columns: string[] = [];
    for (const line of m[3]!.split('\n').map((l) => l.trim())) {
      if (line.startsWith('like private.record_template')) columns.push(...tables.get('private.record_template')!);
      const column = /^([a-z_]+) (uuid|text|timestamptz|timestamp|numeric|integer|smallint|bigint|boolean|jsonb|date|bytea)\b/.exec(line);
      if (column) columns.push(column[1]!);
    }
    tables.set(`${m[1]}.${m[2]}`, columns);
  }
  return tables;
}
