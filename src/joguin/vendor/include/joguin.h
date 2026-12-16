/******************************** JOGUIN *********************************
 * joguin: Cartridge API, the only header a cartridge includes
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

#ifndef JOGUIN_H
#define JOGUIN_H

#include "joguin/jg_ram.h"
#include "joguin/jg_version.h"

#include <stdint.h>

// A cartridge built for wasm32 imports the API from module "env" and exports
// its callbacks; a native build (demos on the desktop host) links them directly
#if defined( __wasm__ )
#    define JG_IMPORT( name ) __attribute__( ( import_module( "env" ), import_name( #name ) ) )
#    define JG_EXPORT( name ) __attribute__( ( export_name( #name ) ) )
#else
#    define JG_IMPORT( name )
#    define JG_EXPORT( name )
#endif

//==============================================================================================================
// CALLBACKS (defined by the cartridge)
//==============================================================================================================
JG_EXPORT( cart_init ) void cart_init( void );     // Called once, after the cartridge is loaded
JG_EXPORT( cart_update ) void cart_update( void ); // Called 60 times per second, game logic
JG_EXPORT( cart_draw ) void cart_draw( void );     // Called after each update, drawing

//==============================================================================================================
// DRAWING
//==============================================================================================================
// NOTE: Colors are 0xRRGGBBAA, blended over what is there
#define JG_RGBA( r, g, b, a )                                                                                          \
    ( ( (uint32_t)( r ) << 24 ) | ( (uint32_t)( g ) << 16 ) | ( (uint32_t)( b ) << 8 ) | (uint32_t)( a ) )
#define JG_RGB( r, g, b ) JG_RGBA( r, g, b, 255 )
#define JG_WHITE          0xFFFFFFFFu                            // As a tint: draw the texture unchanged

JG_IMPORT( jg_cls ) void jg_cls( uint32_t color );               // Replace the clip area
JG_IMPORT( jg_pix ) void jg_pix( int x, int y, uint32_t color ); // Draw a pixel
JG_IMPORT( jg_line ) void jg_line( int x0, int y0, int x1, int y1, uint32_t color ); // Line, endpoints included
JG_IMPORT( jg_rect ) void jg_rect( int x, int y, int w, int h, uint32_t color );     // Filled rectangle
JG_IMPORT( jg_rectb ) void jg_rectb( int x, int y, int w, int h, uint32_t color );   // Rectangle outline
JG_IMPORT( jg_circ ) void jg_circ( int x, int y, int r, uint32_t color );            // Filled circle
JG_IMPORT( jg_circb ) void jg_circb( int x, int y, int r, uint32_t color );          // Circle outline
JG_IMPORT( jg_tri ) void jg_tri( int x0, int y0, int x1, int y1, int x2, int y2, uint32_t color ); // Filled triangle
JG_IMPORT( jg_trib )
void jg_trib( int x0, int y0, int x1, int y1, int x2, int y2, uint32_t color );                    // Triangle outline
JG_IMPORT( jg_clip )
void jg_clip( int x, int y, int w, int h ); // Limit drawing to a rectangle (w or h <= 0: whole screen)

//==============================================================================================================
// TEXTURES AND SPRITES
//==============================================================================================================
// Handles are positive ints, 0 is invalid; pixels are RGBA bytes, row 0 first
#define JG_RGBA8       0 // Texture format
#define JG_RGBA16F     1 // Texture format of targets only; jg_target fails where the GPU cannot render to it
#define JG_TEXTURE_MAX 2048
#define JG_SHEET       1 // Handle of the sprite sheet a .jgc brings (TEXR chunk)

JG_IMPORT( jg_texture ) int jg_texture( int w, int h, int format ); // New zeroed texture, 0 on failure
// A texel as a uint32_t: R, G, B, A in memory order (wasm and supported hosts are little-endian), not 0xRRGGBBAA
#define JG_TEXEL( r, g, b, a ) \
    ( (uint32_t)( r ) | ( (uint32_t)( g ) << 8 ) | ( (uint32_t)( b ) << 16 ) | ( (uint32_t)( a ) << 24 ) )
// Write a w x h block of pixels at (x, y) of a texture
JG_IMPORT( jg_texture_data ) void jg_texture_data( int tex, int x, int y, int w, int h, const void * pixels );
// Draw the (sx, sy, sw, sh) part of a texture into (dx, dy, dw, dh); flip: JG_FLIP_* mask; tint multiplies
JG_IMPORT( jg_spr )
void jg_spr( int tex, int sx, int sy, int sw, int sh, int dx, int dy, int dw, int dh, int flip, uint32_t tint );
// Draw map cells [cx, cx + cw) x [cy, cy + ch) at (sx, sy); ids index 8x8 cells of tex, row-major
JG_IMPORT( jg_map ) void jg_map( int tex, int cx, int cy, int cw, int ch, int sx, int sy, int scale );
JG_IMPORT( jg_mget ) int jg_mget( int cx, int cy );          // Get map cell (0 outside the map)
JG_IMPORT( jg_mset ) void jg_mset( int cx, int cy, int id ); // Set map cell

//==============================================================================================================
// TEXT
//==============================================================================================================
// Draw text with the system font, returns the width of the longest line in pixels
JG_IMPORT( jg_print ) int jg_print( const char * text, int x, int y, uint32_t color, int scale );

//==============================================================================================================
// SHADERS
//==============================================================================================================
// GLSL ES 3.00 without a #version line. The console declares for every stage:
//     uniform float jg_time; uniform vec2 jg_resolution;
// and for the fragment stage: in vec2 jg_uv (0, 0 top left to 1, 1 bottom right); out vec4 jg_color;
// Clip space is standard GL (+y up); textures and targets keep row 0 at the top, as jg_uv does.
// The built-in vertex shader (vs = 0) covers the target; a custom one must write gl_Position from gl_VertexID 0..2
#define JG_SHADER_SOURCE_MAX 65536
#define JG_TEXTURE_UNITS     8 // Sampler uniforms take a unit number, set with jg_uniform JG_INT

#define JG_FLOAT             0 // Uniform types
#define JG_VEC2              1
#define JG_VEC3              2
#define JG_VEC4              3
#define JG_INT               4
#define JG_MAT3              5
#define JG_MAT4              6
#define JG_UNIFORM_MAX       256 // Elements per jg_uniform call

JG_IMPORT( jg_shader ) int jg_shader( const char * vs, const char * fs ); // Compile and link, 0 on failure
JG_IMPORT( jg_use ) void jg_use( int shader );                            // Shader of jg_fullscreen and jg_uniform
JG_IMPORT( jg_uniform_loc ) int jg_uniform_loc( int shader, const char * name ); // -1 when not found
JG_IMPORT( jg_uniform ) void jg_uniform( int loc, int type, int count, const void * data ); // count elements
JG_IMPORT( jg_bind ) void jg_bind( int unit, int tex );  // Texture a sampler of that unit reads (0: none)
JG_IMPORT( jg_fullscreen ) void jg_fullscreen( void );   // Draw the used shader over the clip area, alpha blended

//==============================================================================================================
// RENDER TARGETS
//==============================================================================================================
// A target has 1..JG_TARGET_COLORS color textures, written by jg_color and, for more, by outputs the shader
// declares as layout(location = n). Everything is drawn into the current target; the screen is target 0.
// Textures of the current target cannot be drawn or bound while it is current
#define JG_TARGET_MAX    16
#define JG_TARGET_COLORS 4

JG_IMPORT( jg_target ) int jg_target( int w, int h, int colors, int format, int depth ); // New target, 0 on failure
JG_IMPORT( jg_target_texture ) int jg_target_texture( int target, int index ); // Color texture handle, 0 if none
JG_IMPORT( jg_set_target ) void jg_set_target( int target ); // Clip resets; back to the screen every frame

//==============================================================================================================
// MESHES
//==============================================================================================================
// jg_draw runs the used shader (with a custom vertex shader) over a mesh into the current target. Vertex
// attributes are floats, attribute i is `layout(location = i)`; indices are uint16_t. Instances differ by
// gl_InstanceID. Depth, culling and blending apply to jg_draw only and last until changed
#define JG_VERTEX_BUFFER   0 // Buffer kinds
#define JG_INDEX_BUFFER    1
#define JG_BUFFER_SIZE_MAX ( 4 << 20 )
#define JG_ATTRIBUTES_MAX  8

#define JG_TRIANGLES       0 // Primitives
#define JG_TRIANGLE_STRIP  1
#define JG_LINES           2
#define JG_POINTS          3

#define JG_BLEND_NONE      0 // Blend modes, the default is JG_BLEND_ALPHA
#define JG_BLEND_ALPHA     1
#define JG_BLEND_ADD       2
#define JG_CULL_NONE       0 // Cull modes, front faces are counter-clockwise
#define JG_CULL_BACK       1
#define JG_CULL_FRONT      2

JG_IMPORT( jg_buffer ) int jg_buffer( int kind, int size ); // New zeroed buffer of size bytes, 0 on failure
JG_IMPORT( jg_buffer_data ) void jg_buffer_data( int buffer, int offset, const void * data, int size );
// Mesh over a vertex buffer and an index buffer (0: none), layout holds the float count (1..4) of each attribute
JG_IMPORT( jg_mesh ) int jg_mesh( int vertex_buffer, int index_buffer, const int * layout, int attributes );
// Draw count vertices (indices when indexed) starting at first, instances times
JG_IMPORT( jg_draw ) void jg_draw( int mesh, int primitive, int first, int count, int instances );
JG_IMPORT( jg_clear_depth ) void jg_clear_depth( void );     // Reset the depth buffer of the current target
JG_IMPORT( jg_depth ) void jg_depth( int test, int write ); // Default: both off
JG_IMPORT( jg_cull ) void jg_cull( int mode );              // Default: JG_CULL_NONE
JG_IMPORT( jg_blend ) void jg_blend( int mode );

//==============================================================================================================
// INPUT
//==============================================================================================================
JG_IMPORT( jg_btn ) int jg_btn( int id );        // Button held, id = gamepad * JG_BTN_COUNT + JG_BTN_*
JG_IMPORT( jg_btnp ) int jg_btnp( int id );      // Button went down this frame
JG_IMPORT( jg_key ) int jg_key( int key );       // Key held, key is a JG_KEY_* id
JG_IMPORT( jg_keyp ) int jg_keyp( int key );     // Key went down this frame
JG_IMPORT( jg_mouse ) int jg_mouse( int field ); // Mouse JG_MOUSE_X, _Y, _BUTTONS or _SCROLL (0 for others)

//==============================================================================================================
// SOUND
//==============================================================================================================
// Play sfx id on channel 0..3 at note 0..95 for duration ticks (< 0: the whole sfx), volume 0..15; id < 0 stops
JG_IMPORT( jg_sfx ) void jg_sfx( int id, int note, int duration, int channel, int volume );
// Play track 0..7 from frame and row, again from frame 0 at its end when loop; track < 0 stops
JG_IMPORT( jg_music ) void jg_music( int track, int frame, int row, int loop );

//==============================================================================================================
// MEMORY AND SYSTEM
//==============================================================================================================
JG_IMPORT( jg_peek ) int jg_peek( int addr );             // Read a RAM byte (0 outside the RAM)
JG_IMPORT( jg_poke ) void jg_poke( int addr, int value ); // Write a RAM byte (ignored outside the RAM)
JG_IMPORT( jg_time ) int jg_time( void );                 // Milliseconds since the cartridge started, by frame count

#endif                                                    // JOGUIN_H
