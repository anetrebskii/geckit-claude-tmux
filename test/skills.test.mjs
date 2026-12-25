import assert from 'node:assert/strict'
import test from 'node:test'
import { claudeState, readClaude } from '../src/claude-runtime.mjs'

const call = (id, name, input) => ({ type: 'assistant', uuid: 'a-' + id, message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }] } })
const result = (id, text, error = false) => ({ type: 'user', uuid: 'r-' + id, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: text, is_error: error }] } })

function skills(lines) {
  const state = claudeState('/work/project')
  return lines.flatMap((line) => readClaude(state, line).signals.filter((signal) => signal.kind === 'skill').map((signal) => signal.use))
}

test('reports invoked skills and skill files read, but not failures or other files', () => {
  assert.deepEqual(skills([
    call('t1', 'Skill', { skill: 'create-reels' }), result('t1', 'Launching skill: create-reels'),
    call('t2', 'Skill', { skill: 'twinsai:review-pr' }), result('t2', 'Unknown skill', true),
    call('t3', 'Read', { file_path: '/Users/a/.claude/skills/plan-day/SKILL.md' }), result('t3', '1\t---'),
    call('t4', 'Bash', { command: 'cat skills/edit/SKILL.md && head -5 "/x/skills/my skill/SKILL.md"; grep -n x /y/skills/z/SKILL.md' }), result('t4', 'text'),
    call('t5', 'Read', { file_path: '/work/project/README.md' }), result('t5', 'readme'),
  ]), [
    { id: 't1', name: 'create-reels', source: 'Skill' },
    { id: 't3', name: 'plan-day', source: '/Users/a/.claude/skills/plan-day/SKILL.md', inferred: true },
    { id: 't4:0', name: 'edit', source: '/work/project/skills/edit/SKILL.md', inferred: true },
    { id: 't4:1', name: 'my skill', source: '/x/skills/my skill/SKILL.md', inferred: true },
  ])
})
