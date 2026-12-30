// Copied from GeckIt's client/src/main/sessions/sign-in.ts (Claude parts only). Plugin-owned copy; no host calls.
import { spawn } from "node:child_process";
import { homedir } from "node:os";

const WAIT_LINK = 30000;

/** Escapes, colours and OSC 8 hyperlinks taken out, so a link reads as itself. */
// eslint-disable-next-line no-control-regex
const plainOutput = (text) => text.replace(/\x1b\]8;[^\x07\x1b]*(?:\x07|\x1b\\)/g, "").replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");

/** The last line the tool said that is not a prompt, as its reason for failing. */
const reasonOf = (printed) =>
  plainOutput(printed).split(/\r?\n/).map((line) => line.replace(/^.*?>\s*/, "").trim()).filter((line) => line !== "").at(-1) ?? "The sign-in ended without signing in.";

/** Starts a tool's own sign-in command and hands back its link once printed. */
function signInWith(cli) {
  return new Promise((ready, refuse) => {
    const child = spawn(cli.command, [...cli.args], { cwd: homedir(), env: cli.env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    let printed = "";
    let shown;
    let settle;
    const done = new Promise((ok, fail) => { settle = { ok, fail }; });
    done.catch(() => void 0);
    const waiting = setTimeout(() => { if (shown === void 0) { child.kill(); refuse(new Error("The sign-in page did not come.")); } }, WAIT_LINK);
    const heard = (chunk) => {
      printed += chunk.toString("utf8");
      if (shown !== void 0) return;
      shown = cli.read(plainOutput(printed));
      if (shown === void 0) return;
      clearTimeout(waiting);
      ready({
        ...shown,
        asksCode: cli.asksCode,
        enter: (code) => {
          const refused = cli.check?.(code.trim());
          if (refused !== void 0) throw new Error(refused);
          child.stdin.write(`${code.trim()}\n`);
        },
        done,
        cancel: () => { child.kill(); }
      });
    };
    child.stdout.on("data", heard);
    child.stderr.on("data", heard);
    child.on("error", (error) => { clearTimeout(waiting); refuse(error); settle?.fail(error); });
    child.on("close", (code) => {
      clearTimeout(waiting);
      if (shown === void 0) refuse(new Error(reasonOf(printed)));
      if (code === 0) settle?.ok();
      else settle?.fail(new Error(code === null ? "The sign-in was cancelled." : reasonOf(printed)));
    });
  });
}

/** `claude auth login`: the link after "visit:", and the code the page shows pasted back. */
const readClaudeSignIn = (printed) => {
  const link = /visit:\s*(https:\/\/\S+)/.exec(printed)?.[1];
  return link === void 0 ? void 0 : { link };
};

/** Claude Code answers a code without its `#state` half only by asking again, so it is refused before it is sent. */
const checkClaudeCode = (code) => /^[^#\s]+#[^#\s]+$/.test(code) ? void 0 : "That doesn't look like the full code. Copy all of it, including the # in the middle.";

export { checkClaudeCode, plainOutput, readClaudeSignIn, signInWith };
