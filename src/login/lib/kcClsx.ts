import { createGetKcClsx } from "keycloakify/lib/getKcClsx";
import { loginThemeDefaultClasses } from "keycloakify/bin/shared/loginTheme";

export type ClassKey = keyof typeof loginThemeDefaultClasses;

export const { getKcClsx } = createGetKcClsx<ClassKey>({
    defaultClasses: loginThemeDefaultClasses
});

export type KcClsx = ReturnType<typeof getKcClsx>["kcClsx"];
