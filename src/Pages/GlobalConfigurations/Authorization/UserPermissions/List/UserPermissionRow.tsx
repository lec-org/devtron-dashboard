/*
 * Copyright (c) 2024. Devtron Inc.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Tippy from '@tippyjs/react'
import moment from 'moment'

import {
    BulkSelectionEvents,
    Button,
    ButtonComponentType,
    ButtonStyleType,
    ButtonVariantType,
    Checkbox,
    CHECKBOX_VALUE,
    ComponentSizeType,
    ConditionalWrap,
    getRandomColor,
    handleUTCTime,
} from '@devtron-labs/devtron-fe-common-lib'

import Trash from '@Icons/ic-delete-interactive.svg?react'
import Lock from '@Icons/ic-locked.svg?react'
import Edit from '@Icons/ic-pencil.svg?react'

import { importComponentFromFELibrary } from '../../../../../components/common'
import { Moment12HourFormat } from '../../../../../config'
import { deleteUser } from '../../authorization.service'
import { useAuthorizationBulkSelection } from '../../Shared/components/BulkSelection'
import { LAST_LOGIN_TIME_NULL_STATE } from '../constants'
import { DeleteUserPermission } from '../DeleteUserPermission'
import { getIsAdminOrSystemUser } from '../utils'
import { DEFAULT_USER_TOOLTIP_CONTENT } from './constants'
import { UserPermissionRowProps } from './types'

const StatusCell = importComponentFromFELibrary('StatusCell', null, 'function')
const UserGroupCell = importComponentFromFELibrary('UserGroupCell', null, 'function')

/** LecSSO 组织角色中文映射，仅用于区分展示，不与 Devtron 权限互通。 */
const SSO_ROLE_META: Record<string, { label: string; isLead: boolean; priority: number }> = {
    captain: { label: '队长', isLead: true, priority: 1 },
    'lec-captain': { label: '队长', isLead: true, priority: 1 },
    'senior-captain': { label: '资深队长', isLead: true, priority: 2 },
    admin: { label: '组织管理', isLead: true, priority: 3 },
    member: { label: '成员', isLead: false, priority: 10 },
}

/** 归整 LecSSO 组织角色徽标：存在高阶角色时隐藏冗余基础「成员」标签，完整角色在悬停提示中展示。 */
const getDisplaySsoRoles = (roles?: string[]) => {
    if (!roles?.length) return []
    const normalized = Array.from(new Set(roles.map((role) => role.trim()).filter(Boolean)))
    const hasElevatedRole = normalized.some((role) => role !== 'member')
    const visible = hasElevatedRole ? normalized.filter((role) => role !== 'member') : normalized
    return visible
        .map((role) => {
            const meta = SSO_ROLE_META[role] ?? { label: role, isLead: false, priority: 5 }
            return { key: role, label: `SSO · ${meta.label}`, isLead: meta.isLead, priority: meta.priority }
        })
        .sort((a, b) => a.priority - b.priority)
}

