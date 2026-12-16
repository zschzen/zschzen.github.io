#ifdef LANG_EN
// The scene of the examples: moving boids, the grid and the drawing. Whoever includes it defines BOIDS.
// SOHNE, Leandro Peres (@zschzen), GNU AGPL 3.0 or later
#else
// A cena dos exemplos: boids que andam, a grade e o desenho. Quem inclui define BOIDS.
// SOHNE, Leandro Peres (@zschzen), GNU AGPL 3.0 ou posterior
#endif

#include "joguin/joguin.h"

#ifdef LANG_EN
// Side of a cell, the same as the view radius
#else
// Lado da célula, igual ao raio de visão
#endif
#define CELL   32
#define COLS   15
#define ROWS   7
#ifdef LANG_EN
// The panel sits below the scene
#else
// Abaixo da cena fica o painel
#endif
#define PANEL  ( ROWS * CELL )
#ifdef LANG_EN
// And, at its end, a bar 16 pixels tall
#else
// E, no fim dele, uma barra de 16 pixels
#endif
#define BAR    ( PANEL + 32 )

#define DARK   JG_RGB( 34, 37, 46 )
#define CELLS  JG_RGB( 58, 64, 80 )
#define GRAY   JG_RGB( 92, 99, 115 )
#define LIGHT  JG_RGB( 163, 169, 181 )
#define BROWN  JG_RGB( 120, 88, 28 )
#define YELLOW JG_RGB( 255, 190, 60 )
#define WHITE  JG_WHITE

typedef struct vec2
{
    float x, y;
} vec2;

static vec2 pos[BOIDS], vel[BOIDS];
#ifdef LANG_EN
// The pointer, playing the part of a boid
#else
// O ponteiro, que faz o papel de um boid
#endif
static vec2 me;
#ifdef LANG_EN
// First boid of each cell, -1 if empty
#else
// Primeiro boid de cada célula, -1 se vazia
#endif
static int  first[COLS * ROWS];
#ifdef LANG_EN
// Next boid of the same cell, -1 on the last
#else
// Próximo boid da mesma célula, -1 no último
#endif
static int  next[BOIDS];

static inline float
rnd( float lo, float hi )
{
    static uint32_t seed = 7;

    seed = seed * 1664525u + 1013904223u;
    return lo + ( hi - lo ) * (float)( seed >> 8 ) / 16777216.0f;
}

void
cart_init( void )
{
    for( int i = 0; i < BOIDS; ++i )
        {
            pos[i] = ( vec2 ){ rnd( 0, JG_SCREEN_WIDTH - 1 ), rnd( 0, PANEL - 1 ) };
            vel[i] = ( vec2 ){ rnd( -0.5f, 0.5f ), rnd( -0.5f, 0.5f ) };
        }
}

#ifdef LANG_EN
// Moves, and turns back at the edge
#else
// Anda e volta ao bater na borda
#endif
static inline void
move( float * p, float * v, float max )
{
    if( *p + *v < 0 || *p + *v >= max )
        *v = -*v;
    *p += *v;
}

static inline void
move_boids( void )
{
    int x = jg_mouse( JG_MOUSE_X );
    int y = jg_mouse( JG_MOUSE_Y );

    me = ( vec2 ){ (float)x, (float)JG_CLAMP( y, 0, PANEL - 1 ) };
#ifdef LANG_EN
    // The pointer has not been here yet
#else
    // O ponteiro ainda não passou por aqui
#endif
    if( x == 0 && y == 0 )
        me = ( vec2 ){ JG_SCREEN_WIDTH / 2, PANEL / 2 };

    for( int i = 0; i < BOIDS; ++i )
        {
            move( &pos[i].x, &vel[i].x, JG_SCREEN_WIDTH );
            move( &pos[i].y, &vel[i].y, PANEL );
        }
}

static inline int
clicked( void )
{
    static int before;
    int        now   = ( jg_mouse( JG_MOUSE_BUTTONS ) & JG_MOUSE_LEFT ) != 0 || jg_btn( JG_BTN_A );
    int        click = now && !before;

    before = now;
    return click;
}

static inline void
build_grid( void )
{
    for( int c = 0; c < COLS * ROWS; ++c )
        first[c] = -1;
    for( int i = BOIDS - 1; i >= 0; --i )
        {
            int c    = (int)pos[i].y / CELL * COLS + (int)pos[i].x / CELL;
            next[i]  = first[c];
            first[c] = i;
        }
}

static inline int
is_near( int i )
{
    float dx = pos[i].x - me.x;
    float dy = pos[i].y - me.y;

    return dx * dx + dy * dy < CELL * CELL;
}

static inline void
draw_boid( int i, uint32_t color )
{
    jg_circ( (int)pos[i].x, (int)pos[i].y, 2, color );
}

#ifdef LANG_EN
// Outlines a cell of the grid
#else
// Contorna uma célula da grade
#endif
static inline void
draw_cell( int x, int y )
{
    jg_rectb( x * CELL, y * CELL, CELL + 1, CELL + 1, CELLS );
}

static inline void
draw_scene( void )
{
    jg_cls( JG_RGB( 16, 18, 24 ) );
    for( int i = 0; i < BOIDS; ++i )
        draw_boid( i, GRAY );
    jg_circb( (int)me.x, (int)me.y, CELL, WHITE );
    jg_tri( (int)me.x, (int)me.y - 6, (int)me.x - 4, (int)me.y + 4, (int)me.x + 4, (int)me.y + 4, WHITE );
}

#ifdef LANG_EN
// Writes the number and its label on the panel
#else
// Escreve o número e o rótulo no painel
#endif
static inline void
print_count( int value, const char * label, int x, uint32_t color )
{
    char   digits[12];
    char * at = digits + 11;

    *at = '\0';
    do
        {
            *--at = (char)( '0' + value % 10 );
            value /= 10;
        }
    while( value > 0 );
    x += jg_print( at, x, PANEL + 8, color, 2 );
    jg_print( label, x + 8, PANEL + 8, color, 2 );
}

static inline void
draw_panel( int cost, const char * label, int neighbours )
{
    print_count( cost, label, 8, YELLOW );
#ifdef LANG_EN
    print_count( neighbours, "neighbours", 160, WHITE );
#else
    print_count( neighbours, "vizinhos", 160, WHITE );
#endif
}
