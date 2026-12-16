#ifdef LANG_EN
// How many cache lines do I have to read to find my neighbours?
#else
// Quantas linhas de cache preciso ler para achar os meus vizinhos?
#endif

#define BOIDS 240
#include "scene.h"

#ifdef LANG_EN
// 8-byte positions that fit in a 64-byte cache line
#else
// Posições de 8 bytes que cabem em uma linha de cache de 64
#endif
#define LINE 8

static int line_read[BOIDS / LINE], lines, neighbours;

#ifdef LANG_EN
// Reading a boid brings its whole line from memory
#else
// Ler um boid traz da memória a linha inteira
#endif
static void
test( int i )
{
    int      line  = i / LINE;
    uint32_t color = is_near( i ) ? WHITE : YELLOW;

    if( !line_read[line] )
        {
            line_read[line] = 1;
            ++lines;
            jg_rect( line * 16, BAR, 15, 16, BROWN );
        }
    neighbours += is_near( i );
    draw_boid( i, color );
    jg_rect( i * 2, BAR, 1, 16, color );
}

#ifdef LANG_EN
// The search of the first example: my cell and the 8 around it
#else
// A busca do primeiro exemplo: a minha célula e as 8 ao redor
#endif
static void
search_grid( void )
{
    int cx = (int)me.x / CELL;
    int cy = (int)me.y / CELL;

    for( int y = cy - 1; y <= cy + 1; ++y )
        for( int x = cx - 1; x <= cx + 1; ++x )
            if( x >= 0 && x < COLS && y >= 0 && y < ROWS )
                {
                    draw_cell( x, y );
                    for( int i = first[y * COLS + x]; i >= 0; i = next[i] )
                        test( i );
                }
}

#ifdef LANG_EN
// Copies the boids cell by cell: close on the screen becomes close in memory.
// The button under the scene calls this function
#else
// Copia os boids célula por célula: quem está perto na tela fica perto na memória.
// O botão embaixo da cena chama esta função
#endif
JG_EXPORT( reorder ) void
reorder( void )
{
    static vec2 new_pos[BOIDS], new_vel[BOIDS];
    int         slot = 0;

    for( int c = 0; c < COLS * ROWS; ++c )
        for( int i = first[c]; i >= 0; i = next[i] )
            {
                new_pos[slot] = pos[i];
                new_vel[slot] = vel[i];
                ++slot;
            }
    for( int i = 0; i < BOIDS; ++i )
        {
            pos[i] = new_pos[i];
            vel[i] = new_vel[i];
        }
#ifdef LANG_EN
    // The indices changed
#else
    // Os índices mudaram
#endif
    build_grid();
}

void
cart_update( void )
{
    move_boids();
    build_grid();
    if( clicked() )
        reorder();
}

void
cart_draw( void )
{
    draw_scene();

#ifdef LANG_EN
    // The bar is the memory, one block per cache line
#else
    // A barra é a memória, um bloco por linha de cache
#endif
    for( int i = 0; i < BOIDS / LINE; ++i )
        {
            line_read[i] = 0;
            jg_rect( i * 16, BAR, 15, 16, DARK );
        }

    lines = neighbours = 0;
    search_grid();
#ifdef LANG_EN
    draw_panel( lines, "lines", neighbours );
#else
    draw_panel( lines, "linhas", neighbours );
#endif
}
