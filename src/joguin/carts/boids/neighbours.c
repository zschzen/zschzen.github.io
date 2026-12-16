#ifdef LANG_EN
// How many boids do I have to test to find my neighbours?
#else
// Quantos boids preciso testar para achar os meus vizinhos?
#endif

#ifdef LANG_EN
// Try 480
#else
// Experimente 480
#endif
#define BOIDS 240
#include "scene.h"

static int use_grid, tests, neighbours;

#ifdef LANG_EN
// Every test has a cost, whether the boid is a neighbour or not
#else
// Cada teste tem um custo, seja o boid vizinho ou não
#endif
static void
test( int i )
{
    ++tests;
    neighbours += is_near( i );
    draw_boid( i, is_near( i ) ? WHITE : YELLOW );
}

#ifdef LANG_EN
// Way 1: test everyone
#else
// Jeito 1: testar todo mundo
#endif
static void
search_all( void )
{
    for( int i = 0; i < BOIDS; ++i )
        test( i );
}

#ifdef LANG_EN
// Way 2: test only who is in my cell and in the 8 around it
#else
// Jeito 2: testar só quem está na minha célula e nas 8 ao redor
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
// The button under the scene calls this function
#else
// O botão embaixo da cena chama esta função
#endif
JG_EXPORT( swap_search ) void
swap_search( void )
{
    use_grid = !use_grid;
}

void
cart_update( void )
{
    move_boids();
    build_grid();
    if( clicked() )
        swap_search();
}

void
cart_draw( void )
{
    draw_scene();

    tests = neighbours = 0;
    if( use_grid )
        search_grid();
    else
        search_all();

#ifdef LANG_EN
    // The whole bar is all the boids
#else
    // A barra inteira são todos os boids
#endif
    jg_rect( 0, BAR, JG_SCREEN_WIDTH, 16, DARK );
    jg_rect( 0, BAR, tests * JG_SCREEN_WIDTH / BOIDS, 16, YELLOW );
    jg_rect( 0, BAR, neighbours * JG_SCREEN_WIDTH / BOIDS, 16, WHITE );
#ifdef LANG_EN
    draw_panel( tests, "tests", neighbours );
    jg_print( use_grid ? "grid" : "all", 412, PANEL + 8, LIGHT, 2 );
#else
    draw_panel( tests, "testes", neighbours );
    jg_print( use_grid ? "grade" : "todos", 412, PANEL + 8, LIGHT, 2 );
#endif
}