const UserPermissionRow = ({
    id,
    emailId,
    displayName,
    avatarUrl,
    superAdmin,
    ssoRoles,
    lastLoginTime,
    userStatus,
    timeToLive,
    index,
    showStatus,
    refetchUserPermissionList,
    isChecked = false,
    toggleChecked,
    showCheckbox,
    userGroups,
}: UserPermissionRowProps) => {
    const isAdminOrSystemUser = getIsAdminOrSystemUser(emailId)
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
    const [isAvatarBroken, setIsAvatarBroken] = useState(false)
    const { handleBulkSelection, isBulkSelectionApplied } = useAuthorizationBulkSelection()

    useEffect(() => {
        setIsAvatarBroken(false)
    }, [avatarUrl])

    const _showCheckbox = showCheckbox || isChecked
    const resolvedLabel = (isAdminOrSystemUser ? emailId : displayName || emailId).trim()
    const avatarInitial = Array.from(resolvedLabel)[0] || '?'
    const showAvatarImage = !isAdminOrSystemUser && !!avatarUrl && !isAvatarBroken
    const isDevtronSuperAdmin = superAdmin || emailId === 'admin'
    const displaySsoRoles = getDisplaySsoRoles(ssoRoles)

    const toggleDeleteModal = () => {
        setIsDeleteModalOpen(!isDeleteModalOpen)
    }

    const onDelete = async () => {
        await deleteUser(id)
        // Clearing the selection on single delete since the selected one might be removed
        if (!isBulkSelectionApplied) {
            handleBulkSelection({
                action: BulkSelectionEvents.CLEAR_ALL_SELECTIONS,
            })
        }
        refetchUserPermissionList()
    }

    const handleChecked = () => toggleChecked(id)

    const renderDevtronRoleBadge = () => {
        if (isDevtronSuperAdmin) {
            return (
                <Tippy
                    content="拥有 Devtron 全部项目、环境与权限管理能力（由 Devtron RBAC 独立授予）"
                    className="default-tt"
                    placement="top"
                    arrow={false}
                >
                    <span className="user-permission__role-badge user-permission__role-badge--devtron-super">
                        Devtron 超管
                    </span>
                </Tippy>
            )
        }
        if (isAdminOrSystemUser) {
            return (
                <span className="user-permission__role-badge user-permission__role-badge--devtron-normal">
                    系统内置
                </span>
            )
        }
        return (
            <Tippy
                content="按项目/环境或权限组精细授权，点击成员名称查看具体权限"
                className="default-tt"
                placement="top"
                arrow={false}
            >
                <span className="user-permission__role-badge user-permission__role-badge--devtron-normal">
                    Devtron 成员
                </span>
            </Tippy>
        )
    }

    return (
        <>
            {/* dc__visible-hover is required for status cell and checkbox */}
            <div
                className={`user-permission__row ${
                    showStatus ? 'user-permission__row--with-status' : ''
                } dc__visible-hover dc__visible-hover--parent dc__opacity-hover dc__opacity-hover--parent pl-20 pr-20 ${
                    isChecked && !isAdminOrSystemUser ? 'bc-b50' : ''
                } dc__hover-n50`}
            >
                {/* Note: no checkbox for admin/system */}
                <div className="flex dc__content-start">
                    {(!_showCheckbox || isAdminOrSystemUser) &&
                        (showAvatarImage ? (
                            <img
                                src={avatarUrl}
                                alt={resolvedLabel}
                                className="user-permission__avatar dc__visible-hover--hide-child"
                                onError={() => setIsAvatarBroken(true)}
                            />
                        ) : (
                            <span
                                className={`icon-dim-24 mw-24 flex dc__border-radius-50-per dc__uppercase cn-0 fw-5 fs-12 ${
                                    isAdminOrSystemUser ? '' : 'dc__visible-hover--hide-child'
                                }`}
                                style={{
                                    backgroundColor: getRandomColor(resolvedLabel),
                                }}
                            >
                                {avatarInitial}
                            </span>
                        ))}
                    {!isAdminOrSystemUser && (
                        <Checkbox
                            isChecked={isChecked}
                            onChange={handleChecked}
                            rootClassName={`mb-0 ${_showCheckbox ? '' : 'dc__visible-hover--child'}`}
                            value={CHECKBOX_VALUE.CHECKED}
                        />
                    )}
                </div>
                {isAdminOrSystemUser ? (
                    <span className="flexbox">
                        <Tippy
                            content={DEFAULT_USER_TOOLTIP_CONTENT[emailId]}
                            className="default-tt w-200"
                            placement="auto"
                            arrow={false}
                        >
                            <span className="dc__ellipsis-right flex dc__content-start dc__gap-4 cn-9">
                                {emailId}
                                <Lock className="icon-dim-14 fcn-6" />
                            </span>
                        </Tippy>
                    </span>
                ) : (
                    <span className="dc__ellipsis-right">
                        <Link className="anchor dc__ellipsis-right" to={`${id}`}>
                            {displayName || emailId}
                        </Link>
                    </span>
                )}
                <div className="user-permission__role-badges">
                    {renderDevtronRoleBadge()}
                    {displaySsoRoles.map((role) => (
                        <Tippy
                            key={role.key}
                            content={`LecSSO 组织身份（${ssoRoles.join(', ')}），仅作展示，不与 Devtron 权限互通`}
                            className="default-tt"
                            placement="top"
                            arrow={false}
                        >
                            <span
                                className={`user-permission__role-badge ${
                                    role.isLead
                                        ? 'user-permission__role-badge--sso-lead'
                                        : 'user-permission__role-badge--sso-member'
                                }`}
                            >
                                {role.label}
                            </span>
                        </Tippy>
                    ))}
                </div>
                {showStatus && <UserGroupCell userGroups={userGroups} />}
                <ConditionalWrap
                    condition={lastLoginTime !== LAST_LOGIN_TIME_NULL_STATE}
                    // eslint-disable-next-line react/no-unstable-nested-components
                    wrap={(child) => (
                        <Tippy
                            content={moment(lastLoginTime).format(Moment12HourFormat)}
                            className="default-tt"
                            placement="left"
                            arrow={false}
                        >
                            {child}
                        </Tippy>
                    )}
                >
                    <span className="dc__ellipsis-right">
                        {lastLoginTime === LAST_LOGIN_TIME_NULL_STATE
                            ? lastLoginTime
                            : handleUTCTime(lastLoginTime, true)}
                    </span>
                </ConditionalWrap>
                {showStatus && (
                    <StatusCell
                        userStatus={userStatus}
                        timeToLive={timeToLive}
                        userEmail={emailId}
                        userId={id}
                        refetchUserPermissionList={refetchUserPermissionList}
                        // Status is readonly for admin/system user
                        isReadOnly={isAdminOrSystemUser}
                    />
                )}
                {isAdminOrSystemUser ? (
                    <span />
                ) : (
                    <div className="flex dc__gap-4">
                        <Button
                            component={ButtonComponentType.link}
                            icon={<Edit />}
                            ariaLabel="Edit user"
                            showAriaLabelInTippy={false}
                            dataTestId={`user-permission__edit-button-${index}`}
                            linkProps={{
                                to: `${id}`,
                            }}
                            isOpacityHoverChild
                            size={ComponentSizeType.xs}
                            variant={ButtonVariantType.borderLess}
                            style={ButtonStyleType.neutral}
                        />
                        <Button
                            icon={<Trash />}
                            ariaLabel="Delete user"
                            showAriaLabelInTippy={false}
                            dataTestId={`user-permission__delete-button-${index}`}
                            onClick={toggleDeleteModal}
                            isOpacityHoverChild
                            size={ComponentSizeType.xs}
                            variant={ButtonVariantType.borderLess}
                            style={ButtonStyleType.negativeGrey}
                        />
                    </div>
                )}
            </div>
            {isDeleteModalOpen && (
                <DeleteUserPermission
                    title={displayName || emailId}
                    onDelete={onDelete}
                    closeConfirmationModal={toggleDeleteModal}
                />
            )}
        </>
    )
}

export default UserPermissionRow
