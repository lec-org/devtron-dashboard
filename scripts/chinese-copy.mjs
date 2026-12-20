/** 提取显示文案并在构建时替换；协议值、比较条件、路由和用户输入保持原值。 */
import ts from 'typescript'
import { fileURLToPath } from 'node:url'
const displayModule = fileURLToPath(new URL('../src/i18n/display.mjs', import.meta.url))

const textKeys =
    /^(children|label|title|subtitle|subTitle|description|placeholder|message|error|msg|tooltip|text|heading|subHeading|header|headerName|navHeading|emptyState|ariaLabel|ariaLabelPrefix|aria-label|aria-description|alt|noOptionsMessage|buttonText|helperText|infoText|actionText|linkText|confirmText|cancelText|submitText|emptyStateText|errorText|tooltipText|errorMessage|successMessage|warningMessage|emptyMessage|modalTitle|pageTitle|sectionTitle|searchPlaceholder)$/
const dataComponents =
    /^(?:ClipboardButton|SearchBar|EditableTextArea|ChartValuesEditor|CodeEditor|YamlEditor|MonacoEditor|textarea)$/i
const hintKeys = /^(?:placeholder|searchPlaceholder|aria-label|aria-description|ariaLabel|tooltip|title|label)$/
const jsxFactory = /\b(?:jsx|jsxs|createElement)\b/
const forbiddenKeys =
    /^(.*Class(?:Name)?|class|id|key|value|name|type|path|route|href|src|url|code|command|script|pattern|data-testid|testId|d|viewBox|fill|stroke|transform|style|xmlns|role|filter|fontFamily)$/i
