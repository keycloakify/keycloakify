import type { BuildContext } from "../shared/buildContext";
import { getExtensionModuleMetas, computeHash } from "./extensionModuleMeta";
import { installExtensionModulesPeerDependencies } from "./installExtensionModulesPeerDependencies";
import {
    readManagedGitignoresFile,
    writeManagedGitignoreFiles
} from "./managedGitignoreFiles";
import { dirname as pathDirname } from "path";
import { join as pathJoin } from "path";
import { existsAsync } from "../tools/fs.existsAsync";
import { isInside } from "../tools/isInside";
import * as fsPr from "fs/promises";
import { getIsKnownByGit, untrackFromGit } from "../tools/gitUtils";
import { command as updateKcGenCommand } from "../update-kc-gen";
import { getBuildContext } from "../shared/buildContext";
import { KEYCLOAK_THEME } from "../shared/constants";
import { same } from "evt/tools/inDepth/same";

export async function command(params: { buildContext: BuildContext }) {
    const { buildContext } = params;

    const extensionModuleMetas = await getExtensionModuleMetas({ buildContext });

    await installExtensionModulesPeerDependencies({
        buildContext,
        extensionModuleMetas
    });

    const { ownedFilesRelativePaths, syncedFilesRelativePaths } =
        await readManagedGitignoresFile({
            buildContext
        });

    // Delete the files that an extension module used to provide and no longer does.
    for (const { isPublic, fileRelativePath } of syncedFilesRelativePaths) {
        if (
            extensionModuleMetas.some(({ files }) =>
                files.some(
                    file =>
                        file.isPublic === isPublic &&
                        file.fileRelativePath === fileRelativePath
                )
            )
        ) {
            continue;
        }

        const dirPath_ctx = isPublic
            ? pathJoin(buildContext.publicDirPath, KEYCLOAK_THEME)
            : buildContext.themeSrcDirPath;

        const filePath = pathJoin(dirPath_ctx, fileRelativePath);

        if (!isInside({ dirPath: dirPath_ctx, filePath })) {
            continue;
        }

        if (!(await existsAsync(filePath))) {
            continue;
        }

        await fsPr.rm(filePath);

        // Delete the directories left empty.
        for (
            let dirPath = pathDirname(filePath);
            dirPath !== dirPath_ctx;
            dirPath = pathDirname(dirPath)
        ) {
            if ((await fsPr.readdir(dirPath)).length !== 0) {
                break;
            }

            await fsPr.rmdir(dirPath);
        }
    }

    await writeManagedGitignoreFiles({
        buildContext,
        ownedFilesRelativePaths,
        extensionModuleMetas
    });

    await Promise.all(
        extensionModuleMetas
            .map(extensionModuleMeta =>
                Promise.all(
                    extensionModuleMeta.files.map(
                        async ({
                            isPublic,
                            fileRelativePath,
                            copyableFilePath,
                            hash
                        }) => {
                            if (
                                ownedFilesRelativePaths.some(entry =>
                                    same(entry, { isPublic, fileRelativePath })
                                )
                            ) {
                                return;
                            }

                            const destFilePath = pathJoin(
                                isPublic
                                    ? pathJoin(buildContext.publicDirPath, KEYCLOAK_THEME)
                                    : buildContext.themeSrcDirPath,
                                fileRelativePath
                            );

                            const doesFileExist = await existsAsync(destFilePath);

                            skip_condition: {
                                if (!doesFileExist) {
                                    break skip_condition;
                                }

                                const destFileHash = computeHash(
                                    await fsPr.readFile(destFilePath)
                                );

                                if (destFileHash !== hash) {
                                    break skip_condition;
                                }

                                return;
                            }

                            if (await getIsKnownByGit({ filePath: destFilePath })) {
                                await untrackFromGit({
                                    filePath: destFilePath
                                });
                            }

                            {
                                const dirName = pathDirname(destFilePath);

                                if (!(await existsAsync(dirName))) {
                                    await fsPr.mkdir(dirName, { recursive: true });
                                }
                            }

                            await fsPr.copyFile(copyableFilePath, destFilePath);
                        }
                    )
                )
            )
            .flat()
    );

    await updateKcGenCommand({
        buildContext: getBuildContext({
            projectDirPath: buildContext.projectDirPath
        })
    });
}
