import type { Attribute } from "keycloakify/login";
import { createGetKcContextMock } from "keycloakify/login/KcContext";
import { getUserProfileApi } from "keycloakify/login/lib/getUserProfileApi";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// The expected results below are what Keycloak's PatternValidator does on the server:
// Pattern.compile(pattern).matcher(value).matches()
describe("getUserProfileApi, pattern validator", () => {
    beforeAll(() => {
        vi.stubGlobal("document", { body: {}, querySelectorAll: () => [] });
        vi.stubGlobal(
            "MutationObserver",
            class {
                observe() {}
                disconnect() {}
            }
        );
    });

    afterAll(() => {
        vi.unstubAllGlobals();
    });

    const cases: { pattern: string; value: string; isValidForKeycloak: boolean }[] = [
        { pattern: "[a-z]+", value: "abc", isValidForKeycloak: true },
        { pattern: "[a-z]+", value: "abc123", isValidForKeycloak: false },
        { pattern: "a|b", value: "ab", isValidForKeycloak: false },
        { pattern: "\\A[a-z]+\\z", value: "abc", isValidForKeycloak: true },
        { pattern: "\\A[a-z]+\\z", value: "abc1", isValidForKeycloak: false },
        { pattern: "[a-z]+\\Z", value: "abc1", isValidForKeycloak: false },
        { pattern: "a\\\\z", value: "a\\z", isValidForKeycloak: true },
        { pattern: "a\\\\z", value: "a", isValidForKeycloak: false },
        { pattern: "\\p{L}+", value: "ünal", isValidForKeycloak: true },
        { pattern: "\\p{L}+", value: "ünal1", isValidForKeycloak: false },
        { pattern: "[\\w\\-.]+", value: "a-b.c", isValidForKeycloak: true },
        { pattern: "[\\w\\-.]+", value: "a b", isValidForKeycloak: false },
        { pattern: "a\\@b", value: "ab", isValidForKeycloak: false },
        { pattern: "a\\-b", value: "ab", isValidForKeycloak: false },
        { pattern: "\\+?[0-9]{10,13}", value: "12345", isValidForKeycloak: false },
        { pattern: "\\p{L}+(?:[ '-]\\p{L}+)*", value: "Ali1", isValidForKeycloak: false },
        {
            pattern: "\\d{4}-\\d{2}-\\d{2}",
            value: "2024-1-31",
            isValidForKeycloak: false
        },
        { pattern: "^foo$|^bar$", value: "foobar", isValidForKeycloak: false },
        {
            pattern: "(?=.*[A-Z])(?=.*\\d).{8,}",
            value: "abcdefg1",
            isValidForKeycloak: false
        }
    ];

    for (const { pattern, value, isValidForKeycloak } of cases) {
        it(`${isValidForKeycloak ? "accepts" : "rejects"} ${JSON.stringify(value)} for pattern ${pattern}`, () => {
            const userProfileApi = createUserProfileApi({ pattern, value });

            expect(userProfileApi.getFormState().isFormSubmittable).toBe(
                isValidForKeycloak
            );
        });
    }

    // The browser can't map these to the same meaning, so it leaves them to the server, which accepts the value.
    const skippedCases: { pattern: string; value: string }[] = [
        // The server accepts this one on Java 17, but not on Java 21
        { pattern: "\\p{L}+\\b", value: "é" },
        { pattern: "\\S+", value: "a\u00a0b" },
        { pattern: "[^\\s@]+@[^\\s@]+", value: "a\u00a0b@c" },
        { pattern: "(?!.*\\s).+", value: "a\u00a0b" },
        { pattern: "(?!.*(a|b)\\s).+", value: "a\u00a0b" },
        { pattern: "(?!.*\\p{Upper}).+", value: "Ünal" },
        { pattern: "[^\\p{Upper}]+", value: "Ünal" },
        { pattern: "\\P{Upper}+", value: "Ünal" },
        { pattern: "(?i)[a-z]+", value: "ABC" },
        { pattern: "[^a&&b]", value: "a" },
        { pattern: "\\v", value: "\n" },
        { pattern: "\\Qa.b\\E", value: "a.b" },
        { pattern: "a++", value: "aaa" },
        { pattern: "(?!a\\z).+", value: "ab" },
        { pattern: ".(?!\\A)b", value: "ab" }
    ];

    for (const { pattern, value } of skippedCases) {
        it(`leaves ${JSON.stringify(value)} for pattern ${pattern} to the server`, () => {
            const userProfileApi = createUserProfileApi({ pattern, value });

            expect(userProfileApi.getFormState().isFormSubmittable).toBe(true);
        });
    }

    it("does not report an error for an empty value when ignore.empty.value is true", () => {
        const userProfileApi = createUserProfileApi({
            pattern: "[a-z]+",
            value: "",
            ignoreEmptyValue: true
        });

        expect(userProfileApi.getFormState().isFormSubmittable).toBe(true);
    });
});

function createUserProfileApi(params: {
    pattern: string;
    value: string;
    ignoreEmptyValue?: boolean;
}) {
    const { pattern, value, ignoreEmptyValue } = params;

    const { getKcContextMock } = createGetKcContextMock({
        kcContextExtension: {},
        kcContextExtensionPerPage: {}
    });

    const kcContext = getKcContextMock({ pageId: "register.ftl" });

    kcContext.profile.attributesByName = {
        code: {
            name: "code",
            displayName: "code",
            required: false,
            readOnly: false,
            value,
            validators: {
                pattern: { pattern, "ignore.empty.value": ignoreEmptyValue }
            },
            annotations: {}
        } satisfies Attribute
    };

    kcContext.messagesPerField.existsError = () => false;
    kcContext.messagesPerField.get = () => "";

    return getUserProfileApi({ kcContext, doMakeUserConfirmPassword: false });
}