export const normalize = (text) => text.replace(/\s+/g, ' ').trim()
const isCopy = (text) =>
    (/[A-Za-z]{2,}[\s"'‘’“”]+[A-Za-z]|^[A-Z][a-z]+[:.!?]?$/.test(text) ||
        /^(?:active|inactive|failed|running|pending|success|error|warning|enabled|disabled|healthy|degraded|unknown|completed|cancelled|queued|skipped)$/i.test(
            text,
        )) &&
    !/^(?:https?:|data:|[./#]|[A-Z_0-9]+$|["{]\s*"?\w+"?\s*:|[MmLlHhVvCcSsQqTtAaZz]\s*-?\d|<svg)/.test(text) &&
    !/^[\w.-]+@\S+$|(?:@keyframes|@media)\b|;\s*[\w-]+\s*:|\b(?:function|return|export|const)\b[^\n]*[{};]/.test(
        text,
    ) &&
    !/(?:^|\s)(?:dc__|flexbox|\d+px\s|version:|apiVersion:)|\(\?=|\\[wsdb]|^<\/?[a-z]|\b(?:fill|stroke-width|class|style)=/.test(
        text,
    ) &&
    !(!text.includes(' ') && /[-_#]/.test(text))
function keyOf(node) {
    return node?.name?.text ?? node?.name?.getText?.() ?? ''
}
function componentName(property) {
    if (ts.isJsxAttribute(property)) return property.parent.parent.tagName.getText().split('.').pop()
    const call = property.parent.parent
    if (
        !ts.isCallExpression(call) ||
        call.arguments[1] !== property.parent ||
        !jsxFactory.test(call.expression.getText())
    )
        return null
    const tag = call.arguments[0]
    return ts.isStringLiteral(tag) ? tag.text : tag.getText().split('.').pop()
}

function isDisplayProp(property) {
    const key = keyOf(property)
    const component = componentName(property)
    if (component && dataComponents.test(component)) return hintKeys.test(key)
    if (key === 'content') return component === 'Tooltip' || component === 'Tippy'
    if (!textKeys.test(key)) return false
    if (component) return true
    // Compiled library objects also contain parsers and data models, not just component props.
    if (property.getSourceFile().fileName.replaceAll('\\', '/').includes('/@devtron-labs/devtron-fe-common-lib/'))
        return false
    for (let p = property.parent; p && !ts.isStatement(p); p = p.parent) {
        if (
            ts.isCallExpression(p) &&
            /^(?:get|post|put|patch|delete|fetch|request|send|track|log|stringify)$/i.test(
                p.expression.getText().split('.').pop(),
            )
        )
            return false
        if (ts.isPropertyAssignment(p) && /^(?:body|payload|params|data|headers|query)$/.test(keyOf(p))) return false
        if (ts.isVariableDeclaration(p) && /(?:body|payload|params|request|headers)$/i.test(keyOf(p))) return false
    }
    return true
}

// 共享包内置了独立的日期库，单独覆盖其相对时间输出，避免应用语言设置无法传入。
function isRelativeTimeLiteral(node) {
    const property = node.parent
    if (!ts.isPropertyAssignment(property) || property.initializer !== node) return false
    const object = property.parent
    return (
        ts.isObjectLiteralExpression(object) &&
        ['future', 'past', 's', 'm', 'd'].every((key) => object.properties.some((item) => keyOf(item) === key))
    )
}
function isDisplay(node) {
    for (let ancestor = node.parent, depth = 0; ancestor && depth < 9; ancestor = ancestor.parent, depth++) {
        if (
            ts.isJsxElement(ancestor) &&
            /^(style|script|pre|code|textarea)$/.test(ancestor.openingElement.tagName.getText())
        )
            return false
        if (
            ts.isCallExpression(ancestor) &&
            ancestor.arguments[0] &&
            ts.isStringLiteral(ancestor.arguments[0]) &&
            /^(style|script|pre|code|textarea)$/.test(ancestor.arguments[0].text)
        )
            return false
    }
    if (ts.isJsxText(node) || (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent))) {
        return !ts.isJsxElement(node.parent) || !dataComponents.test(node.parent.openingElement.tagName.getText())
    }
    let current = node
    for (let depth = 0; current.parent && depth < 12; depth++, current = current.parent) {
        const parent = current.parent
        if (ts.isEnumDeclaration(parent)) return 'constant'
        if (ts.isTypeNode(parent) || ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent)) return false
        if (ts.isBinaryExpression(parent) && /^(===|!==|==|!=|in)$/.test(parent.operatorToken.getText())) return false
        if (ts.isCaseClause(parent) && parent.expression === current) return false
        if (ts.isConditionalExpression(parent) && parent.condition === current) return false
        if (ts.isElementAccessExpression(parent) && parent.argumentExpression === current) return false
        if (ts.isJsxAttribute(parent)) return isDisplayProp(parent)
        if (ts.isPropertyAssignment(parent)) {
            if (parent.name === current) return false
            const key = keyOf(parent)
            if (forbiddenKeys.test(key)) return false
            return isDisplayProp(parent) ? true : 'constant'
        }
        if (ts.isJsxExpression(parent)) {
            if (ts.isJsxAttribute(parent.parent)) return isDisplayProp(parent.parent)
            return isDisplay(parent)
        }
        if (ts.isVariableDeclaration(parent) || ts.isPropertyDeclaration(parent)) return 'constant'
        if (ts.isCallExpression(parent)) {
            const callee = parent.expression
            if (parent.arguments[0] === current && jsxFactory.test(callee.getText())) return false
            const fn = ts.isIdentifier(callee)
                ? callee.text
                : ts.isPropertyAccessExpression(callee)
                  ? callee.name.text
                  : ''
            if (/(?:toast|showError|setError|setErrorMessage|setTitle|setDescription|alert|confirm)/i.test(fn))
                return true
            // Arguments to arbitrary calls inside JSX can be lookup keys or business values.
            if (!jsxFactory.test(callee.getText()) && fn !== 'renderRoleInfoTippy') return false
        }
        if (ts.isSourceFile(parent)) break
    }
    return 'constant'
}
export function entries(code, file) {
    const kind = file.endsWith('.tsx')
        ? ts.ScriptKind.TSX
        : file.endsWith('.ts')
          ? ts.ScriptKind.TS
          : file.endsWith('.jsx')
            ? ts.ScriptKind.JSX
            : ts.ScriptKind.JS
    const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, kind)
    const result = []
    function visit(node) {
        if (
            ts.isJsxText(node) ||
            ts.isStringLiteral(node) ||
            ts.isNoSubstitutionTemplateLiteral(node) ||
            ts.isTemplateHead(node) ||
            ts.isTemplateMiddle(node) ||
            ts.isTemplateTail(node)
        ) {
            const raw = ts.isJsxText(node) ? node.getText(source) : node.text
            const text = normalize(raw)
            const relativeTime = isRelativeTimeLiteral(node)
            const display = relativeTime || isDisplay(node)
            if (
                (relativeTime || isCopy(text) || (display === true && /^(?:[a-z]{2,}[.!?:]?|\d+ days)$/.test(text))) &&
                display
            )
                result.push({
                    text,
                    raw,
                    start: node.getStart(source),
                    end: node.end,
                    kind: node.kind,
                    field: ts.isPropertyAssignment(node.parent) ? keyOf(node.parent) : undefined,
                    attribute: ts.isJsxAttribute(node.parent),
                    constant: display === 'constant',
                })
        }
        ts.forEachChild(node, visit)
    }
    visit(source)
    return result
}

// The option list and the switch consuming it often live in different files.
export function displayComparisons(source) {
    const result = []
    function record(expression, literal) {
        if (!ts.isStringLiteralLike(literal)) return
        const field = ts.isPropertyAccessExpression(expression) ? expression.name.text : expression.getText()
        if (!/^(?:label|title|text)$/.test(field)) return
        const { line } = source.getLineAndCharacterOfPosition(literal.getStart())
        result.push({ key: `${field}:${literal.text}`, location: `${source.fileName}:${line + 1}` })
    }
    function visit(node) {
        if (ts.isBinaryExpression(node) && /^(?:===|!==|==|!=)$/.test(node.operatorToken.getText())) {
            record(node.left, node.right)
            record(node.right, node.left)
        }
        if (ts.isCaseClause(node)) record(node.parent.parent.expression, node.expression)
        ts.forEachChild(node, visit)
    }
    visit(source)
    return result
}
export function localize(code, file, catalog) {
    const changes = entries(code, file).filter(
        (entry) => !entry.constant && Object.hasOwn(catalog, entry.text) && catalog[entry.text] !== entry.text,
    )
    for (const entry of changes.reverse()) {
        const leading = /^\s*/.exec(entry.raw)[0],
            trailing = /\s*$/.exec(entry.raw)[0]
        const value = leading + catalog[entry.text] + trailing
        let replacement
        if (entry.kind === ts.SyntaxKind.JsxText)
            replacement = value
                .replaceAll('&', '&amp;')
                .replaceAll('<', '&lt;')
                .replaceAll('>', '&gt;')
                .replaceAll('{', '&#123;')
                .replaceAll('}', '&#125;')
        else if (entry.kind === ts.SyntaxKind.TemplateHead)
            replacement = '`' + value.replaceAll('`', '\\`').replaceAll('${', '\\${') + '${'
        else if (entry.kind === ts.SyntaxKind.TemplateMiddle)
            replacement = '}' + value.replaceAll('`', '\\`').replaceAll('${', '\\${') + '${'
        else if (entry.kind === ts.SyntaxKind.TemplateTail)
            replacement = '}' + value.replaceAll('`', '\\`').replaceAll('${', '\\${') + '`'
        else replacement = entry.attribute ? '{' + JSON.stringify(value) + '}' : JSON.stringify(value)
        code = code.slice(0, entry.start) + replacement + code.slice(entry.end)
    }
    return localizeExpressions(code, file)
}

// 动态标签在显示位置翻译；资源名称、版本、地址与代码数据不经过显示词典。
function localizeExpressions(code, file) {
    const kind = file.endsWith('.tsx')
        ? ts.ScriptKind.TSX
        : file.endsWith('.ts')
          ? ts.ScriptKind.TS
          : file.endsWith('.jsx')
            ? ts.ScriptKind.JSX
            : ts.ScriptKind.JS
    const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, kind)
    const changes = []
    // Only known UI copy sources may flow through runtime translation. A prop called
    // `title` or `children` alone says nothing about whether its value is user data.
    function eligible(node) {
        if (ts.isIdentifier(node))
            return /^(?:[A-Z_]+_(?:LABEL|TITLE|PLACEHOLDER|TOOLTIP|MESSAGE|TEXT)|NO_MATCHING_RESULT|TYPE_(?:3_CHARACTERS_)?TO_SEE_MATCHING_RESULTS)$/.test(
                node.text,
            )
        if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node))
            return /^(?:labels|LABELS|API_COMPONENTS|[A-Z_]+_LABELS|[A-Z_]+_MESSAGES)$/.test(node.expression.getText())
        if (ts.isCallExpression(node)) return node.expression.getText() === 'getThemePreferenceText'
        return false
    }
    function add(node) {
        if (ts.isConditionalExpression(node)) {
            add(node.whenTrue)
            add(node.whenFalse)
            return
        }
        if (ts.isArrayLiteralExpression(node)) {
            node.elements.forEach(add)
            return
        }
        if (eligible(node))
            changes.push({
                start: node.getStart(source),
                end: node.end,
                value: `__lecDisplay(${node.getText(source)})`,
            })
    }
    function visit(node) {
        if (ts.isJsxExpression(node) && node.expression && isDisplay(node) === true) add(node.expression)
        if (ts.isPropertyAssignment(node) && componentName(node) && isDisplay(node.initializer) === true)
            add(node.initializer)
        ts.forEachChild(node, visit)
    }
    visit(source)
    if (!changes.length) return code
    // 父级显示表达式已经覆盖子表达式，避免对同一段源码重复插入。
    const outer = changes.filter(
        (change) =>
            !changes.some((other) => other !== change && other.start <= change.start && other.end >= change.end),
    )
    for (const change of outer.sort((a, b) => b.start - a.start))
        code = code.slice(0, change.start) + change.value + code.slice(change.end)
    return `import { translateDisplay as __lecDisplay } from ${JSON.stringify(displayModule)};\n` + code
}
