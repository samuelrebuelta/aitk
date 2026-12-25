import type { SessionContextBreakdown } from 'claude-code'

import type { Group, GroupId, Item, Part, Snapshot } from '../types'

/** Lo que aitk instaló en Claude Code según su manifiesto. */
export type Toolkit = { agents: string[]; skills: string[] }

export const GROUPS: Record<GroupId, { title: string; hint: string }> = {
  mine: { title: 'Tuyo', hint: '~/.claude, aitk, memoria y ficheros locales' },
  repo: { title: 'Repositorio', hint: 'CLAUDE.md, AGENTS.md y .claude/' },
  external: { title: 'Plugins y MCP', hint: 'skills, agentes y herramientas de terceros' },
  claude: { title: 'Claude y organización', hint: 'system prompt, herramientas integradas y políticas' },
}

export const formatTokens = (n: number) =>
  n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k` : `${Math.round(n)}`

export const tilde = (path: string, home: string) =>
  home && path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path

/** Enlace markdown a un fichero local: en la app un clic lo abre. */
export const fileLink = (path: string, home: string) =>
  `[${tilde(path, home).replace(/[[\]]/g, '\\$&')}](file://${encodeURI(path)})`

const groupOfSource = (source: string, isToolkit: boolean): GroupId => {
  if (isToolkit) return 'mine'
  switch (source) {
    case 'userSettings':
    case 'localSettings':
      return 'mine'
    case 'projectSettings':
      return 'repo'
    case 'plugin':
      return 'external'
    default:
      return 'claude'
  }
}

const groupOfMemory = (type: string): GroupId => {
  switch (type.toLowerCase()) {
    case 'user':
    case 'local':
    case 'automem':
      return 'mine'
    case 'managed':
      return 'claude'
    default:
      return 'repo'
  }
}

/** Dónde vive el fichero de una skill o agente de usuario o de proyecto (el motor no da la ruta). */
const definitionPath = (source: string, home: string, cwd: string, file: string) => {
  const root = source === 'userSettings' ? home : source === 'projectSettings' ? cwd : ''
  return root ? `${root}/.claude/${file}` : undefined
}

const SYSTEM: Record<string, string> = {
  system_prompt: 'System prompt',
  system_tools: 'Herramientas integradas',
}

/** Reparte lo fijo del desglose de /context en grupos que suman exactamente `fixed`. */
const buildGroups = (b: SessionContextBreakdown, fixed: number, home: string, toolkit: Toolkit, cwd: string): Group[] => {
  const items: Record<GroupId, Item[]> = { mine: [], repo: [], external: [], claude: [] }

  for (const file of b.memoryFiles) {
    items[groupOfMemory(file.type)].push({
      kind: 'memoria',
      name: file.path.split('/').pop() ?? file.path,
      path: file.path,
      tokens: file.tokens,
    })
  }
  for (const skill of b.skills?.skillFrontmatter ?? []) {
    const isToolkit = skill.name.startsWith('aitk-') || toolkit.skills.includes(skill.name)
    items[groupOfSource(skill.source, isToolkit)].push({
      kind: 'skill',
      name: skill.name,
      detail: skill.pluginName,
      path: definitionPath(skill.source, home, cwd, `skills/${skill.name}/SKILL.md`),
      tokens: skill.tokens,
    })
  }
  for (const agent of b.agents) {
    items[groupOfSource(agent.source, toolkit.agents.includes(agent.agentType))].push({
      kind: 'agente',
      name: agent.agentType,
      path: definitionPath(agent.source, home, cwd, `agents/${agent.agentType}.md`),
      tokens: agent.tokens,
    })
  }

  // Las herramientas diferidas no ocupan contexto hasta que se cargan.
  const servers = new Map<string, { tools: number; loaded: number; tokens: number }>()
  for (const tool of b.mcpTools) {
    const one = servers.get(tool.serverName) ?? { tools: 0, loaded: 0, tokens: 0 }
    one.tools += 1
    if (tool.isLoaded) {
      one.loaded += 1
      one.tokens += tool.tokens
    }
    servers.set(tool.serverName, one)
  }
  for (const [name, one] of servers) {
    if (!one.loaded) continue
    items.external.push({ kind: 'mcp', name, detail: `${one.loaded} de ${one.tools} herramientas cargadas`, tokens: one.tokens })
  }

  for (const category of b.categories) {
    const name = category.id && SYSTEM[category.id]
    if (name) items.claude.push({ kind: 'sistema', name, tokens: category.tokens })
  }

  // Lo que el motor cuenta y no detalla se enseña, para que las cifras cuadren.
  const listed = Object.values(items).flat().reduce((n, i) => n + i.tokens, 0)
  if (fixed > listed) items.claude.push({ kind: 'sistema', name: 'Sin detallar', tokens: fixed - listed })

  return (Object.keys(GROUPS) as GroupId[])
    .map(id => ({
      id,
      items: items[id].sort((a, z) => z.tokens - a.tokens),
      tokens: items[id].reduce((n, i) => n + i.tokens, 0),
    }))
    .filter(g => g.items.length > 0)
}

/** De qué está hecha la conversación, de mayor a menor. Vacío si el motor no la detalla. */
const buildConversation = (b: SessionContextBreakdown): Part[] => {
  const m = b.messageBreakdown
  if (!m) return []
  const tools = m.toolCallsByType.map(t => ({ name: t.name, tokens: t.callTokens + t.resultTokens }))
  return [
    ...tools,
    { name: 'Respuestas de Claude', tokens: m.assistantMessageTokens },
    { name: 'Tus mensajes', tokens: m.userMessageTokens },
    { name: 'Adjuntos y avisos', tokens: m.attachmentTokens + m.redirectedContextTokens },
  ]
    .filter(p => p.tokens > 0)
    .sort((a, z) => z.tokens - a.tokens)
}

/** Resume el desglose de /context. Función pura. */
export const buildSnapshot = (b: SessionContextBreakdown, home: string, toolkit: Toolkit, cwd = ''): Snapshot => {
  const messages = Math.min(b.totalTokens, b.categories.find(c => c.id === 'messages')?.tokens ?? 0)
  const fixed = b.totalTokens - messages
  return {
    model: b.modelLabel ?? b.model,
    total: b.totalTokens,
    max: b.rawMaxTokens,
    percent: b.percentage,
    fixed,
    messages,
    groups: buildGroups(b, fixed, home, toolkit, cwd),
    conversation: buildConversation(b),
    compactAt: b.isAutoCompactEnabled ? b.autoCompactThreshold : undefined,
    home,
  }
}

const MAX_ROWS = 8

/** Medición en texto que recibe la skill aitk-context-check. */
export const report = (s: Snapshot, growth?: number): string => {
  const row = (name: string, tokens: number) => `- ${name}: ${formatTokens(tokens)}`
  const top = (rows: string[]) => (rows.length > MAX_ROWS ? [...rows.slice(0, MAX_ROWS), `- y ${rows.length - MAX_ROWS} más pequeños`] : rows)
  return [
    '## Medición de esta sesión',
    '',
    'Estimación local de Claude Code, tomada antes de cargar esta skill.',
    '',
    `- Modelo: ${s.model}`,
    `- Ventana: ${s.percent} % usado (${formatTokens(s.total)} de ${formatTokens(s.max)})`,
    `- Fijo, se envía siempre: ${formatTokens(s.fixed)}`,
    `- Conversación: ${formatTokens(s.messages)}`,
    ...(s.compactAt ? [`- Compactación automática a los ${formatTokens(s.compactAt)}`] : ['- Compactación automática: desactivada o sin dato']),
    ...(growth === undefined ? [] : [`- Último turno: ${growth >= 0 ? '+' : '−'}${formatTokens(Math.abs(growth))}`]),
    ...(s.conversation.length ? ['', '### Conversación', '', ...top(s.conversation.map(p => row(p.name, p.tokens)))] : []),
    ...s.groups.flatMap(g => [
      '',
      `### Fijo · ${GROUPS[g.id].title}: ${formatTokens(g.tokens)}`,
      '',
      ...top(g.items.map(i => row(`${i.kind} ${i.path ? tilde(i.path, s.home) : i.name}${i.detail ? ` (${i.detail})` : ''}`, i.tokens))),
    ]),
  ].join('\n')
}
