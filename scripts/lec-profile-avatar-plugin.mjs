/** 为公共组件库右上角个人菜单补充 LecSSO 头像渲染能力，无头像或加载失败时平滑回退到姓名首字。 */
export default function lecProfileAvatar() {
    return {
        name: 'lec-profile-avatar',
        enforce: 'pre',
        transform(code, id) {
            const path = id.split('?')[0]
            if (!path.includes('/@devtron-labs/devtron-fe-common-lib/dist/index.js')) return null

            const anchor = 'let { viewIsPipelineRBACConfiguredNode: n } = Hs(),'
            const btnTarget = 'children: [Ti(e, "dc__no-shrink m-0-imp icon-dim-24"),'
            const memoDepsRegex = /rotateBy:\s*r\s*\?\s*180\s*:\s*0\s*\}\)\]\s*\}\),\s*\[r\]\);/
            const menuTarget = 'Ti(e, "dc__no-shrink m-0-imp fs-16 icon-dim-36")'

            if (
                !code.includes(anchor) ||
                !code.includes(btnTarget) ||
                !memoDepsRegex.test(code) ||
                !code.includes(menuTarget)
            ) {
                throw new Error('lec-profile-avatar 插件未能在 devtron-fe-common-lib 中匹配到右上角菜单锚点')
            }

            const renderImg = (sizeClass) =>
                `(_lecAvatarUrl ? (0, Y.jsx)("img", { src: _lecAvatarUrl, alt: e || "", className: "dc__no-shrink m-0-imp dc__border-radius-50-per ${sizeClass}", style: { objectFit: "cover" }, onError: () => _setLecAvatarBroken(!0) }) : Ti(e, "dc__no-shrink m-0-imp ${sizeClass === 'icon-dim-36' ? 'fs-16 ' : ''}${sizeClass}"))`

            let result = code.replace(
                anchor,
                `${anchor} [_lecAvatarBroken, _setLecAvatarBroken] = J(!1), _lecAvatarUrl = !_lecAvatarBroken && typeof window !== "undefined" && window.__LEC_USER_AVATAR__ || "",`,
            )
            result = result.replace(btnTarget, `children: [${renderImg('icon-dim-24')},`)
            result = result.replace(memoDepsRegex, (matched) => matched.replace('[r]);', '[r, e, _lecAvatarUrl]);'))
            result = result.replace(menuTarget, renderImg('icon-dim-36'))

            return { code: result, map: null }
        },
    }
}
