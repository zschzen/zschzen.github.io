/******************************** JG_RAM **********************************
 * jg_ram: Address map of the 64 MiB console RAM
 *
 *                                NOTES
 * ------------------------------------------------------------------------
 * Shared by the host and by cartridges. In a running cartridge the RAM is
 * the first JG_RAM_SIZE bytes of the WASM linear memory, so every address
 * below is also a valid guest pointer
 *
 * Each region starts where the previous one ends: the arithmetic stays in
 * the preprocessor and the layout cannot drift when a size changes. The
 * checks at the end fail the build if the regions overflow the RAM
 *
 * Multi-byte values are little-endian. The host reads them byte by byte,
 * never through a cast pointer, so alignment never matters to it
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

#ifndef JG_RAM_H
#define JG_RAM_H

#include "joguin/jg_utils.h"

//==============================================================================================================
// SCREEN
//==============================================================================================================
// NOTE: The screen lives on the GPU, not in RAM; colors are 0xRRGGBBAA
#define JG_SCREEN_WIDTH         480
#define JG_SCREEN_HEIGHT        272

#define JG_TILE_SIZE            8   // Tile size in pixels, for jg_map
#define JG_TILE_COUNT           256 // Tiles with flags per bank
#define JG_FLIP_X               1   // Sprite flip mask: mirror columns
#define JG_FLIP_Y               2   // Sprite flip mask: mirror rows

#define JG_MAP_WIDTH            240 // Map width in cells
#define JG_MAP_HEIGHT           136 // Map height in cells

//==============================================================================================================
// ASSETS
//==============================================================================================================
#define JG_ADDR_NULL_PAGE       0x00000 // Reserved, so a null pointer write hits nothing the console reads
#define JG_SIZE_NULL_PAGE       256
#define JG_ADDR_MAP             ( JG_ADDR_NULL_PAGE + JG_SIZE_NULL_PAGE ) // Map, one tile id per cell
#define JG_SIZE_MAP             ( JG_MAP_WIDTH * JG_MAP_HEIGHT )
#define JG_ADDR_PERSISTENT      ( JG_ADDR_MAP + JG_SIZE_MAP )             // Persistent data, 256 x u32 (4-byte aligned)
#define JG_SIZE_PERSISTENT      1024
#define JG_ADDR_FLAGS           ( JG_ADDR_PERSISTENT + JG_SIZE_PERSISTENT ) // Flags, 8 bits per tile, two banks
#define JG_SIZE_FLAGS           ( JG_TILE_COUNT * 2 )

//==============================================================================================================
// INPUT (written by the host before each update)
//==============================================================================================================
#define JG_GAMEPADS             4
#define JG_KEYS                 128

#define JG_ADDR_GAMEPADS        ( JG_ADDR_FLAGS + JG_SIZE_FLAGS )       // Gamepads, u16 each, bit n is button n
#define JG_SIZE_GAMEPADS        ( JG_GAMEPADS * 2 )
#define JG_ADDR_MOUSE           ( JG_ADDR_GAMEPADS + JG_SIZE_GAMEPADS ) // Mouse x, y (i16), buttons, scroll
#define JG_SIZE_MOUSE           6
#define JG_ADDR_KEYBOARD        ( JG_ADDR_MOUSE + JG_SIZE_MOUSE )       // Keyboard, one bit per key
#define JG_SIZE_KEYBOARD        ( JG_KEYS / 8 )
#define JG_ADDR_INPUT           JG_ADDR_GAMEPADS                        // Whole input region
#define JG_SIZE_INPUT           ( JG_SIZE_GAMEPADS + JG_SIZE_MOUSE + JG_SIZE_KEYBOARD )

#define JG_BTN_UP               0
#define JG_BTN_DOWN             1
#define JG_BTN_LEFT             2
#define JG_BTN_RIGHT            3
#define JG_BTN_A                4
#define JG_BTN_B                5
#define JG_BTN_X                6
#define JG_BTN_Y                7
#define JG_BTN_START            8
#define JG_BTN_COUNT            9 // Button id = gamepad * JG_BTN_COUNT + JG_BTN_*

#define JG_MOUSE_X              0 // Mouse fields, at JG_ADDR_MOUSE: x (i16), y (i16), buttons (u8), scroll (i8)
#define JG_MOUSE_Y              1
#define JG_MOUSE_BUTTONS        2
#define JG_MOUSE_SCROLL         3
#define JG_MOUSE_LEFT           ( 1u << 0 )
#define JG_MOUSE_MIDDLE         ( 1u << 1 )
#define JG_MOUSE_RIGHT          ( 1u << 2 )

// Key ids are USB HID usage ids, the same numbers as SDL scancodes and below JG_KEYS
#define JG_KEY_A                4  // A to Z: JG_KEY_A + 0..25
#define JG_KEY_1                30 // 1 to 9 then 0: JG_KEY_1 + 0..9
#define JG_KEY_RETURN           40
#define JG_KEY_ESCAPE           41
#define JG_KEY_BACKSPACE        42
#define JG_KEY_TAB              43
#define JG_KEY_SPACE            44
#define JG_KEY_RIGHT            79
#define JG_KEY_LEFT             80
#define JG_KEY_DOWN             81
#define JG_KEY_UP               82

//==============================================================================================================
// SOUND
//==============================================================================================================
#define JG_CHANNELS             4
#define JG_WAVES                16
#define JG_WAVE_VALUES          32                    // Samples per waveform, 4 bits each
#define JG_WAVE_BYTES           ( JG_WAVE_VALUES / 2 )
#define JG_SOUND_REGISTER_BYTES ( 2 + JG_WAVE_BYTES ) // Frequency (12 bits) and volume (4 bits), then a waveform
#define JG_SOUND_FREQ_MAX       4095                  // Register frequency in Hz, the low 12 bits
#define JG_SOUND_VOLUME_MAX     15                    // Register volume, the high 4 bits
#define JG_SFX_COUNT            64
#define JG_SFX_BYTES            66
#define JG_SFX_STEPS            32 // Steps of 2 bytes: volume (low 4 bits) and wave (high 4), then signed semitones
#define JG_SFX_SPEED            64 // Byte after the steps: ticks of 1/60 s per step (0 counts as 1)
#define JG_NOTES                96 // Notes 0..95 are C0..B7, 12 per octave
#define JG_MUSIC_PATTERNS       60
#define JG_MUSIC_PATTERN_ROWS   64
#define JG_MUSIC_TRACKS         8
#define JG_MUSIC_TRACK_BYTES    51
#define JG_MUSIC_FRAMES         16 // Frames of 3 bytes per track: 6 bits per channel, pattern 1..60 (0: none)
#define JG_MUSIC_TEMPO          48 // Track byte after the frames: ticks per row (0 counts as 1)
#define JG_MUSIC_ROWS           49 // Track byte: rows per pattern (0 counts as JG_MUSIC_PATTERN_ROWS)
#define JG_ROW_NOTE_OFF      97 // Row byte 0: 0 none, 1..96 note + 1, this stops the channel; byte 1 sfx, byte 2 volume
#define JG_MUSIC_STATE_TRACK 0  // Music state bytes: track playing + 1 (0: none), frame, row
#define JG_MUSIC_STATE_FRAME 1
#define JG_MUSIC_STATE_ROW   2

#define JG_ADDR_SOUND_REGISTERS ( JG_ADDR_KEYBOARD + JG_SIZE_KEYBOARD ) // Sound registers, one per channel
#define JG_SIZE_SOUND_REGISTERS ( JG_CHANNELS * JG_SOUND_REGISTER_BYTES )
#define JG_ADDR_WAVES           ( JG_ADDR_SOUND_REGISTERS + JG_SIZE_SOUND_REGISTERS ) // Waveforms
#define JG_SIZE_WAVES           ( JG_WAVES * JG_WAVE_BYTES )
#define JG_ADDR_SFX             ( JG_ADDR_WAVES + JG_SIZE_WAVES )                     // Sound effects
#define JG_SIZE_SFX             ( JG_SFX_COUNT * JG_SFX_BYTES )
#define JG_ADDR_MUSIC_PATTERNS  ( JG_ADDR_SFX + JG_SIZE_SFX )                         // Music patterns, 3 bytes per row
#define JG_SIZE_MUSIC_PATTERNS  ( JG_MUSIC_PATTERNS * JG_MUSIC_PATTERN_ROWS * 3 )
#define JG_ADDR_MUSIC_TRACKS    ( JG_ADDR_MUSIC_PATTERNS + JG_SIZE_MUSIC_PATTERNS )   // Music tracks
#define JG_SIZE_MUSIC_TRACKS    ( JG_MUSIC_TRACKS * JG_MUSIC_TRACK_BYTES )
#define JG_ADDR_MUSIC_STATE     ( JG_ADDR_MUSIC_TRACKS + JG_SIZE_MUSIC_TRACKS ) // Track, frame, row, stereo volume
#define JG_SIZE_MUSIC_STATE     8

//==============================================================================================================
// FREE AND TOTAL
//==============================================================================================================
// Like the PSP scratchpad: a 16 KiB block at a fixed place for hot data. Under the interpreter it is no faster
#define JG_ADDR_SCRATCHPAD      ( ( JG_ADDR_MUSIC_STATE + JG_SIZE_MUSIC_STATE + 15 ) & ~15 )
#define JG_SIZE_SCRATCHPAD      0x4000
#define JG_ADDR_FREE            ( JG_ADDR_SCRATCHPAD + JG_SIZE_SCRATCHPAD ) // Free for the cartridge

// Video memory is on the GPU, not mapped: the budget for cartridge textures, targets and buffers together.
// Past it jg_texture, jg_target and jg_buffer return 0. The console's screen is not counted
#define JG_VRAM_SIZE            0x200000  // 2 MiB
#define JG_RAM_SIZE             0x4000000 // 64 MiB, the main memory of a PSP-3000
#define JG_SIZE_FREE            ( JG_RAM_SIZE - JG_ADDR_FREE )

JG_STATIC_ASSERT( ram_fits, JG_ADDR_FREE <= JG_RAM_SIZE );
JG_STATIC_ASSERT( persistent_aligned, JG_ADDR_PERSISTENT % 4 == 0 );

#endif // JG_RAM_H
