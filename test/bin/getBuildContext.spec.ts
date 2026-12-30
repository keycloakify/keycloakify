import * as fs from "fs";
import * as os from "os";
import { join as pathJoin } from "path";
import { it, describe, expect, beforeEach, afterEach } from "vitest";
import { getBuildContext } from "keycloakify/bin/shared/buildContext";
import { VITE_PLUGIN_SUB_SCRIPTS_ENV_NAMES } from "keycloakify/bin/shared/constants";

describe("getBuildContext", () => {
    let projectDirPath: string;

    const writeFakeViteBin = (lines: string[]) =>
        fs.writeFileSync(
            pathJoin(projectDirPath, "node_modules", ".bin", "vite"),
            ["#!/usr/bin/env node", ...lines].join("\n"),
            { mode: 0o755 }
        );

    beforeEach(() => {
        projectDirPath = fs.mkdtempSync(pathJoin(os.tmpdir(), "getBuildContext-"));

        fs.mkdirSync(pathJoin(projectDirPath, "node_modules", ".bin"), {
            recursive: true
        });
        fs.mkdirSync(pathJoin(projectDirPath, "src"));
        fs.writeFileSync(
            pathJoin(projectDirPath, "package.json"),
            JSON.stringify({ dependencies: { keycloakify: "*" } })
        );
        fs.writeFileSync(pathJoin(projectDirPath, "vite.config.ts"), "");
    });

    afterEach(() => {
        fs.rmSync(projectDirPath, { recursive: true });
    });

    it("reports why the vite config could not be resolved", () => {
        writeFakeViteBin([
            `console.error("Cannot find module './foo' imported from vite.config.ts");`,
            "process.exit(1);"
        ]);

        expect(() => getBuildContext({ projectDirPath })).toThrow(
            "Cannot find module './foo' imported from vite.config.ts"
        );
    });

    it("resolves the vite config when a lot is written to stderr", () => {
        const resolvedViteConfig = {
            buildDir: "dist",
            publicDir: "public",
            assetsDir: "assets",
            buildOptions: { accountThemeImplementation: "none" }
        };

        writeFakeViteBin([
            `console.error("x".repeat(2 * 1024 * 1024));`,
            `console.log(${JSON.stringify(
                VITE_PLUGIN_SUB_SCRIPTS_ENV_NAMES.RESOLVE_VITE_CONFIG +
                    JSON.stringify(resolvedViteConfig)
            )});`
        ]);

        expect(getBuildContext({ projectDirPath }).projectBuildDirPath).toBe(
            pathJoin(projectDirPath, "dist")
        );
    });
});
