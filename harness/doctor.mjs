// Diagnóstico de ambiente sob demanda (`doctor`). Responde: "esta máquina e este checkout estão prontos para o Harness?".
// Só LÊ: nunca instala, corrige, autentica nem escreve; não é chamado pelo fluxo de card (nem pelo /develop, nem pelo
// coordenador). Quem o roda é uma pessoa, na adoção, depois de mudar o ambiente ou para investigar uma falha.
//
// Princípios (inspirados em `flutter doctor` e `mise doctor`, sem depender de nenhum dos dois):
//  - um comando, saída legível, cada problema com o conserto indicado; o que não pôde ser verificado é dito, não escondido;
//  - o projeto é a fonte dos requisitos: versões vêm dos manifestos que ele já versiona (global.json, dotnet-tools.json,
//    package.json#packageManager), perguntando à própria ferramenta quando ela sabe aplicar a regra (`dotnet --version` honra
//    global.json); o que nenhum manifesto declara vai em `.agents/project.json` > `doctor.checks` (como `mise doctor project`:
//    comando que sai com 0 = aprovado, `hint` indica o conserto);
//  - uma verificação que falha não interrompe as outras.
// Nada do que é específico de um projeto está aqui: o que vale para todos (pacote, Node do Harness, GitHub, Git) é global.
// Segredos: nenhuma saída de comando é repassada sem `redact`, e nada de configuração de credencial é lido.
//
// Uso (a partir da raiz do projeto): node <instalação>/doctor.mjs [--json] [--root <pasta>]
// Códigos de saída: 0 = sem problemas (pode haver itens não verificados); 1 = ao menos um problema ou erro de uso.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrap } from './runtime.mjs';
import { resolveCommand } from './executor.mjs';

export const OK = 'ok';
export const PROBLEM = 'problem';
export const UNVERIFIED = 'unverified';

// Requisito do próprio Harness (diário do modo controlado usa `node:sqlite`, estável a partir do Node 22.13).
export const MIN_NODE = [22, 13];

const SECRET = /\b(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]+|\b(?:token|authorization|password)\b\s*[=:]\s*\S+/gi;
export const redact = text => String(text ?? '').replace(SECRET, '[omitido]');
const firstLine = text => redact(String(text ?? '').split(/\r?\n/).find(line => line.trim()) ?? '').trim().slice(0, 300);
const AUTH_FAILURE = /gh auth login|not logged in|authentication required|bad credentials|HTTP 401/i;
const NETWORK = /could not resolve|timed? ?out|network|ENOTFOUND|EAI_AGAIN|dial tcp|connection (?:refused|reset)|unable to access/i;

// Executa SEM shell (mesma resolução do executor do pacote: no Windows, `.exe` direto e shim `node <script>.js %*`).
// Devolve {status, stdout, stderr, missing, timedOut}; nunca lança.
export function defaultRun(command, args = [], { cwd, timeout = 30000 } = {}) {
  let file = command;
  let argv = args;
  if (process.platform === 'win32') {
    const found = resolveCommand(command);
    if (!found) return { status: null, stdout: '', stderr: '', missing: true };
    if (found.kind === 'shim') {
      if (!found.script) return { status: null, stdout: '', stderr: `${basename(command)}: shim .cmd fora do padrão "node <script>.js %*"`, missing: false };
      file = process.execPath;
      argv = [found.script, ...args];
    } else file = found.path;
  }
  const result = spawnSync(file, argv, {
    cwd, timeout, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, GH_PROMPT_DISABLED: '1', GIT_TERMINAL_PROMPT: '0', NO_COLOR: '1' },
  });
  return {
    status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '',
    missing: result.error?.code === 'ENOENT', timedOut: result.error?.code === 'ETIMEDOUT',
  };
}

