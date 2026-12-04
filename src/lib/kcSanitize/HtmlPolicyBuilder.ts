import { DOMPurify } from "keycloakify/tools/vendor/dompurify";

type TagType = {
    name: string;
    attributes: AttributeType[];
};
type AttributeType = {
    name: string;
    matchRegex?: RegExp;
    matchFunction?: (value: string) => boolean;
};

// implementation for org.owasp.html.HtmlPolicyBuilder
// https://www.javadoc.io/static/com.googlecode.owasp-java-html-sanitizer/owasp-java-html-sanitizer/20160628.1/index.html?org/owasp/html/HtmlPolicyBuilder.html
// It supports the methods that KCSanitizerPolicy needs and nothing more

// Like Java's Matcher.matches(), the whole value has to match, not only a part of it
export function toFullMatchRegExp(pattern: RegExp): RegExp {
    return new RegExp(`^(?:${pattern.source})$`, pattern.flags.replace(/[gy]/g, ""));
}

export class HtmlPolicyBuilder {
    private globalAttributesAllowed: Set<AttributeType> = new Set();
    private tagsAllowed: Map<string, TagType> = new Map();
    private tagsAllowedWithNoAttribute: Set<string> = new Set();
    private currentAttributes: AttributeType[] = [];
    private isStylingAllowed: boolean = false;
    private allowedProtocols: Set<string> = new Set();
    private enforceRelNofollow: boolean = false;
    private DOMPurify: typeof DOMPurify;

    // add a constructor
    constructor(
        dependencyInjections: Partial<{
            DOMPurify: typeof DOMPurify;
        }>
    ) {
        this.DOMPurify = dependencyInjections.DOMPurify ?? DOMPurify;
    }

    allowWithoutAttributes(tag: string): this {
        this.tagsAllowedWithNoAttribute.add(tag.toLowerCase());
        return this;
    }

    // Adds the attributes for validation
    allowAttributes(...args: string[]): this {
        this.currentAttributes = args.map(attr => ({ name: attr })); // Default regex, will be set later
        return this;
    }

    // Matching regex for value of allowed attributes
    matching(matchingPattern: RegExp | ((value: string) => boolean)): this {
        this.currentAttributes.forEach(attribute => {
            if (matchingPattern instanceof RegExp) {
                attribute.matchRegex = toFullMatchRegExp(matchingPattern);
            } else {
                attribute.matchFunction = matchingPattern;
            }
        });
        return this;
    }

    // Make attributes in prev call global
    globally(): this {
        this.currentAttributes.forEach(attribute => {
            this.globalAttributesAllowed.add(attribute);
        });
        this.currentAttributes = []; // Reset after global application
        return this;
    }

    // Allow styling globally
    allowStyling(): this {
        this.isStylingAllowed = true;
        return this;
    }

    // Save attributes for specific tag
    onElements(...tags: string[]): this {
        if (this.currentAttributes.length) {
            tags.forEach(tag => {
                const element = this.tagsAllowed.get(tag) || {
                    name: tag,
                    attributes: []
                };
                element.attributes.push(...this.currentAttributes);
                this.tagsAllowed.set(tag, element);
            });
            this.currentAttributes = []; // Reset after applying to elements
        }
        return this;
    }

    // Make specific tag allowed
    allowElements(...tags: string[]): this {
        tags.forEach(tag => {
            if (!this.tagsAllowed.has(tag)) {
                this.tagsAllowed.set(tag, { name: tag, attributes: [] });
            }
        });
        return this;
    }

    // Handle rel=nofollow on links
    requireRelNofollowOnLinks(): this {
        this.enforceRelNofollow = true;
        return this;
    }

    // Allow standard URL protocols (could include further implementation)
    allowStandardUrlProtocols(): this {
        this.allowedProtocols.add("http");
        this.allowedProtocols.add("https");
        this.allowedProtocols.add("mailto");
        this.allowedProtocols.add("tel");
        return this;
    }

    apply(html: string): string {
        //Clear all previous configs first ( in case we used DOMPurify somewhere else )
        this.DOMPurify.clearConfig();
        this.DOMPurify.removeAllHooks();
        this.setupHooks();
        return this.DOMPurify.sanitize(html, {
            ALLOWED_TAGS: Array.from(this.tagsAllowed.keys()),
            ALLOWED_ATTR: this.getAllowedAttributes(),
            ALLOWED_URI_REGEXP: this.getAllowedUriRegexp(),
            ADD_TAGS: this.isStylingAllowed ? ["style"] : [],
            ADD_ATTR: this.isStylingAllowed ? ["style"] : []
        });
    }

