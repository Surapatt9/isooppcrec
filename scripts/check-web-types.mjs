// ตรวจชนิดแบบเดียวกับที่ชุดเว็บเลือกไฟล์ คือ x.web.ts มาก่อน x.ts ถ้าสองไฟล์ให้ของไม่ตรงกันจะไม่ผ่านที่นี่
import path from 'node:path';
import { createRequire } from 'node:module';
import { files, finish, ROOT } from './_files.mjs';

const ts = createRequire(import.meta.url)('typescript');
const { config } = ts.readConfigFile(path.join(ROOT, 'tsconfig.json'), ts.sys.readFile);
const { options } = ts.parseJsonConfigFileContent({ ...config, compilerOptions: { ...config.compilerOptions, moduleSuffixes: ['.web', ''], noEmit: true } }, ts.sys, ROOT);
const host = ts.createCompilerHost(options);
const exists = host.fileExists.bind(host);
// เลือกเฉพาะไฟล์ของโปรเจกต์ ชนิดของแพ็กเกจใช้ชุดเดียวกับในมือถือ
host.fileExists = (file) => !(file.includes('/node_modules/') && file.includes('.web.')) && exists(file);

// เริ่มจากหน้าจอ แล้วตามไปเฉพาะไฟล์ที่ชุดเว็บใช้จริง
const start = files(['src/app', 'src/db/web'], /\.tsx?$/).concat('src/openingLink.web.ts', 'expo-env.d.ts').filter((f) => exists(path.join(ROOT, f)));
const program = ts.createProgram(start.map((f) => path.join(ROOT, f)), options, host);
const problems = ts.getPreEmitDiagnostics(program).map((d) => {
  const at = d.file ? `${path.relative(ROOT, d.file.fileName)}:${d.file.getLineAndCharacterOfPosition(d.start).line + 1} ` : '';
  return at + ts.flattenDiagnosticMessageText(d.messageText, '\n    ');
});
const web = program.getSourceFiles().filter((f) => f.fileName.includes('.web.') && !f.fileName.includes('node_modules'));
const all = files(['src', 'modules'], /\.web\.tsx?$/);
for (const file of all) if (!web.some((f) => f.fileName.endsWith(`/${file}`))) problems.push(`${file} ไม่มีใครเรียกใช้`);
finish(`ชนิดข้อมูลของชุดเว็บ รวมไฟล์เฉพาะเว็บ ${web.length} ไฟล์`, problems);
