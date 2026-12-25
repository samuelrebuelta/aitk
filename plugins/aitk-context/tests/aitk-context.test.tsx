import type { CommandRunInput, On, SessionContextBreakdown, TurnCompleteInput } from 'claude-code'
import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'aitk-context',
  component: 'Pane',
  requestId: 'aitk-context',
  props: {
    title: 'Contexto de la sesión',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const HOME = '/home/user'
const used = (id: 'system_prompt' | 'system_tools' | 'messages', tokens: number) =>
  ({ id, name: id, tokens, color: 'x', isDeferred: false, kind: 'used' }) as const

const BREAKDOWN: SessionContextBreakdown = {
  categories: [used('system_prompt', 3000), used('system_tools', 9000), used('messages', 20000)],
  totalTokens: 40000,
  maxTokens: 200000,
  rawMaxTokens: 200000,
  autocompactSource: 'model-default',
  percentage: 20,
  gridRows: [],
  model: 'claude-opus-5-5',
  modelLabel: 'Opus 5.5',
  memoryFiles: [
    { path: `${HOME}/.claude/CLAUDE.md`, type: 'User', tokens: 900 },
    { path: `${HOME}/.aitk/generated/claude/instructions.md`, type: 'User', tokens: 1200 },
    { path: '/repo/CLAUDE.md', type: 'Project', tokens: 400 },
    { path: '/repo/CLAUDE.local.md', type: 'Local', tokens: 150 },
  ],
  mcpTools: [
    { name: 'mcp__notion__search', serverName: 'notion', tokens: 300, isLoaded: true },
    { name: 'mcp__notion__fetch', serverName: 'notion', tokens: 200, isLoaded: false },
    { name: 'mcp__github__pr', serverName: 'github', tokens: 700, isLoaded: false },
  ],
  agents: [{ agentType: 'repo-helper', source: 'projectSettings', tokens: 60 }],
  skills: {
    totalSkills: 3,
    includedSkills: 3,
    tokens: 300,
    skillFrontmatter: [
      { name: 'aitk-debug', source: 'userSettings', tokens: 100 },
      { name: 'deploy', source: 'projectSettings', tokens: 100 },
      { name: 'design:ux-copy', source: 'plugin', pluginName: 'design', tokens: 100 },
    ],
  },
  messageBreakdown: {
    toolCallTokens: 1000,
    toolResultTokens: 14000,
    attachmentTokens: 500,
    assistantMessageTokens: 3000,
    userMessageTokens: 1500,
    redirectedContextTokens: 0,
    unattributedTokens: 0,
    toolCallsByType: [
      { name: 'Read', callTokens: 400, resultTokens: 11000 },
      { name: 'Bash', callTokens: 600, resultTokens: 3000 },
    ],
    attachmentsByType: [],
  },
  autoCompactThreshold: 167000,
  isAutoCompactEnabled: true,
  apiUsage: null,
}

/** Lo que hay debajo del plugin: `current` permite cambiar la medición a mitad de un test. */
const engine = (on: On, current: { breakdown?: SessionContextBreakdown }) => {
  const seen = { opened: [] as string[], filled: [] as string[], measured: 0 }
  on('command.register', () => ({ value: { command: 'aitk-context-panel' } }))
  on('ui.open', (_, e) => {
    seen.opened.push(e.id)
    return { value: { isPlaced: true } }
  })
  on('prompt.fill', (_, e) => {
    seen.filled.push(e.text)
    return { isFilled: true }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => {
    seen.measured += 1
    return { value: { startedAt: 0, context: { window: 200000, breakdown: current.breakdown }, rateLimits: [] } }
  })
  on('skill.prompt', (_, e) => ({ text: e.text }))
  on('env.get', () => ({ value: HOME }))
  on('fs.read', () => ({ value: '{"items":[]}' }))
  on('fs.exists', () => ({ value: true }))
  on('session.cwd', () => ({ value: '/repo' }))
  return seen
}

const OPEN = { command: 'aitk-context-panel', args: '' } as CommandRunInput
const START = { cwd: '/repo', surface: 'desktop', isInteractive: true } as const
const SKILL = { skill: 'aitk-context-check', text: 'Cuerpo', frontmatter: {}, source: 'userSettings' } as const

test('no mide ni abre nada hasta que se pide', async ($, on) => {
  const seen = engine(on, { breakdown: BREAKDOWN })
  await $.session.start(START)
  expect(seen.opened.length).toBe(0)
  expect(seen.measured).toBe(0)
})

test('fijo y conversación suman el total en todas las superficies', async ($, on) => {
  engine(on, { breakdown: BREAKDOWN })
  await $.session.start(START)
  await $.command.run(OPEN)
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /20 % · 40k de 200k/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /fijo 20k.*conversación 20k/ })).toBeDefined()
    expect(await ui.find({ key: 'group-mine' })).toBeDefined()
    await ui.unmount()
  }
})

