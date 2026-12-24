/**
 * Keycloak checks the "pattern" validator on the server with
 * Pattern.compile(pattern).matcher(value).matches(), so the pattern is Java syntax
 * and has to match the whole value.
 *
 * Returns undefined when JavaScript could reject a value that Keycloak accepts, the server decides then.
 */
export function getRegExpFromJavaPattern(javaPattern: string): RegExp | undefined {
    // NOTE: \b, \B, \S, \v and && can match less in JavaScript than in Java, and inline flags work differently.
    // \s and \p{Alpha} match more in JavaScript, which is a problem only when they are negated.
    if (/\\[bBSvP]|&&|\(\?[a-z]|(\[\^|\(\?<?!).*\\[sp]/.test(javaPattern)) {
        return undefined;
    }

    // NOTE: Java accepts a backslash before any non alphanumeric character, the "u" flag does not.
    const body = javaPattern.replace(
        /\\([\s\S])/g,
        (escape, c: string, offset: number) =>
            (c === "A" && offset === 0) ||
            ("zZ".includes(c) && offset + 2 === javaPattern.length)
                ? ""
                : /[a-z\d]/i.test(c) || "^$\\.*+?()[]{}|/".includes(c)
                  ? escape
                  : c === "-"
                    ? "\\x2D"
                    : c
    );

    try {
        // NOTE: The "u" flag throws for Java only syntax (\Q, \h, \R, possessive quantifiers, nested classes ...)
        return new RegExp(`^(?:${body})$`, "u");
    } catch {
        return undefined;
    }
}
