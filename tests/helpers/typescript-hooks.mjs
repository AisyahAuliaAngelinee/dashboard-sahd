// Lets tests import the server's TypeScript modules directly: resolves "@/..." and extensionless paths.
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = new URL("../../", import.meta.url);
const mocks = (globalThis.sahdTestMocks = new Map());

/** Replaces a module ("server/auth/member" or "next/cache") for everything imported afterwards. */
export function mock(name, exports) {
	mocks.set(name, exports);
}
const mockedModule = (name) =>
	"data:text/javascript," +
	encodeURIComponent(
		`const m = globalThis.sahdTestMocks.get(${JSON.stringify(name)});` +
			Object.keys(mocks.get(name))
				.map((key) => `export const ${key} = (...args) => m.${key}(...args);`)
				.join(""),
	);
registerHooks({
	resolve(specifier, context, next) {
		if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
		const local = specifier.startsWith("@/")
			? new URL(specifier.slice(2), root)
			: specifier.startsWith(".") && context.parentURL?.startsWith("file:")
				? new URL(specifier, context.parentURL)
				: null;
		const name = local ? local.href.slice(root.href.length) : specifier;
		if (mocks.has(name)) return { url: mockedModule(name), shortCircuit: true };
		const file = local && new URL(`${local.href}.ts`);
		return file && existsSync(file) ? { url: file.href, shortCircuit: true } : next(specifier, context);
	},
	load(url, context, next) {
		if (!url.startsWith(root.href) || !url.endsWith(".ts")) return next(url, context);
		const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), {
			compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
		});
		return { format: "module", source: outputText, shortCircuit: true };
	},
});
