import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const hash = content => createHash('sha256').update(content).digest('hex');
export const normalizeText = content => content.replace(/\r\n/g, '\n');
export const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
export const expandHome = path => path.startsWith('~/') ? resolve(homedir(), path.slice(2)) : resolve(path);
export function inside(root, path) {
  const absolute = resolve(root, path);
  const difference = relative(root, absolute);
  if (!difference || difference === '..' || difference.startsWith('../') || difference.startsWith('..\\') || isAbsolute(difference))
    throw new Error(`Caminho fora do diretório permitido: ${path}`);
  return absolute;
}

export function verifyInstallation(root, revision) {
  if (!revision || !/^[a-f0-9]{40}$/.test(revision))
    throw new Error('Revisão normativa completa obrigatória.');
  const manifest = readJson(resolve(root, 'manifest.json'));
  if (manifest.source_revision !== revision || manifest.source_repository !== 'thivalente/Harness')
    throw new Error('A instalação não corresponde à revisão normativa requerida.');
  const required = ['norms/EXECUTION.md', 'norms/VISUAL-APPROVAL.md', 'norms/ACCEPTANCE-CRITERIA.md', 'runtime.mjs'];
  for (const name of required)
    if (!manifest.files?.[name]) throw new Error(`Componente obrigatório ausente no manifesto: ${name}`);
  for (const [name, expected] of Object.entries(manifest.files)) {
    const path = inside(root, name);
    if (!existsSync(path) || hash(normalizeText(readFileSync(path, 'utf8'))) !== expected)
      throw new Error(`Integridade inválida: ${name}`);
  }
  return { source_repository: manifest.source_repository, source_revision: revision, files: Object.keys(manifest.files).length };
}

export function criterionIdentity(item, sequence, keyPattern) {
  if (!item?.provider || !item.repository || !item.id || !Number.isSafeInteger(sequence) || sequence < 1)
    throw new Error('Identidade verificável do item e sequência positiva são obrigatórias.');
  let key = item.id;
  if (keyPattern) {
    const pattern = new RegExp(keyPattern);
    const match = pattern.exec(item.id);
    if (!keyPattern.startsWith('^') || !keyPattern.endsWith('$') || !match?.groups?.key)
      throw new Error('A extração configurada deve corresponder ao item inteiro e produzir o grupo key.');
    key = match.groups.key;
  }
  const local = `AC-${encodeURIComponent(key)}-${String(sequence).padStart(3, '0')}`;
  return { local, canonical: `${encodeURIComponent(item.provider)}:${encodeURIComponent(item.repository)}:${encodeURIComponent(item.id)}#${local}` };
}

export function requirementsRevision(text) {
  const normalized = normalizeText(text).split('\n').map(line => line.trimEnd()).join('\n').trim();
  return { revision: hash(normalized), normalized };
}

const stages = ['project', 'branch', 'spec', 'frontend', 'backend', 'e2e', 'final_checkpoints', 'manual'];
export function validateState(state) {
  if (!state?.work_item?.provider || !state.work_item.repository || !state.work_item.id || !state.unit || !/^[a-f0-9]{40}$/.test(state.norm_revision ?? ''))
    throw new Error('Checkpoint sem identidade ou revisão normativa.');
  if ((state.completed?.includes('branch') || state.current_stage === 'frontend') && !state.branch)
    throw new Error('Atividade de código exige branch identificada.');
  if (!['analysis', 'ready', 'development', 'done'].includes(state.phase) || ![...stages.filter(stage => stage !== 'branch'), 'publish'].includes(state.current_stage))
    throw new Error('Fase ou etapa inválida.');
  if (!Array.isArray(state.completed) || new Set(state.completed).size !== state.completed.length)
    throw new Error('Etapas concluídas inválidas.');
  const expected = stages.slice(0, state.completed.length);
  if (JSON.stringify(expected) !== JSON.stringify(state.completed))
    throw new Error('Etapas concluídas fora de ordem.');
  for (const stage of state.completed) {
    const checkpoint = state.checkpoints?.[stage];
    if (checkpoint?.status !== 'done' || !Array.isArray(checkpoint.evidence) || !checkpoint.evidence.length)
      throw new Error(`Conclusão sem checkpoint explícito: ${stage}`);
  }
  if (state.phase === 'analysis') {
    if (!['project', 'frontend'].includes(state.current_stage) || state.completed.some(stage => !['project', 'branch'].includes(stage)))
      throw new Error('Analysis visual não conclui especificação nem frontend definitivo.');
  } else if (state.phase === 'ready') {
    const approved = state.visual?.status === 'approved' && state.current_stage === 'spec' && state.completed.includes('branch');
    const nonVisual = state.visual?.status === 'not_applicable' && state.visual.reason && state.current_stage === 'project';
    if ((!approved && !nonVisual) || state.completed.includes('frontend'))
      throw new Error('Ready visual exige aprovação e planejamento pendente.');
  } else if (state.phase === 'development') {
    const next = state.completed.length < 2 ? 'project' : stages[state.completed.length] ?? 'publish';
    if (state.current_stage !== next)
      throw new Error('A etapa atual não é a primeira etapa não concluída.');
  } else if (state.current_stage !== 'publish' || state.completed.length !== stages.length || !state.integration?.confirmed)
    throw new Error('Done exige integração confirmada e etapas concluídas.');
  return { phase: state.phase, next: state.current_stage, completed: state.completed };
}

