/*
author: John Hable
description: Tonemapping function from presentation, uncharted 2 HDR Lighting, Page 142 to 143
use: <vec3|vec4> tonemapUncharted2(<vec3|vec4> x)
Values tuned for Noita RTX
*/

#ifndef FNC_TONEMAPUNCHARTED2CUSTOM
#define FNC_TONEMAPUNCHARTED2CUSTOM
vec3 tonemapUncharted2Custom(vec3 v) {
    float A = 0.10; // 0.22 Shoulder Strength
    float B = 0.30; // 0.30 Linear Strength
    float C = 0.10; // 0.10 Linear Angle
    float D = 0.20; // 0.20 Toe Strength
    float E = 0.01; // 0.01 Toe Numerator
    float F = 0.30; // 0.30 Toe Denominator
    float W = 16.2; // 11.2 White Point
    
    vec4 x = vec4(v, W);
    x = ((x*(A*x+C*B)+D*E)/(x*(A*x+B)+D*F))-E/F;
    return x.xyz / x.w;
}

vec4 tonemapUncharted2Custom(const vec4 x) { return vec4( tonemapUncharted2Custom(x.rgb), x.a); }
#endif