    private setupHooks(): void {
        // Check allowed attribute and global attributes and it doesnt exist in them remove it
        this.DOMPurify.addHook("uponSanitizeAttribute", (currentNode, hookEvent) => {
            if (!hookEvent) return;

            const tagName = currentNode.tagName.toLowerCase();
            const allowedAttributes = this.tagsAllowed.get(tagName)?.attributes || [];

            //Add global attributes to allowed attributes
            this.globalAttributesAllowed.forEach(attribute => {
                allowedAttributes.push(attribute);
            });

            //Add style attribute to allowed attributes
            if (this.isStylingAllowed) {
                let styleAttribute: AttributeType = { name: "style", matchRegex: /.*/ };
                allowedAttributes.push(styleAttribute);
            }

            // Check if the attribute is allowed
            if (!allowedAttributes.some(attr => attr.name === hookEvent.attrName)) {
                hookEvent.forceKeepAttr = false;
                hookEvent.keepAttr = false;
                currentNode.removeAttribute(hookEvent.attrName);
                return;
            } else {
                const attributeType = allowedAttributes.find(
                    attr => attr.name === hookEvent.attrName
                );
                if (attributeType) {
                    //Check if attribute value is allowed
                    if (
                        attributeType.matchRegex &&
                        !attributeType.matchRegex.test(hookEvent.attrValue)
                    ) {
                        hookEvent.forceKeepAttr = false;
                        hookEvent.keepAttr = false;
                        currentNode.removeAttribute(hookEvent.attrName);
                        return;
                    }
                    if (
                        attributeType.matchFunction &&
                        !attributeType.matchFunction(hookEvent.attrValue)
                    ) {
                        hookEvent.forceKeepAttr = false;
                        hookEvent.keepAttr = false;
                        currentNode.removeAttribute(hookEvent.attrName);
                        return;
                    }
                }
            }
            // both attribute and value already checked so they should be ok
            // set forceKeep to true to make sure next hooks won't delete them
            // except for href that we will check later, and id and name
            // that DOMPurify checks against DOM clobbering (e.g. name="cookie")
            if (!["href", "id", "name"].includes(hookEvent.attrName)) {
                hookEvent.keepAttr = true;
                hookEvent.forceKeepAttr = true;
            }
        });

        this.DOMPurify.addHook("afterSanitizeAttributes", currentNode => {
            // if tag is not allowed to have no attribute then remove it completely
            if (
                currentNode.attributes.length == 0 &&
                currentNode.childNodes.length == 0
            ) {
                const tag = currentNode.tagName.toLowerCase();
                if (
                    // see OWASP Java HTML Sanitizer documentation > Custom Policies
                    ["a", "font", "img", "input", "span"].includes(tag) &&
                    !this.tagsAllowedWithNoAttribute.has(tag)
                ) {
                    currentNode.remove();
                }
            } else {
                //in case of <a> or <img> if we have no attribute we need to remove them even if they have child
                if (currentNode.tagName === "A" || currentNode.tagName === "IMG") {
                    if (currentNode.attributes.length == 0) {
                        //add currentNode children to parent node
                        while (currentNode.firstChild) {
                            currentNode?.parentNode?.insertBefore(
                                currentNode.firstChild,
                                currentNode
                            );
                        }
                        // Remove the currentNode itself
                        currentNode.remove();
                    }
                }
                //
                if (currentNode.tagName === "A") {
                    if (this.enforceRelNofollow) {
                        if (!currentNode.hasAttribute("rel")) {
                            currentNode.setAttribute("rel", "nofollow");
                        } else if (
                            !currentNode.getAttribute("rel")?.includes("nofollow")
                        ) {
                            currentNode.setAttribute(
                                "rel",
                                currentNode.getAttribute("rel") + " nofollow"
                            );
                        }
                    }
                }
            }
        });
    }

    private getAllowedAttributes(): string[] {
        const allowedAttributes: Set<string> = new Set();
        this.tagsAllowed.forEach(element => {
            element.attributes.forEach(attribute => {
                allowedAttributes.add(attribute.name);
            });
        });
        this.globalAttributesAllowed.forEach(attribute => {
            allowedAttributes.add(attribute.name);
        });
        return Array.from(allowedAttributes);
    }

    private getAllowedUriRegexp(): RegExp {
        // Protocols like `mailto:` and `tel:` use a `scheme:opaque` form without
        // the `//` authority, so they must be matched separately from network
        // protocols such as `http://` and `https://`.
        const schemeOnlyProtocols = new Set(["mailto", "tel"]);
        const allowed = Array.from(this.allowedProtocols);
        const withAuthority = allowed.filter(p => !schemeOnlyProtocols.has(p));
        const schemeOnly = allowed.filter(p => schemeOnlyProtocols.has(p));
        const alternatives: string[] = [];
        if (withAuthority.length) {
            alternatives.push(`(?:${withAuthority.join("|")})://`);
        }
        if (schemeOnly.length) {
            alternatives.push(`(?:${schemeOnly.join("|")}):`);
        }
        if (alternatives.length === 0) {
            // With no allowed protocols an empty alternation would match the
            // start of every string, permissively allowing all URIs, so match
            // nothing instead.
            return new RegExp("^$");
        }
        return new RegExp(`^(?:${alternatives.join("|")})`, "i");
    }
}
