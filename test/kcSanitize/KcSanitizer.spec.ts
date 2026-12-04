import { describe, it, expect } from "vitest";
import { KcSanitizer } from "keycloakify/lib/kcSanitize/KcSanitizer";
import { decode } from "html-entities";
import DOMPurify from "isomorphic-dompurify";

// Implementation of Keycloak Java method KeycloakSanitizerTest with bunch of more test for p tag styling
// https://github.com/keycloak/keycloak/blob/8ce8a4ba089eef25a0e01f58e09890399477b9ef/services/src/test/java/org/keycloak/theme/KeycloakSanitizerTest.java#L32
describe("KeycloakSanitizerMethod", () => {
    it("should handle escapes correctly", () => {
        let html: string = "";
        let expectedResult: string;

        html =
            "<div class=\"kc-logo-text\"><script>alert('foo');</script><span>Keycloak</span></div>";
        expectedResult = '<div class="kc-logo-text"><span>Keycloak</span></div>';
        assertResult(expectedResult, html);

        html = "<h1>Foo</h1>";
        expectedResult = "<h1>Foo</h1>";
        assertResult(expectedResult, html);

        html =
            '<div class="kc-logo-text"><span>Keycloak</span></div><svg onload=alert(document.cookie);>';
        expectedResult = '<div class="kc-logo-text"><span>Keycloak</span></div>';
        assertResult(expectedResult, html);

        html = "";
        expectedResult = "";
        assertResult(expectedResult, html);
    });

    it("should handle URLs correctly", () => {
        let html: string = "";

        html = "<p><a href='https://localhost'>link</a></p>";
        assertResult('<p><a href="https://localhost" rel="nofollow">link</a></p>', html);

        html = '<p><a href="">link</a></p>';
        assertResult("<p>link</p>", html);

        html = "<p><a href=\"javascript:alert('hello!');\">link</a></p>";
        assertResult("<p>link</p>", html);

        html = '<p><a href="javascript:alert(document.domain);">link</a></p>';
        assertResult("<p>link</p>", html);

        html = '<p><a href="javascript&colon;alert(document.domain);">link</a></p>';
        assertResult("<p>link</p>", html);

        html = '<p><a href="javascript&\0colon;alert(document.domain);">link</a></p>';
        assertResult("<p>link</p>", html);

        html =
            '<p><a href="javascript&amp;amp;\0colon;alert(document.domain);">link</a></p>';
        assertResult("<p>link</p>", html);

        html =
            '<p><a href="javascript&amp;amp;amp;amp;amp;amp;amp;amp;amp;amp;amp;\0colon;alert(document.domain);">link</a></p>';
        assertResult("<p>link</p>", html);

        html = '<p><a href="https://localhost?key=123&msg=abc">link</a></p>';
        assertResult(
            '<p><a href="https://localhost?key=123&msg=abc" rel="nofollow">link</a></p>',
            html
        );

        html =
            "<p><a href='https://localhost?key=123&msg=abc'>link1</a><a href=\"https://localhost?key=abc&msg=123\">link2</a></p>";
        assertResult(
            '<p><a href="https://localhost?key=123&msg=abc" rel="nofollow">link1</a><a href="https://localhost?key=abc&msg=123" rel="nofollow">link2</a></p>',
            html
        );
    });

    it("should handle ordinary texts correctly", () => {
        let html: string = "";

        html = "Some text";
        assertResult("Some text", html);

        html = `text with "double quotation"`;
        assertResult(`text with "double quotation"`, html);

        html = `text with 'single quotation'`;
        assertResult(`text with 'single quotation'`, html);
    });

    it("should handle text styles correctly", () => {
        let html: string = "";

        html = "<p><strong>text</strong></p>";
        assertResult("<p><strong>text</strong></p>", html);

        html = "<p><b>text</b></p>";
        assertResult("<p><b>text</b></p>", html);

        html = `<p class="red"> red text </p>`;
        assertResult(`<p class="red"> red text </p>`, html);

        html = `<p align="center"> <b>red text </b></p>`;
        assertResult(`<p align="center"> <b>red text </b></p>`, html);

        html = `<p align="CenTer"> <b> Case-insensitive</b></p>`;
        assertResult(`<p align="CenTer"> <b> Case-insensitive</b></p>`, html);

        html = `<p align="xyz"> <b>wrong value for align</b></p>`;
        assertResult(`<p> <b>wrong value for align</b></p>`, html);

        html = `<p align="centercenter"> <b>wrong value for align</b></p>`;
        assertResult(`<p> <b>wrong value for align</b></p>`, html);

        html = `<p style="font-size: 20px;">This is a paragraph with larger text.</p>`;
        assertResult(
            `<p style="font-size: 20px;">This is a paragraph with larger text.</p>`,
            html
        );

        html = `<h3> או נושא שתבחר</h3>`;
        assertResult(`<h3> או נושא שתבחר</h3>`, html);

        html = `<br>Line 1<br/>Line 2`;
        assertResult(`<br>Line 1<br>Line 2`, html);

        html = `Line before horizontal rule<hr>Line after horizontal rule`;
        assertResult(`Line before horizontal rule<hr>Line after horizontal rule`, html);
    });

    it("should handle  styles correctly", () => {
        let html = "";
        html = `<table border="5"> </table>`;
        assertResult(`<table border="5"> </table>`, html);

        html = `<table border="xyz"> </table>`;
        assertResult(`<table> </table>`, html);

        html = `<font color = "red"> Content </font>`;
        assertResult(`<font color="red"> Content </font>`, html);
    });

    it('should allow target="_blank"', () => {
        let html = "";

        html = '<a href="https://www.example.org/sub-page">Link text</a>';
        assertResult(
            '<a href="https://www.example.org/sub-page" rel="nofollow">Link text</a>',
            html
        );

        html =
            '<a href="https://www.example.org/terms-of-service" target="_blank">Link text</a>';
        assertResult(
            '<a href="https://www.example.org/terms-of-service" target="_blank" rel="nofollow">Link text</a>',
            html
        );

        html = '<a href="https://www.example.org/sub-page" target="_top">Link text</a>';
        assertResult(
            '<a href="https://www.example.org/sub-page" rel="nofollow">Link text</a>',
            html
        );

        html =
            '<a href="https://www.example.org/sub-page" target="someframe">Link text</a>';
        assertResult(
            '<a href="https://www.example.org/sub-page" rel="nofollow">Link text</a>',
            html
        );
    });

    it("should remove non whitelisted tag without attribute", () => {
        let html = "";
        html = `<a>Tag should be removed</a>`;
        assertResult(`Tag should be removed`, html);
    });

    // https://github.com/keycloakify/keycloakify/issues/1083
    it("should require the whole attribute value to match the pattern", () => {
        assertResult('<img alt="x">', '<img src="javascript:alert(1)" alt="x">');

        assertResult(
            '<img alt="x">',
            '<img src="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+" alt="x">'
        );

        assertResult(
            '<img alt="x">',
            '<img src="https://example.com/x.png\njavascript:1" alt="x">'
        );

        assertResult(
            '<a href="https://example.com" rel="nofollow">x</a>',
            '<a href="https://example.com" name="a b;c">x</a>'
        );

        assertResult(
            '<a href="https://example.com" rel="nofollow">x</a>',
            '<a href="https://example.com" target="_blank x">x</a>'
        );

        assertResult("<b>x</b>", '<b class="x;y">x</b>');

        assertResult("<b>x</b>", '<b lang="en-x">x</b>');

        assertResult('<font color="red">x</font>', '<font color="red">x</font>');

        assertResult("<font>x</font>", '<font color="darkred">x</font>');
    });

    it("should keep the patterns of global attributes", () => {
        assertResult("<span>x</span>", '<span id="x y<z>">x</span>');

        assertResult("<b>x</b>", '<b title="a=b">x</b>');

        assertResult('<span id="kc-message">x</span>', '<span id="kc-message">x</span>');

        assertResult(
            '<b class="kc-note note" title="Step 1: sign in" lang="en">x</b>',
            '<b class="kc-note note" title="Step 1: sign in" lang="en">x</b>'
        );
    });

    it("should not keep id and name values that clobber the DOM", () => {
        assertResult(
            '<img src="https://example.com/x.png">',
            '<img src="https://example.com/x.png" name="cookie">'
        );

        assertResult(
            '<img src="https://example.com/x.png">',
            '<img src="https://example.com/x.png" name="getElementById">'
        );

        assertResult("<span>x</span>", '<span id="getElementById">x</span>');

        assertResult(
            '<img src="https://example.com/x.png" name="logo">',
            '<img src="https://example.com/x.png" name="logo">'
        );
    });

    it("should only allow history.go(-1) in event handlers of links", () => {
        assertResult(
            '<a href="https://example.com" rel="nofollow">x</a>',
            '<a href="https://example.com" onfocus="alert(1)//QhistoryXgo-1E">x</a>'
        );

        assertResult(
            '<a href="https://example.com" rel="nofollow">x</a>',
            '<a href="https://example.com" onclick="history.go(-1);alert(1)">x</a>'
        );

        assertResult(
            '<a href="https://example.com" onfocus="history.go(-1)" rel="nofollow">x</a>',
            '<a href="https://example.com" onfocus="history.go(-1)">x</a>'
        );

        assertResult(
            '<a href="https://example.com" onblur="javascript:history.go(-1)" rel="nofollow">x</a>',
            '<a href="https://example.com" onblur="javascript:history.go(-1)">x</a>'
        );
    });

    it("should register every attribute passed to allowAttributes", () => {
        assertResult(
            '<img src="https://example.com/x.png" border="1" hspace="2" vspace="3" width="10" height="20">',
            '<img src="https://example.com/x.png" border="1" hspace="2" vspace="3" width="10" height="20">'
        );
    });

    it("should keep the markup used by Keycloak messages", () => {
        assertResult(
            '<a href="https://www.example.org/terms" target="_blank" rel="nofollow">terms</a>',
            '<a href="https://www.example.org/terms" target="_blank">terms</a>'
        );

        assertResult(
            '<a href="mailto:help@example.org" rel="nofollow">help</a>',
            '<a href="mailto:help@example.org">help</a>'
        );

        assertResult(
            "Sent to <b>user@example.org</b>.<br> Check your <strong>inbox</strong>",
            "Sent to <b>user@example.org</b>.<br/> Check your <strong>inbox</strong>"
        );

        assertResult(
            '<img src="https://www.example.org/logo.png" alt="Logo">',
            '<img src="https://www.example.org/logo.png" alt="Logo">'
        );

        assertResult(
            '<img src="images/logo.png" alt="Logo">',
            '<img src="images/logo.png" alt="Logo">'
        );

        assertResult(
            '<span id="kc-message">message</span>',
            '<span id="kc-message">message</span>'
        );
    });

    it("should reject a long almost offsite URL without catastrophic backtracking", () => {
        const src = `https://${"a".repeat(10_000)}${" ".repeat(10_000)}<`;
        const start = Date.now();
        assertResult('<img alt="x">', `<img src="${src}" alt="x">`);
        expect(Date.now() - start).toBeLessThan(1000);
    });

    function assertResult(expectedResult: string, html: string): void {
        const result = KcSanitizer.sanitize(html, {
            DOMPurify: DOMPurify as any,
            htmlEntitiesDecode: decode
        });
        expect(result).toBe(expectedResult);
    }
});
