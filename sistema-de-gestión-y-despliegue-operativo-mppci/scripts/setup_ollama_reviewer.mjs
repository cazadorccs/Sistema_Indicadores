import { spawnSync } from 'node:child_process';

const result = spawnSync(
  'ollama',
  ['create', 'sgdo-reviewer:16k', '-f', 'ollama/Modelfile.sgdo-reviewer'],
  { stdio: 'inherit' }
);

if (result.error) {
  console.error('No se pudo ejecutar Ollama:', result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
