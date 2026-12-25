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
        { pattern: "(a|b)c", value: "acd", isValidForKeycloak: false },
        { pattern: "^foo$|^bar$", value: "foobar", isValidForKeycloak: false },
        { pattern: "\\p{L}+", value: "ünal", isValidForKeycloak: true },
        { pattern: "\\p{L}+", value: "ünal1", isValidForKeycloak: false },
        { pattern: "[\\w\\-.]+", value: "a-b.c", isValidForKeycloak: true },
        { pattern: "[\\w\\-.]+", value: "a b", isValidForKeycloak: false },
        { pattern: "a\\@b", value: "ab", isValidForKeycloak: false },
        { pattern: "a\\-b", value: "ab", isValidForKeycloak: false },
        { pattern: "a\\\\_", value: "a_", isValidForKeycloak: false },
        {
            pattern: "\\^\\$\\\\\\.\\*\\+\\?\\(\\)\\[\\]\\{\\}\\|",
            value: "^$\\.*+?()[]{}|",
            isValidForKeycloak: true
        },
        {
            pattern: "\\^\\$\\\\\\.\\*\\+\\?\\(\\)\\[\\]\\{\\}\\|",
            value: "^$\\x*+?()[]{}|",
            isValidForKeycloak: false
        },
        { pattern: "\\+?[0-9]{10,13}", value: "12345", isValidForKeycloak: false },
        {
            pattern: "\\d{4}-\\d{2}-\\d{2}",
            value: "2024-1-31",
            isValidForKeycloak: false
        },
        {
            pattern: "(?=.*[A-Z])(?=.*\\d).{8,}",
            value: "abcdefg1",
            isValidForKeycloak: false
        },
        {
            pattern: "^[A-Za-z]+(?:[ '-][A-Za-z]+)*$",
            value: "Ali1",
            isValidForKeycloak: false
        },
        { pattern: "([a-z]+ ?)+", value: "1abc", isValidForKeycloak: false },
        // A form submits the line break of a textarea as CRLF
        { pattern: "[a-z]+(?:\\r\\n)?", value: "abc\n", isValidForKeycloak: true }
    ];

    for (const { pattern, value, isValidForKeycloak } of cases) {
        it(`${isValidForKeycloak ? "accepts" : "rejects"} ${JSON.stringify(value)} for pattern ${pattern}`, () => {
            const userProfileApi = createUserProfileApi({ pattern, value });

            expect(userProfileApi.getFormState().isFormSubmittable).toBe(
                isValidForKeycloak
            );
        });
    }

    const skippedCases: { pattern: string; value: string }[] = [
        // The browser can't map these to the same meaning. The server accepts the value.
        { pattern: "\\S+", value: "a\u00a0b" },
        { pattern: "[^\\s@]+@[^\\s@]+", value: "a\u00a0b@c" },
        { pattern: "[^\n\\s]+", value: "a\u00a0b" },
        { pattern: "(?!.*\\s).+", value: "a\u00a0b" },
        { pattern: "(?!.*(a|b)\\s).+", value: "a\u00a0b" },
        { pattern: ".(?<!\\s)", value: "\u00a0" },
        { pattern: "(?!.*\\p{Upper}).+", value: "Ünal" },
        { pattern: "[^\\p{Upper}]+", value: "Ünal" },
        { pattern: "\\P{Upper}+", value: "Ünal" },
        { pattern: "(?i)[a-z]+", value: "ABC" },
        { pattern: "(?i:[^k])", value: "\u212a" },
        { pattern: "[^a&&b]", value: "a" },
        { pattern: "\\v", value: "\n" },
        { pattern: "\\ca", value: "!" },
        { pattern: "\\012", value: "\n" },
        { pattern: "\\A[a-z]+\\z", value: "abc" },
        { pattern: "\\Qa.b\\E", value: "a.b" },
        { pattern: "a++", value: "aaa" },
        // Java keeps the "b" of the first iteration, JavaScript resets the group in the second one
        { pattern: "(a|(b))+\\2c", value: "babc" },
        { pattern: "(?:a|(?<x>b))+\\k<x>c", value: "babc" },
        // The server accepts these two on Java 17, but not on Java 21
        { pattern: "\\p{L}+\\b", value: "é" },
        { pattern: "a\\Bé", value: "aé" },
        // The server rejects these. The browser does not check the end of the value when the pattern has
        // a repeated group, and nothing at all when it has \p, too. That could take exponential time.
        { pattern: "([a-z]+ ?)+", value: "abc1" },
        { pattern: "(a|b)*c", value: "abcd" },
        { pattern: "(ab){1,2}", value: "abx" },
        { pattern: "(\\p{L}+ ?)+\\d", value: "abc" }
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

    it("reports an error for an empty value when ignore.empty.value is not set", () => {
        const userProfileApi = createUserProfileApi({ pattern: "[a-z]+", value: "" });

        expect(userProfileApi.getFormState().isFormSubmittable).toBe(false);
    });

    it("does not check the pattern of a read-only field", () => {
        const userProfileApi = createUserProfileApi({
            pattern: "[a-z]+",
            value: "abc123",
            readOnly: true
        });

        expect(userProfileApi.getFormState().isFormSubmittable).toBe(true);
    });
});

function createUserProfileApi(params: {
    pattern: string;
    value: string;
    ignoreEmptyValue?: boolean;
    readOnly?: boolean;
}) {
    const { pattern, value, ignoreEmptyValue, readOnly = false } = params;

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
            readOnly,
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
