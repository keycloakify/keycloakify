import { existsSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import propertiesParser from "properties-parser";
import { getLoginThemeProperties } from "keycloakify/bin/keycloakify/generateResources/getLoginThemeProperties";
import { loginThemeAuthCheckerPath } from "keycloakify/bin/shared/loginTheme";

// CI builds the package before running the tests. A source-only checkout has no assets yet.
const resources = join("dist", "res", "public", "keycloakify-dev-resources", "login");
it.runIf(existsSync(resources))(
    "bundles the React session checker without shadowing Keycloak's wallet polling script",
    () => {
        expect(existsSync(join(resources, loginThemeAuthCheckerPath))).toBe(true);
        expect(existsSync(join(resources, "js", "authChecker.js"))).toBe(false);
    }
);

describe("generated login theme properties", () => {
    const properties = propertiesParser.parse(getLoginThemeProperties().join("\n"));

    it("supplies the provider icons Keycloak looks up before rendering login", () => {
        expect(properties).toMatchObject({
            "kcLogoIdP-github": "fa fa-github",
            "kcLogoIdP-google": "fa fa-google",
            "kcLogoIdP-microsoft": "fa fa-windows"
        });
    });

    it("maps the Keycloak 27 base layout to the bundled login card styles", () => {
        expect(properties).toMatchObject({
            kcLogin: "login-pf-page",
            kcLoginHeader: "login-pf-page-header",
            kcLoginMain: "card-pf",
            kcLoginMainHeader: "login-pf-header",
            kcLoginQrCode: "text-center"
        });
    });

    it("styles fallback pages using the theme's own resources", () => {
        expect(properties.stylesCommon).toBeUndefined();
        expect(properties.styles.split(" ")).toEqual([
            "resources-common/node_modules/@patternfly/patternfly/patternfly.min.css",
            "resources-common/node_modules/patternfly/dist/css/patternfly.min.css",
            "resources-common/node_modules/patternfly/dist/css/patternfly-additions.min.css",
            "resources-common/lib/pficon/pficon.css",
            "css/login.css"
        ]);
        expect(properties.kcButtonPrimaryClass).toBe("pf-m-primary");
        expect(properties.kcDarkModeClass).toMatch(/^\S+$/);
        expect(Object.values(properties)).not.toContain("undefined");
    });
});
