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

import { SelectPickerOptionType } from '@devtron-labs/devtron-fe-common-lib'

import { translateDisplay } from '../../../../i18n/display.mjs'
import { TokenListType } from './apiToken.type'

export const getOptions = (customDate: Date): SelectPickerOptionType<number | Date>[] => [
    { value: 7, label: '7 days' },
    { value: 30, label: '30 days' },
    { value: 60, label: '60 days' },
    { value: 90, label: '90 days' },
    { value: customDate ?? new Date(NaN), label: 'Custom' },
    { value: 0, label: 'No expiration' },
]

const millisecondsInDay = 86400000

export const getDateInMilliseconds = (days) => 1 + new Date().valueOf() + (days ?? 0) * millisecondsInDay

export const getTokenExpirationInMs = (value: number | Date | null | undefined): number | undefined => {
    if (value instanceof Date) {
        const timestamp = value.getTime()
        return timestamp > 0 ? timestamp : undefined
    }
    if (value === 0) {
        return 0
    }
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
        return undefined
    }

    const timestamp = getDateInMilliseconds(value)
    return Number.isFinite(new Date(timestamp).getTime()) ? timestamp : undefined
}

export const isTokenExpired = (expiredDate: number): boolean => {
    if (expiredDate === 0) {
        return false
    }

    return getDateInMilliseconds(new Date().valueOf()) > getDateInMilliseconds(expiredDate)
}

export const getApiTokenHeader = (hideApiToken: TokenListType['hideApiToken']) =>
    translateDisplay('Copy and store this token safely') +
    (hideApiToken ? translateDisplay(', you won’t be able to view it again.') : '')
