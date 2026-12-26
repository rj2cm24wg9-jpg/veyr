// The scans the ground is made of. A scan carries only light, dark and relief (its average is MID); the colour is painted.

#include "look.gdshaderinc"

uniform sampler2DArray ground_color : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2DArray ground_relief : filter_linear_mipmap_anisotropic, repeat_enable;

const float MID = 0.36;
const int GRASS = 0;
const int LITTER = 1;
const int DIRT = 2;
const int MUD = 3;
const int COBBLE = 4;
const int ROCK = 5;
const int MOSS = 6;
const int CLIFF = 7;
// tiles a metre
const float TILE[8] = { 0.37, 0.69, 0.345, 0.526, 0.588, 0.303, 0.435, 0.16 };
