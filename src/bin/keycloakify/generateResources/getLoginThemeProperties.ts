import { WELL_KNOWN_DIRECTORY_BASE_NAME } from "../../shared/constants";
import {
    loginThemeCommonStyles,
    loginThemeDefaultClasses,
    loginThemeStyle
} from "../../shared/loginTheme";

// Keycloak 27 removed the "keycloak" login parent. Keycloak still reads
// kcLogoIdP-* to populate social.providers[].iconClasses before React runs.
export function getLoginThemeProperties(): string[] {
    // Native FreeMarker pages use styles relative to this theme. stylesCommon
    // would look for the old PatternFly files on the server instead.
    const styles = [
        ...loginThemeCommonStyles.map(
            path => `${WELL_KNOWN_DIRECTORY_BASE_NAME.RESOURCES_COMMON}/${path}`
        ),
        loginThemeStyle
    ];

    return [
        "import=common/keycloak",
        "meta=viewport==width=device-width,initial-scale=1",
        `styles=${styles.join(" ")}`,
        "kcDarkModeClass=pf-v6-theme-dark",
        // Keycloak 27's base layout uses new property names for the login card.
        `kcLogin=${loginThemeDefaultClasses.kcLoginClass}`,
        `kcLoginHeader=${loginThemeDefaultClasses.kcHeaderClass}`,
        `kcLoginMain=${loginThemeDefaultClasses.kcFormCardClass}`,
        `kcLoginMainHeader=${loginThemeDefaultClasses.kcFormHeaderClass}`,
        "kcLoginQrCode=text-center",
        "kcAuthenticatorRecoveryAuthnCodesClass=fa fa-list list-view-pf-icon-lg",
        "kcFormSocialAccountListButtonDisabledClass=pf-m-aria-disabled",
        ...Object.entries(loginThemeDefaultClasses).flatMap(([key, value]) =>
            value === undefined ? [] : [`${key}=${value}`]
        )
    ];
}
