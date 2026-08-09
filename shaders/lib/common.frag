#ifndef INCLUDE_COMMON
#define INCLUDE_COMMON

#define FRAME_COUNTER ivec2(430, 0)
#define RTX_NORMAL
#ifdef RTX_NORMAL
// SDF scaling factor make derivative functions produce better output
#define SDF_RANGE 63.0
#else
#define SDF_RANGE 255.0
#endif
#define RTX_NORMAL_AMOUNT 1.0

struct SDFSample {
	float dist;
	uint material;
};

struct VBuffer {
	vec2 pos;
	vec2 size;
};

int get_frame(){
	vec4 t = texelFetch(BUFFER, FRAME_COUNTER, 0);
	int frame = int(t.r * 255.0 + t.g * 255.0 * 256.0 + t.b * 255.0 * 256.0 * 256.0);
	return frame;
}

ivec2 st = ivec2(gl_FragCoord.xy);

#endif