const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
// Primeira sequência numérica com pontos ("PowerShell 7.6.0" -> [7,6,0]); null se não houver.
const parseVersion = value => { const m = /\d+(?:\.\d+)*/.exec(String(value ?? '')); return m ? m[0].split('.').map(Number) : null; };
const compareVersions = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i += 1) { const d = (a[i] ?? 0) - (b[i] ?? 0); if (d) return d; } return 0; };
const compact = value => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null);

export function runDoctor({ root = process.cwd(), project, profile, run = defaultRun, deps = {} } = {}) {
  const checks = [];
  const add = (group, title, status, detail, fix) => { checks.push({ group, title, status, detail: detail ?? null, fix: fix ?? null }); return status; };
  const guard = (group, title, body) => {
    try { body(); } catch (error) { add(group, title, UNVERIFIED, `Falha inesperada ao verificar: ${firstLine(error?.message ?? error)}`); }
  };
  const cmd = (command, args, options = {}) => run(command, args, { cwd: root, ...options });
  const unreachable = result => result.timedOut || NETWORK.test(`${result.stderr}`);
  const projectFile = resolve(root, '.agents/project.json');

  // ---- Instalação do Harness ------------------------------------------------------------------------------------------
  const G_HARNESS = 'Instalação do Harness';
  guard(G_HARNESS, 'Pacote instalado e vínculo do projeto', () => {
    if (!project) {
      try { project = readJson(projectFile); } catch (error) {
        add(G_HARNESS, 'Pacote instalado e vínculo do projeto', PROBLEM, `.agents/project.json ilegível ou ausente (${firstLine(error.message)})`, 'Executar a partir da raiz do projeto (ou --root) e conferir que .agents/project.json existe e é um JSON válido.');
        return;
      }
    }
    try {
      const verified = (deps.verifyInstallation ?? bootstrap)(projectFile);
      add(G_HARNESS, 'Pacote instalado e vínculo do projeto', OK, `revisão ${String(verified.source_revision).slice(0, 12)}, ${verified.files} arquivos íntegros em ${verified.installation}`);
    } catch (error) {
      add(G_HARNESS, 'Pacote instalado e vínculo do projeto', PROBLEM, firstLine(error.message), 'Reinstalar ou atualizar o pacote (instalador do thivalente-skills) e alinhar harness.installation, source_revision e bundle_digest em .agents/project.json. Não editar arquivos do pacote instalado.');
    }
  });
  if (!project) return finish(checks);

  guard(G_HARNESS, 'Node.js do Harness', () => {
    const version = deps.nodeVersion ?? process.versions.node;
    const [major, minor] = version.split('.').map(Number);
    const supported = major > MIN_NODE[0] || (major === MIN_NODE[0] && minor >= MIN_NODE[1]);
    const need = `Node ${MIN_NODE.join('.')} ou superior`;
    if (supported) add(G_HARNESS, 'Node.js do Harness', OK, `Node ${version} (o modo controlado exige ${need}: diário SQLite)`);
    // O diário (node:sqlite) é só do modo controlado; o pacote não declara mínimo para o assistido: sem `develop.run` não há
    // requisito verificável, então não é problema nem aprovação.
    else if (compact(project.develop?.run)) add(G_HARNESS, 'Node.js do Harness', PROBLEM, `Node ${version}; o modo controlado (develop.run) exige ${need}`, `Instalar ${need}.`);
    else add(G_HARNESS, 'Node.js do Harness', UNVERIFIED, `Node ${version}; o pacote só exige ${need} no modo controlado, que este projeto não configura (develop.run). O mínimo do modo assistido não é declarado pelo pacote.`);
  });

  let profileData = profile ?? null;
  let profileNote = null;
  guard(G_HARNESS, 'Arquivos referenciados em .agents/project.json', () => {
    const develop = project.develop ?? {};
    const references = [];
    for (const key of ['bootstrap', 'entry', 'close', 'run', 'profile']) if (compact(develop[key])) references.push([`develop.${key}`, develop[key]]);
    for (const [name, value] of Object.entries(develop.owners ?? {})) if (typeof value === 'string' && /[\\/]/.test(value)) references.push([`develop.owners.${name}`, value]);
    const missing = references.filter(([, path]) => !existsSync(resolve(root, path)));
    if (!profileData && compact(develop.profile) && !missing.some(([key]) => key === 'develop.profile')) {
      try { profileData = readJson(resolve(root, develop.profile)); } catch (error) { profileNote = `perfil ilegível (${firstLine(error.message)})`; }
    }
    if (!compact(develop.profile)) profileNote = 'develop.profile não configurado';
    if (missing.some(([key]) => key === 'develop.profile')) profileNote = 'arquivo do perfil ausente';
    add(G_HARNESS, 'Arquivos referenciados em .agents/project.json', missing.length ? PROBLEM : OK,
      missing.length ? `ausentes: ${missing.map(([key, path]) => `${key} → ${path}`).join('; ')}` : `${references.length} caminhos presentes`,
      missing.length ? 'Restaurar os arquivos ou corrigir os caminhos em .agents/project.json.' : null);
  });

  // ---- Ferramentas exigidas, a partir dos manifestos versionados -------------------------------------------------------
  const G_TOOLS = 'Ferramentas exigidas pelo projeto';
  let manifests = null;
  guard(G_TOOLS, 'Manifestos de versão do repositório', () => {
    const listed = cmd('git', ['ls-files', '-z', '--', ':(glob)**/global.json', ':(glob)**/package.json', ':(glob)**/dotnet-tools.json']);
    if (listed.status !== 0) {
      add(G_TOOLS, 'Manifestos de versão do repositório', UNVERIFIED, `não foi possível listar arquivos versionados (${firstLine(listed.stderr) || 'git indisponível'})`);
      return;
    }
    manifests = listed.stdout.split('\0').filter(Boolean).sort();
  });

  for (const path of manifests?.filter(file => basename(file) === 'global.json') ?? []) {
    const title = `.NET SDK (${path})`;
    guard(G_TOOLS, title, () => {
      const declared = readJson(resolve(root, path)).sdk;
      if (!compact(declared?.version)) return;
      const result = cmd('dotnet', ['--version'], { cwd: resolve(root, dirname(path)) });
      if (result.missing) { add(G_TOOLS, title, PROBLEM, 'dotnet não encontrado no PATH', `Instalar o .NET SDK ${declared.version} (https://dotnet.microsoft.com/download).`); return; }
      if (result.status !== 0) { add(G_TOOLS, title, PROBLEM, `nenhum SDK atende a ${path}: ${firstLine(result.stderr || result.stdout)}`, `Instalar o .NET SDK ${declared.version} (rollForward: ${declared.rollForward ?? 'patch'}) — https://dotnet.microsoft.com/download.`); return; }
      add(G_TOOLS, title, OK, `SDK ${result.stdout.trim()} selecionado (exigido: ${declared.version}, rollForward ${declared.rollForward ?? 'patch'})`);
    });
  }

  for (const path of manifests?.filter(file => basename(file) === 'dotnet-tools.json') ?? []) {
    const title = `Ferramentas locais .NET (${path})`;
    guard(G_TOOLS, title, () => {
      const declared = Object.entries(readJson(resolve(root, path)).tools ?? {});
      if (!declared.length) return;
      // Não há verificação sem efeito colateral que prove a ferramenta utilizável: `dotnet tool list` só LÊ o manifesto e lista a
      // ferramenta mesmo sem ela nunca ter sido restaurada (experimento isolado em docs/DOCTOR.md), e `dotnet tool run` executaria
      // o código da ferramenta. Por isso nunca é aprovada nem reprovada aqui: o diagnóstico só informa o que o manifesto declara.
      add(G_TOOLS, title, UNVERIFIED, `declaradas: ${declared.map(([id, { version }]) => `${id} ${version}`).join(', ')}. O diagnóstico não comprova que estejam restauradas e utilizáveis (\`dotnet tool list\` lê só o manifesto; executá-las seria um efeito colateral).`, '`dotnet tool restore` na raiz do repositório (baixa pacotes; não é feito pelo diagnóstico).');
    });
  }

  for (const path of manifests?.filter(file => basename(file) === 'package.json') ?? []) {
    guard(G_TOOLS, `Gerenciador de pacotes (${path})`, () => {
      const declared = compact(readJson(resolve(root, path)).packageManager);
      if (!declared) return;
      const title = `Gerenciador de pacotes (${path})`;
      const match = /^([a-z][a-z0-9_-]*)@(\d[^+\s]*)(?:\+.+)?$/.exec(declared);
      if (!match) { add(G_TOOLS, title, UNVERIFIED, `packageManager "${firstLine(declared)}" fora do formato nome@versão`); return; }
      const [, name, version] = match;
      // Fora do diretório do projeto: o gerenciador não troca de versão nem baixa nada só por causa do diagnóstico.
      const result = run(name, ['--version'], { cwd: tmpdir(), timeout: 20000 });
      if (result.missing) { add(G_TOOLS, title, PROBLEM, `${name} não encontrado no PATH (declarado: ${name}@${version})`, `Executar \`corepack enable\` e \`corepack prepare ${name}@${version} --activate\`, ou instalar ${name}.`); return; }
      if (result.status !== 0) { add(G_TOOLS, title, UNVERIFIED, `${name} --version falhou: ${firstLine(result.stderr)}`); return; }
      const found = result.stdout.trim().replace(/^v/, '');
      if (found === version) add(G_TOOLS, title, OK, `${name} ${found}`);
      else add(G_TOOLS, title, UNVERIFIED, `${name} ${found} instalado; o projeto declara ${name}@${version}. Gerenciadores como pnpm 10+ e corepack trocam para a versão declarada sozinhos (exige rede na primeira vez), então a diferença não foi tratada como erro.`, `\`corepack prepare ${name}@${version} --activate\`.`);
    });
  }

  guard(G_TOOLS, 'Verificações declaradas pelo projeto', () => {
    const declared = project.doctor?.checks;
    if (declared == null) return;
    if (!Array.isArray(declared)) { add(G_TOOLS, 'Verificações declaradas pelo projeto', UNVERIFIED, 'doctor.checks deve ser uma lista de {name, run, hint}'); return; }
    declared.forEach((entry, index) => {
      const name = compact(entry?.name) ?? `doctor.checks[${index}]`;
      if (!Array.isArray(entry?.run) || !entry.run.length || entry.run.some(part => typeof part !== 'string' || !part)) {
        add(G_TOOLS, name, UNVERIFIED, '`run` deve ser uma lista [comando, ...argumentos] não vazia');
        return;
      }
      const result = cmd(entry.run[0], entry.run.slice(1), { timeout: Number(entry.timeout_ms) > 0 ? Number(entry.timeout_ms) : 15000 });
      const fix = compact(entry.hint) ?? `Instalar ou corrigir \`${entry.run[0]}\`.`;
      if (result.missing) add(G_TOOLS, name, PROBLEM, `${entry.run[0]} não encontrado no PATH`, fix);
      else if (result.timedOut) add(G_TOOLS, name, PROBLEM, `\`${entry.run.join(' ')}\` excedeu o tempo limite`, fix);
      else if (result.status !== 0) add(G_TOOLS, name, PROBLEM, `\`${entry.run.join(' ')}\` saiu com código ${result.status}${firstLine(result.stderr || result.stdout) ? `: ${firstLine(result.stderr || result.stdout)}` : ''}`, fix);
      else if (entry.min_version != null) {
        const required = parseVersion(entry.min_version);
        const found = parseVersion(result.stdout);
        if (!required) add(G_TOOLS, name, UNVERIFIED, `min_version inválida: "${String(entry.min_version).slice(0, 40)}" (use números separados por ponto)`);
        else if (!found) add(G_TOOLS, name, UNVERIFIED, `não foi possível ler a versão na saída de \`${entry.run.join(' ')}\`: ${firstLine(result.stdout)}`, fix);
        else if (compareVersions(found, required) < 0) add(G_TOOLS, name, PROBLEM, `versão ${found.join('.')} instalada; o projeto exige ${required.join('.')} ou superior`, fix);
        else add(G_TOOLS, name, OK, `${firstLine(result.stdout)} (mínimo ${required.join('.')})`);
      }
      else add(G_TOOLS, name, OK, firstLine(result.stdout) || 'comando executado com sucesso');
    });
  });

  // ---- GitHub (provedor de cards, repositório e board) ----------------------------------------------------------------
  const G_GITHUB = 'GitHub: autenticação, repositório e board';
  guard(G_GITHUB, 'Provedor de cards', () => {
    const provider = project.work_items?.provider;
    const repository = compact(project.work_items?.repository);
    if (provider !== 'github-issues' || !repository) {
      add(G_GITHUB, 'Provedor de cards', UNVERIFIED, provider ? `provedor "${provider}" ainda não tem verificação no diagnóstico` : 'work_items.provider/repository não configurados em .agents/project.json');
      return;
    }
    const version = cmd('gh', ['--version']);
    if (version.missing) {
      add(G_GITHUB, 'GitHub CLI (gh)', PROBLEM, 'gh não encontrado no PATH', 'Instalar o GitHub CLI (https://cli.github.com/) e executar `gh auth login`.');
      add(G_GITHUB, 'Acesso ao repositório e ao board', UNVERIFIED, 'depende do gh');
      return;
    }
    add(G_GITHUB, 'GitHub CLI (gh)', OK, firstLine(version.stdout));
    // Uma única consulta prova autenticação e acesso. `gh auth status` não serve: sai com erro se QUALQUER conta/host configurado
    // estiver inválido, mesmo com a conta deste repositório funcionando (falso problema).
    const repo = cmd('gh', ['repo', 'view', repository, '--json', 'nameWithOwner,viewerPermission']);
    if (repo.status !== 0) {
      if (unreachable(repo)) add(G_GITHUB, `Acesso ao repositório ${repository}`, UNVERIFIED, 'sem rede ou tempo esgotado ao consultar o GitHub', 'Repetir com acesso à rede.');
      else if (AUTH_FAILURE.test(repo.stderr)) add(G_GITHUB, 'Autenticação no GitHub', PROBLEM, 'o gh não está autenticado para este repositório', 'Executar `gh auth login` (conta com acesso ao repositório).');
      else add(G_GITHUB, `Acesso ao repositório ${repository}`, PROBLEM, firstLine(repo.stderr), 'Usar uma conta com acesso ao repositório (`gh auth login`) ou conferir work_items.repository.');
      if (repo.status !== 0 && (unreachable(repo) || AUTH_FAILURE.test(repo.stderr))) { add(G_GITHUB, 'Board do projeto', UNVERIFIED, 'depende do acesso ao repositório'); return; }
    } else {
      add(G_GITHUB, 'Autenticação no GitHub', OK, 'gh autenticado (credenciais não exibidas)');
      const permission = JSON.parse(repo.stdout).viewerPermission;
      const writable = ['WRITE', 'MAINTAIN', 'ADMIN'].includes(permission);
      add(G_GITHUB, `Acesso ao repositório ${repository}`, writable ? OK : PROBLEM, `permissão ${permission}${writable ? '' : ' (o fluxo publica branches e comenta nos cards)'}`, writable ? null : 'Obter permissão de escrita no repositório.');
    }

    const board = profileData?.github?.project;
    if (!board?.owner || !board?.number) {
      add(G_GITHUB, 'Board do projeto', UNVERIFIED, profileNote ?? 'perfil sem github.project.owner/number');
      return;
    }
    const fields = cmd('gh', ['project', 'field-list', String(board.number), '--owner', String(board.owner), '--format', 'json']);
    if (fields.status !== 0) {
      const scope = /scope|\bproject\b.*(?:permission|required)/i.test(fields.stderr);
      add(G_GITHUB, `Acesso ao board "${board.name ?? board.number}"`, unreachable(fields) ? UNVERIFIED : PROBLEM, firstLine(fields.stderr) || (fields.timedOut ? 'tempo esgotado ao consultar o board' : 'falha sem mensagem do gh'),
        scope ? 'Executar `gh auth refresh -s project` para conceder o escopo project.' : unreachable(fields) ? 'Repetir com acesso à rede.' : 'Conferir github.project (owner/number) no perfil e a permissão no board.');
      return;
    }
    add(G_GITHUB, `Acesso ao board "${board.name ?? board.number}"`, OK, 'campos do board lidos');
    if (!deps.checkBoard) { add(G_GITHUB, 'Colunas obrigatórias do board', UNVERIFIED, 'o projeto não forneceu verificador das colunas (o --apply as confere ao mover o card)'); return; }
    try {
      deps.checkBoard(board, JSON.parse(fields.stdout));
      add(G_GITHUB, 'Colunas obrigatórias do board', OK, 'dez colunas e IDs conferem com o perfil');
    } catch (error) {
      add(G_GITHUB, 'Colunas obrigatórias do board', PROBLEM, firstLine(error.message), 'Ajustar status_values/status_ids no perfil do projeto ou criar a coluna no board (nunca recriar opções existentes).');
    }
  });

  // ---- Git: remoto, base, identidade e hooks --------------------------------------------------------------------------
  const G_GIT = 'Git';
  guard(G_GIT, 'Repositório Git', () => {
    const top = cmd('git', ['rev-parse', '--show-toplevel']);
    if (top.status !== 0) { add(G_GIT, 'Repositório Git', PROBLEM, 'a pasta não é um repositório Git', 'Executar dentro do checkout do projeto (ou usar --root).'); return; }
    add(G_GIT, 'Repositório Git', OK, 'checkout válido');

    // `origin` é o remoto padrão do pacote (a entrada consulta `origin` e o `gitAdapter` do fechamento publica nele).
    const repository = compact(project.work_items?.repository);
    const origin = cmd('git', ['remote', 'get-url', 'origin']);
    if (origin.status !== 0) add(G_GIT, 'Remoto origin', PROBLEM, 'remoto origin ausente (padrão do pacote para consultar e publicar branches)', 'Configurar o remoto: `git remote add origin <url do repositório>`.');
    else if (!repository) add(G_GIT, 'Remoto origin', UNVERIFIED, 'work_items.repository não configurado: não há com o que comparar');
    else {
      // Só owner/nome vai ao relatório: a URL pode carregar credencial.
      const actual = /[:/]([^/:]+\/[^/]+?)(?:\.git)?\/?$/.exec(origin.stdout.trim())?.[1];
      if (!actual) add(G_GIT, 'Remoto origin', UNVERIFIED, 'o endereço do origin não tem a forma owner/repositório; não foi comparado com work_items.repository');
      else if (actual.toLowerCase() === repository.toLowerCase()) add(G_GIT, 'Remoto origin', OK, `aponta para ${actual}`);
      // Divergência não prova erro: fluxo com fork ou espelho não é verificável aqui e o pacote não o declara nem o proíbe.
      else add(G_GIT, 'Remoto origin', UNVERIFIED, `aponta para ${actual}, e os cards são de ${repository}. A entrada procura branches em origin e os PRs em ${repository}; se origin é um fork ou espelho intencional, nada a corrigir.`, `Se não for intencional: git remote set-url origin <url de ${repository}>.`);
    }

    const base = compact(profileData?.git?.base_branch);
    if (!base) add(G_GIT, 'Branch base de integração', UNVERIFIED, profileNote ?? 'perfil sem git.base_branch');
    else {
      const ref = cmd('git', ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${base}`]);
      add(G_GIT, 'Branch base de integração', ref.status === 0 ? OK : PROBLEM, ref.status === 0 ? `origin/${base} presente` : `origin/${base} ausente neste checkout`, ref.status === 0 ? null : `git fetch origin ${base}`);
    }

    // Fechamento e commits precisam de identidade; vale configuração do Git ou as variáveis que o próprio Git honra.
    const env = deps.env ?? process.env;
    const has = (key, ...variables) => compact(cmd('git', ['config', '--get', key]).stdout) || variables.every(variable => compact(env[variable]));
    const missing = [['user.name', 'GIT_AUTHOR_NAME', 'GIT_COMMITTER_NAME'], ['user.email', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_EMAIL']].filter(([key, ...variables]) => !has(key, ...variables)).map(([key]) => key);
    add(G_GIT, 'Identidade de commit', missing.length ? PROBLEM : OK, missing.length ? `não configurado: ${missing.join(', ')}` : 'nome e e-mail definidos (valores não exibidos)', missing.length ? 'git config --global user.name "Seu Nome" && git config --global user.email "voce@exemplo.com"' : null);
    // Hooks versionados NÃO são verificados aqui: onde ficam (.githooks, husky, outro) é convenção do projeto, não contrato do
    // Harness. O projeto que depende deles os declara em `doctor.checks`.
  });

  return finish(checks);
}

function finish(checks) {
  const summary = { ok: 0, problem: 0, unverified: 0 };
  for (const item of checks) summary[item.status] += 1;
  return { status: summary.problem ? PROBLEM : OK, summary, checks };
}

const LABEL = { [OK]: '[ok]      ', [PROBLEM]: '[PROBLEMA]', [UNVERIFIED]: '[?]       ' };

export function formatReport(report, root = process.cwd()) {
  const lines = [`Diagnóstico do ambiente Harness — ${basename(resolve(root))}`, ''];
  let group = null;
  for (const item of report.checks) {
    if (item.group !== group) { if (group !== null) lines.push(''); group = item.group; lines.push(group); }
    lines.push(`  ${LABEL[item.status]} ${item.title}${item.detail ? ` — ${item.detail}` : ''}`);
    if (item.fix) lines.push(`             ${item.status === UNVERIFIED ? 'Sugestão' : 'Como corrigir'}: ${item.fix}`);
  }
  const { ok, problem, unverified } = report.summary;
  lines.push('', `Resumo: ${ok} aprovada(s), ${problem} problema(s), ${unverified} não verificada(s) ([?] = não foi possível concluir; não é erro).`);
  lines.push(problem ? 'Resultado: há problemas a corrigir antes de iniciar cards neste ambiente.' : 'Resultado: nenhum problema encontrado.');
  return lines.join('\n');
}

export function parseArgs(argv) {
  const options = { json: false, root: null };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--json') options.json = true;
    else if (arg === '--root') {
      if (index + 1 >= argv.length || argv[index + 1].startsWith('--')) throw new Error('--root exige um diretório.');
      options.root = argv[(index += 1)];
    } else throw new Error(`Argumento desconhecido: ${arg}. Uso: doctor [--json] [--root <pasta>].`);
  }
  return options;
}

// Execução de linha de comando; `deps.checkBoard` permite ao projeto ceder o verificador de colunas que ele já possui.
export function main(argv, { root: defaultRoot = process.cwd(), out = console.log, err = console.error, run, deps = {}, project, profile } = {}) {
  let options;
  try { options = parseArgs(argv); } catch (error) { err(error.message); return 1; }
  const root = resolve(options.root ?? defaultRoot);
  if (!existsSync(root)) { err(`Pasta inexistente: ${root}`); return 1; }
  const report = runDoctor({ root, project, profile, run, deps });
  out(options.json ? JSON.stringify(report, null, 2) : formatReport(report, root));
  return report.status === PROBLEM ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
