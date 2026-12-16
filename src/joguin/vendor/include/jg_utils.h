/******************************** JG_UTILS ********************************
 * jg_utils: Language helpers shared by the host and cartridges
 *
 *                               LICENSE
 * ------------------------------------------------------------------------
 * Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
 *
 * This program is free software: you can redistribute it and/or modify it under the terms of
 * the GNU Affero General Public License as published by the Free Software Foundation, either
 * version 3 of the License, or (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY;
 * without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
 * See the GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License along with this
 * program. If not, see <https://www.gnu.org/licenses/>.
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 *************************************************************************/

#ifndef JG_UTILS_H
#define JG_UTILS_H

// Compile-time assertion, C99 has no _Static_assert
// NOTE: A false cond declares an array of negative size; name shows up in the error
#define JG_STATIC_ASSERT( name, cond ) typedef char jg_static_assert_##name[( cond ) ? 1 : -1]

// Limit v to [lo, hi]
// NOTE: Evaluates its arguments more than once
#define JG_CLAMP( v, lo, hi )          ( ( v ) < ( lo ) ? ( lo ) : ( v ) > ( hi ) ? ( hi ) : ( v ) )

#endif // JG_UTILS_H