test('despliega el detalle por origen, con enlaces y lo no detallado', async ($, on) => {
  engine(on, { breakdown: BREAKDOWN })
  await $.session.start(START)
  await $.command.run(OPEN)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Markdown' })).toBeUndefined()
  await ui.press({ key: 'group-mine' })
  const link = await ui.find({ type: 'Markdown', text: /aitk-debug/ })
  expect(link?.text).toContain('(file:///home/user/.claude/skills/aitk-debug/SKILL.md)')
  await ui.press({ key: 'group-claude' })
  // 20000 fijos − 15310 detallados
  expect(await ui.find({ type: 'Text', text: /Sin detallar 4\.7k/ })).toBeDefined()
  await ui.press({ key: 'group-external' })
  expect(await ui.find({ type: 'Text', text: /1 de 2 herramientas cargadas/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /github/ })).toBeUndefined()
  await ui.press({ key: 'group-messages' })
  expect(await ui.find({ type: 'Text', text: /Read 11k/ })).toBeDefined()
  await ui.press({ key: 'group-messages' })
  expect(await ui.find({ type: 'Text', text: /Read 11k/ })).toBeUndefined()
  await ui.unmount()
})

test('enseña cuánto creció el último turno y lo olvida al compactar', async ($, on) => {
  const current = { breakdown: BREAKDOWN }
  engine(on, current)
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('session.compact', (_, e) => ({ messages: e.messages }))
  await $.session.start(START)
  await $.command.run(OPEN)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /último turno/ })).toBeUndefined()
  current.breakdown = { ...BREAKDOWN, totalTokens: 49000 }
  await $.turn.complete({ answer: '' } as TurnCompleteInput)
  expect(await ui.find({ type: 'Text', text: /último turno \+9\.0k/ })).toBeDefined()
  await $.session.compact({ trigger: 'manual', messages: [{ role: 'user', text: 'resumen', toolUses: [] }] })
  expect(await ui.find({ type: 'Text', text: /último turno/ })).toBeUndefined()
  await ui.unmount()
})

test('el botón deja la skill escrita sin enviarla', async ($, on) => {
  const seen = engine(on, { breakdown: BREAKDOWN })
  await $.session.start(START)
  await $.command.run(OPEN)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'diagnose' })
  expect(seen.filled).toEqual(['/aitk-context-check'])
  await ui.unmount()
})

test('la skill recibe la medición aunque el panel no se haya abierto', async ($, on) => {
  engine(on, { breakdown: BREAKDOWN })
  await $.session.start(START)
  const { text } = await $.skill.prompt(SKILL)
  expect(text).toContain('Cuerpo')
  expect(text).toContain('## Medición de esta sesión')
  expect(text).toContain('- Ventana: 20 % usado (40k de 200k)')
  expect(text).toContain('- Read: 11k')
  expect(text).toContain('- memoria ~/.claude/CLAUDE.md: 900')
})

test('sin desglose, la skill llega intacta; otras skills no se tocan', async ($, on) => {
  const current: { breakdown?: SessionContextBreakdown } = {}
  engine(on, current)
  await $.session.start(START)
  expect((await $.skill.prompt(SKILL)).text).toBe('Cuerpo')
  current.breakdown = BREAKDOWN
  expect((await $.skill.prompt({ ...SKILL, skill: 'deploy' })).text).toBe('Cuerpo')
})
