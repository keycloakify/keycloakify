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

    it.each([
        ["the root of the monorepo", ["yarn.lock"], "original"],
        ["the package", ["packages", "auth", "yarn.lock"], "updated"]
    ])(
        "preserves the links when yarn.lock is at %s",
        async (_, yarnLockPathSegments, expectedYarnLock) => {
            const yarnLockFilePath = pathJoin(monorepoDirPath, ...yarnLockPathSegments);
            const nodeModulesDirPath = pathJoin(packageJsonDirPath, "node_modules");
            const linkedModuleDirPath = pathJoin(monorepoDirPath, ".yarn_home", "linked");

            fs.writeFileSync(yarnLockFilePath, "original");
            fs.writeFileSync(pathJoin(packageJsonDirPath, "package.json"), "{}");
            fs.mkdirSync(linkedModuleDirPath, { recursive: true });
            fs.mkdirSync(nodeModulesDirPath);
            fs.symlinkSync(linkedModuleDirPath, pathJoin(nodeModulesDirPath, "linked"));

            const spawn = vi.mocked(child_process.spawn).getMockImplementation()!;

            vi.mocked(child_process.spawn).mockImplementation(((
                command: string,
                options: { cwd: string }
            ) => {
                const { cwd } = options;

                expect(fs.readFileSync(pathJoin(cwd, "yarn.lock"), "utf8")).toBe(
                    "original"
                );

                fs.writeFileSync(pathJoin(cwd, "yarn.lock"), "updated");

                for (const moduleName of ["linked", "installed"]) {
                    fs.mkdirSync(pathJoin(cwd, "node_modules", moduleName), {
                        recursive: true
                    });
                }

                return (spawn as any)(command, options);
            }) as any);

            await npmInstall({ packageJsonDirPath });

            expect(fs.readlinkSync(pathJoin(nodeModulesDirPath, "linked"))).toBe(
                linkedModuleDirPath
            );
            expect(fs.existsSync(pathJoin(nodeModulesDirPath, "installed"))).toBe(true);
            expect(fs.readFileSync(yarnLockFilePath, "utf8")).toBe(expectedYarnLock);
            expect(fs.existsSync(pathJoin(packageJsonDirPath, "yarn.lock"))).toBe(
                expectedYarnLock === "updated"
            );
            expect(
                vi
                    .mocked(console.log)
                    .mock.calls.some(([message]) =>
                        message.includes(`${yarnLockFilePath} was not updated`)
                    )
            ).toBe(expectedYarnLock === "original");
        }
    );
});
