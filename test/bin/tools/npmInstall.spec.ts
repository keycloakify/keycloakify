import * as child_process from "child_process";
import * as fs from "fs";
import * as os from "os";
import { EventEmitter } from "events";
import { join as pathJoin } from "path";
import { it, describe, expect, vi, beforeEach, afterEach } from "vitest";
import { npmInstall } from "keycloakify/bin/tools/npmInstall";

vi.mock("child_process", async () => ({
    ...(await vi.importActual<typeof import("child_process")>("child_process")),
    spawn: vi.fn()
}));

describe("npmInstall", () => {
    let monorepoDirPath: string;
    let packageJsonDirPath: string;

    beforeEach(() => {
        monorepoDirPath = fs.mkdtempSync(pathJoin(os.tmpdir(), "npmInstall-"));
        packageJsonDirPath = pathJoin(monorepoDirPath, "packages", "auth");
        fs.mkdirSync(packageJsonDirPath, { recursive: true });

        vi.spyOn(process, "cwd").mockReturnValue(packageJsonDirPath);
        vi.spyOn(console, "log").mockImplementation(() => {});
        vi.mocked(child_process.spawn).mockImplementation(() => {
            const child = Object.assign(new EventEmitter(), {
                stdout: new EventEmitter(),
                stderr: new EventEmitter()
            });

            setImmediate(() => child.emit("exit", 0));

            return child as any;
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        fs.rmSync(monorepoDirPath, { recursive: true });
    });

    it.each([
        ["yarn.lock", "yarn install"],
        ["package-lock.json", "npm install --force"],
        ["pnpm-lock.yaml", "pnpm install"],
        ["bun.lock", "bun install"]
    ])("finds %s at the root of the monorepo", async (lockFileBasename, command) => {
        fs.writeFileSync(pathJoin(monorepoDirPath, lockFileBasename), "");

        await npmInstall({ packageJsonDirPath });

        expect(child_process.spawn).toHaveBeenCalledWith(
            command,
            expect.objectContaining({ cwd: packageJsonDirPath })
        );
    });

    it("gives priority to the lock file of the package", async () => {
        fs.writeFileSync(pathJoin(monorepoDirPath, "yarn.lock"), "");
        fs.writeFileSync(pathJoin(packageJsonDirPath, "pnpm-lock.yaml"), "");

        await npmInstall({ packageJsonDirPath });

        expect(child_process.spawn).toHaveBeenCalledWith(
            "pnpm install",
            expect.objectContaining({ cwd: packageJsonDirPath })
        );
    });
});