export function verifyPublication(root, manifest) {
  if (!manifest?.work_item || !Array.isArray(manifest.files) || !manifest.files.length)
    throw new Error('Manifesto de escopo revisado é obrigatório.');
  const files = new Map(manifest.files.map(file => [file.path, file.hash]));
  if (files.size !== manifest.files.length) throw new Error('Caminhos duplicados no escopo.');
  const git = args => execFileSync('git', args, { cwd: root, maxBuffer: 64 * 1024 * 1024 });
  const staged = git(['diff', '--cached', '--name-only', '-z', '--no-renames']).toString().split('\0').filter(Boolean);
  if (staged.length !== files.size || staged.some(path => !files.has(path)))
    throw new Error('O conteúdo staged difere do escopo autorizado e revisado.');
  for (const [path, expected] of files) {
    inside(root, path);
    const deleted = git(['diff', '--cached', '--name-only', '--diff-filter=D', '-z']).toString().split('\0').includes(path);
    const actual = deleted ? null : hash(git(['show', `:${path}`]));
    if (actual !== expected) throw new Error(`Conteúdo staged não corresponde à revisão validada: ${path}`);
  }
  return { valid: true, paths: staged, work_item: manifest.work_item };
}

export function bootstrap(projectFile) {
  const project = readJson(projectFile);
  const config = project.harness;
  if (!config?.installation || !config.source_revision || !/^[a-f0-9]{64}$/.test(config.bundle_digest ?? '')) throw new Error('Configuração da instalação Harness ou digest do pacote ausente.');
  const root = config.installation.startsWith('~/') ? expandHome(config.installation) : resolve(dirname(projectFile), '..', config.installation);
  if (hash(normalizeText(readFileSync(resolve(root, 'manifest.json'), 'utf8'))) !== config.bundle_digest)
    throw new Error('O pacote instalado não corresponde ao pacote selecionado pelo projeto.');
  const selectedSkill = config.refinement_skill?.startsWith('~/') ? expandHome(config.refinement_skill) : resolve(dirname(projectFile), '..', config.refinement_skill ?? '');
  if (selectedSkill !== resolve(root, 'skills/feature-refinement/SKILL.md'))
    throw new Error('A skill selecionada não pertence à instalação canônica.');
  return { ...verifyInstallation(root, config.source_revision), installation: root, norms: resolve(root, 'norms') };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [action, path, extra] = process.argv.slice(2);
    let result;
    if (action === 'bootstrap') result = bootstrap(resolve(path));
    else if (action === 'state') result = validateState(readJson(resolve(path)));
    else if (action === 'requirements') result = requirementsRevision(readFileSync(resolve(path), 'utf8'));
    else if (action === 'identity') result = criterionIdentity(readJson(resolve(path)), Number(extra));
    else if (action === 'scope') result = verifyPublication(resolve(path), readJson(resolve(extra)));
    else throw new Error('Use bootstrap projeto.json | state checkpoint.json | requirements corpo.md | identity item.json sequência | scope repo escopo.json.');
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
