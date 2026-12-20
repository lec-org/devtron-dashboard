/** Run the actual dashboard modules before and after the build-time translation. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import ts from 'typescript'
import { localize } from './chinese-copy.mjs'
import catalog from '../src/i18n/zh-CN.json' with { type: 'json' }

const require = createRequire(import.meta.url)
const auth = 'Pages/GlobalConfigurations/Authorization'
const roles = `${auth}/Shared/components/AppPermissions`
const notifications = 'components/notifications'
const common = '@devtron-labs/devtron-fe-common-lib'

for (const translated of [false, true]) {
    const language = translated ? 'zh-CN' : 'en'
    const display = (text) => (translated ? catalog[text] : text)
    const load = (file, mocks = {}) => {
        const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')
        const { outputText } = ts.transpileModule(translated ? localize(source, file, catalog) : source, {
            fileName: file,
            compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
        })
        const exports = {}
        const resolve = (id) => {
            if (id.endsWith('display.mjs')) return { translateDisplay: display }
            if (id === 'react' || id === 'react/jsx-runtime') return require(id)
            return mocks[id] ?? {}
        }
        new Function('exports', 'require', outputText)(exports, resolve)
        return exports
    }

    test(`${language}: role groups stay visible independently of translated headings`, () => {
        const mocks = {
            [common]: { getCommonSelectStyle: () => ({}), ACCESS_TYPE_MAP: { DEVTRON_APPS: 'devtron' }, RadioGroup: 'div' },
            'react-select': { components: { Group: 'section', GroupHeading: 'header' } },
            '@Components/common': { importComponentFromFELibrary: () => null },
            '../../../../../../components/common': {
                importComponentFromFELibrary: (name) => name === 'getAdditionalRolesAccordingToAccess' ? () => [] : null,
            },
        }
        const { getRoleOptions } = load(`${roles}/utils.ts`, mocks)
        const { renderGroup, renderGroupHeading } = load(`${roles}/roleSelectorHelpers.tsx`, mocks)
        for (const accessType of ['devtron', 'helm']) {
            const customRoles = [{ accessType, roleName: 'view', roleDisplayName: 'View only' }]
            const [base, additional] = getRoleOptions({ customRoles, accessType })
            assert.equal(base.label, display('Base Role'))
            assert.equal(base.options[0].value, 'view')
            assert.equal(base.options[0].label, display('View only'))
            const toggleConfig = { baseRole: true, accessManagerRoles: false }
            const props = { data: base, children: 'view' }
            assert.equal(renderGroup({ props, toggleConfig }).props.children.props.children, 'view')
            assert.equal(renderGroupHeading({ props, toggleConfig }).props.children.props.label, base.label)
            assert.equal(renderGroup({ props: { ...props, data: additional }, toggleConfig }).props.children, 'view')
        }
    })

    test(`${language}: custom and permanent expiration produce the expected timestamps`, () => {
        const { getOptions, getTokenExpirationInMs } = load(`${auth}/APITokens/apiToken.utils.ts`)
        const date = new Date('2035-01-10T12:34:00Z')
        const options = getOptions(date)
        assert.equal(getTokenExpirationInMs(options.find((o) => o.label === display('Custom')).value), date.getTime())
        assert.equal(getTokenExpirationInMs(options.find((o) => o.label === display('No expiration')).value), 0)
        for (const invalid of [new Date(NaN), null, undefined, -1, NaN]) assert.equal(getTokenExpirationInMs(invalid), undefined)
        for (const days of [7, 30, 60, 90]) {
            const start = Date.now()
            const timestamp = getTokenExpirationInMs(days)
            assert.ok(timestamp >= start + days * 86400000 && timestamp <= Date.now() + days * 86400000 + 1)
        }
    })

    test(`${language}: registry scope uses cluster IDs even when a name matches the all-clusters label`, () => {
        const { RegistryClusterSummary } = load('components/dockerRegistry/Docker.tsx', {
            '../common': { importComponentFromFELibrary: () => null },
        })
        const summary = (whiteList, blackList) => RegistryClusterSummary({ whiteList, blackList }).props.children
        const all = { value: '-1', label: display('All clusters') }
        const cluster = { value: '42', label: 'All clusters' }
        assert.equal(summary([all, cluster], []), display('All Clusters'))
        assert.equal(summary([], [all, cluster]), display('No Cluster'))
        assert.equal(summary([], []), display('No Cluster'))
        assert.equal(summary([cluster], []), `${display('Clusters:')} All clusters`)
        assert.equal(summary([], [cluster]), `${display('Clusters except')} All clusters`)
    })

    test(`${language}: clearing filters ignores late pipeline results and errors`, async () => {
        const requests = []
        const errors = []
        const { AddNotification } = load(`${notifications}/AddNotification.tsx`, {
            './types': load(`${notifications}/types.tsx`),
            '../common': { importComponentFromFELibrary: () => null },
            '../../config': { ViewType: { LOADING: 'loading', FORM: 'form' } },
            './notifications.service': { getPipelines: () => new Promise((resolve, reject) => requests.push({ resolve, reject })) },
            [common]: { showError: (err) => errors.push(err) },
        })
        const form = new AddNotification({})
        form.setState = (changes, done) => { Object.assign(form.state, changes); done?.() }
        const filters = ['project', 'environment', 'cluster'].map((type, i) => ({ type, value: i + 1, label: type }))
        form.state.appliedFilters = filters
        for (const filter of filters) form.clearFilter(filter)
        requests[1].reject(new Error('stale'))
        await Promise.resolve()
        assert.equal(form.state.view, 'loading')
        requests[2].resolve({ result: [{ pipelineId: 3, checkbox: { isChecked: false } }] })
        await Promise.resolve()
        requests[0].resolve({ result: [] })
        await Promise.resolve()
        assert.deepEqual(errors, [])
        assert.deepEqual(form.state.appliedFilters, [])
        assert.equal(form.state.view, 'form')
        assert.equal(form.state.pipelineList[0].pipelineId, 3)
    })

    test(`${language}: notification selection submits resource IDs without translating resource names`, async () => {
        const requests = []
        const mocks = {
            './types': load(`${notifications}/types.tsx`),
            '../common': { importComponentFromFELibrary: () => null },
            '../../config': { ViewType: { LOADING: 'loading', FORM: 'form' } },
            '../../config/constants': { Routes: { NOTIFIER: 'notifier' } },
            [common]: { post: async (_, body) => { requests.push(body); return { result: [] } } },
        }
        mocks['./notifications.service'] = load(`${notifications}/notifications.service.ts`, mocks)
        const { AddNotification } = load(`${notifications}/AddNotification.tsx`, mocks)
        const form = new AddNotification({})
        form.setState = (changes, done) => { Object.assign(form.state, changes); done?.() }
        const find = (element, id) => {
            if (!element?.props) return
            if (element.props['data-testid'] === id) return element
            return [element.props.children].flat(Infinity).map((child) => find(child, id)).find(Boolean)
        }
        const keys = ['application', 'project', 'environment', 'cluster']
        for (const [index, type] of keys.entries()) {
            form.state.openSelectPipeline = true
            const entry = find(form.renderSelectPipelines(), `add-notification-select-pipeline-filter-${type}`)
            assert.equal(entry.props.children, display(type))
            entry.props.onClick()
            assert.equal(form.state.appliedFilters.at(-1).type, type)
            const label = ['test', 'default', 'prod', 'stage'][index]
            form.state.options[type] = [{ label, value: index + 1, type }]
            form.state.filterInput = label
            const option = find(form.renderSelectPipelines(), `add-notification-select-pipeline-filter-${label}`)
            assert.equal(option.props.children, label)
            option.props.onClick()
            await Promise.resolve()
        }
        assert.deepEqual(JSON.parse(JSON.stringify(requests.at(-1))), { appId: [1], teamId: [2], envId: [3], clusterId: [4] })
    })
}
