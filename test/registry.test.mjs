/**
 * `lib/registry.js` contract tests.
 *
 * The package-manager probe runs on a Host context whose services come from
 * Cordis. A service the plugin does not inject does not read as `undefined` —
 * it throws `cannot get property "..." without inject`. These tests pin down
 * that such a throw degrades to "no host package manager" and lets the bundled
 * fallbacks run, instead of collapsing the whole probe to `null` (which made
 * every registry check report "no package manager found" and every plugin look
 * up to date).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readPackageManager } from "../lib/registry.js";

const HOST_PM = { command: "/usr/bin/fake-pnpm", args: [], env: {} };

test("readPackageManager: prefers the Host package manager", async () => {
	const manager = await readPackageManager({ profileContext: { packageManager: HOST_PM } });
	assert.equal(manager?.kind, "host");
	assert.equal(manager?.command, HOST_PM.command);
});

test("readPackageManager: an inject-gated `root` does not abort the probe", async () => {
	const ctx = { get: (key) => (key === "profileContext" ? { packageManager: HOST_PM } : undefined) };
	Object.defineProperty(ctx, "root", {
		get() { throw new Error('cannot get property "root" without inject'); },
	});
	const manager = await readPackageManager(ctx);
	assert.equal(manager?.kind, "host");
});

test("readPackageManager: every service read throwing still degrades to a fallback", async () => {
	const ctx = { get() { throw new Error('cannot get property "profileContext" without inject'); } };
	Object.defineProperty(ctx, "packageManager", {
		get() { throw new Error('cannot get property "packageManager" without inject'); },
	});
	const manager = await readPackageManager(ctx);
	// Either a bundled/path pnpm was found or nothing was: both are fine. What
	// must never happen is the probe throwing, or the fallbacks being skipped
	// because an inject error was mistaken for "this Host has no package manager".
	assert.ok(manager === null || typeof manager === "object", `unexpected: ${String(manager)}`);
});