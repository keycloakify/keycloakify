/**
 * Keycloak checks the "pattern" validator on the server with
 * Pattern.compile(pattern).matcher(value).matches(), so the pattern is Java syntax
 * and has to match the whole value.
 *
 * Returns undefined when the pattern can't be checked in the browser, the server decides then.
 */
export function getRegExpFromJavaPattern(javaPattern: string): RegExp | undefined {
    // NOTE: \b, \B, \S, \P, \v, \c, && and back references can match less in JavaScript than in
    // Java, and inline flags work differently. \s and \p{Alpha} match more in JavaScript, which is
    // a problem only when they are negated.
    if (/\\[bBSPvck1-9]|&&|\(\?[a-z]|(\[\^|\(\?<?!)[\s\S]*\\[sp]/.test(javaPattern)) {
        return undefined;
    }

    // NOTE: With a repeated group, like in ([a-z]+ ?)+, JavaScript can need exponential time to find
    // out that a value does not match. The "$" and the "u" flag added below can cause that for a
    // pattern that is fast without them. So "$" is not added then, and a pattern with \p, which
    // needs the "u" flag, is left to the server.
    const hasRepeatedGroup = /\)[+*{]/.test(javaPattern);

    if (hasRepeatedGroup && /\\p/.test(javaPattern)) {
        return undefined;
    }

    // NOTE: Java accepts a backslash before any non alphanumeric character, the "u" flag does not.
    const body = javaPattern.replace(/\\([\s\S])/g, (escape, c: string) =>
        /[a-z\d^$\\.*+?()[\]{}|]/i.test(c) ? escape : c === "-" ? "\\x2D" : c
    );

    try {
        // NOTE: The "u" flag throws for Java only syntax (\A, \z, \Q, \h, \R, a++, nested classes ...)
        return new RegExp(`^(?:${body})${hasRepeatedGroup ? "" : "$"}`, "u");
    } catch {
        return undefined;
    }
}
