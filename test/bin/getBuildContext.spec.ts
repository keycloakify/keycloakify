import * as fs from "fs";
import * as os from "os";
import { join as pathJoin } from "path";
import { it, describe, expect, beforeEach, afterEach } from "vitest";
import { getBuildContext } from "keycloakify/bin/shared/buildContext";

describe("getBuildContext", () => {
    let projectDirPath: string;

    beforeEach(() => {
        projectDirPath = fs.mkdtempSync(pathJoin(os.tmpdir(), "getBuildContext-"));

        const binDirPath = pathJoin(projectDirPath, "node_modules", ".bin");

        fs.mkdirSync(binDirPath, { recursive: true });
        fs.mkdirSync(pathJoin(projectDirPath, "src"));
        fs.writeFileSync(pathJoin(projectDirPath, "package.json"), "{}");
        fs.writeFileSync(pathJoin(projectDirPath, "vite.config.ts"), "");
        fs.writeFileSync(
            pathJoin(binDirPath, "vite"),
            [
                "#!/usr/bin/env node",
                `console.error("Cannot find module './foo' imported from vite.config.ts");`,
                "process.exit(1);"
            ].join("\n"),
            { mode: 0o755 }
        );
    });

    afterEach(() => {
        fs.rmSync(projectDirPath, { recursive: true });
    });

    it("reports why the vite config could not be resolved", () => {
        expect(() => getBuildContext({ projectDirPath })).toThrow(
            "Cannot find module './foo' imported from vite.config.ts"
        );
    });
});
