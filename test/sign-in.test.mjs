import assert from 'node:assert/strict'
import test from 'node:test'
import { accountFrom } from '../src/claude-runtime.mjs'
import { checkClaudeCode, plainOutput, readClaudeSignIn, signInWith } from '../src/sign-in.mjs'
import { create } from '../index.mjs'

const link = 'https://claude.ai/oauth/authorize?code=true&client_id=abc&state=xyz'
// What Claude Code 2.1.358 prints for `claude auth login` without a TTY.
const printed = `Opening browser to sign in…\nIf the browser didn't open, visit:\n\x1b]8;;${link}\x07${link}\x1b]8;;\x07\nPaste code here if prompted > `
const refused = "Couldn't log in: That code wasn't accepted. It may be incomplete, expired, already used, or from an earlier sign-in attempt. Sign in again to get a new code."

test('reads the sign-in link after visit: from de-escaped output', () => {
  assert.equal(readClaudeSignIn(plainOutput(printed))?.link, link)
  assert.equal(readClaudeSignIn(plainOutput('Opening browser to sign in…\n')), undefined)
  assert.equal(plainOutput('\x1b[1mbold\x1b[0m'), 'bold')
})

// A stand-in for `claude auth login`: prints the link, accepts "good" and refuses anything else.
const fake = (exit) => ({
  command: process.execPath,
  args: ['-e', `process.stdout.write(${JSON.stringify(printed)}); process.stdin.once('data', (code) => { if (String(code) === 'good\\n') process.exit(0); console.error(${JSON.stringify(refused)}); process.exit(${exit}) })`],
  env: process.env,
  read: readClaudeSignIn,
  asksCode: true,
})

test('hands back the link, writes the pasted code and resolves on exit 0', async () => {
  const signIn = await signInWith(fake(1))
  assert.equal(signIn.link, link)
  assert.equal(signIn.asksCode, true)
  signIn.enter('  good  ')
  await signIn.done
})

test('rejects with the tool\'s last line when the code is refused', async () => {
  const signIn = await signInWith(fake(1))
  signIn.enter('wrong')
  await assert.rejects(signIn.done, { message: refused })
})

test('the provider carries signIn as an own property, so a spread keeps it', () => {
  const provider = create()
  assert.equal(typeof { ...provider }.signIn, 'function')
})

test('reads when the login expires from claude auth status', () => {
  const at = '2027-01-05T10:00:00.000Z'
  assert.equal(accountFrom(JSON.stringify({ loggedIn: true, subscriptionType: 'max', loginExpiresAt: at })).expiresAt, Date.parse(at))
  assert.equal('expiresAt' in accountFrom(JSON.stringify({ loggedIn: true, subscriptionType: 'max' })), false)
  assert.equal('expiresAt' in accountFrom(JSON.stringify({ loggedIn: true, subscriptionType: 'max', loginExpiresAt: 'soon' })), false)
})

test("refuses a Claude code without its # half before sending it", () => {
  assert.match(checkClaudeCode("NgHqygZSxmhYayjE"), /including the # in the middle/);
  assert.equal(checkClaudeCode("kdLxx#bFPs"), undefined);
});
