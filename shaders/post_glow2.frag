#version 400
#extension GL_ARB_gpu_shader5 : enable

// inputs
uniform sampler2D 	tex_glow_source;
uniform sampler2D 	tex_glow_source_particles;
uniform sampler2D 	tex_glow_prev_frame;
uniform vec2        one_per_glow_texture_size;
uniform float		time;

out vec4 outColor;

#define BUFFER tex_glow_prev_frame
#define RTX_PARTICLE_THRESHOLD 0.001
#define RTX_PARTICLE_CURVE 0.5
#define RTX_PARTICLE_FILL_AIR_ONLY

// Lygia includes
#include "../lygia/math/const.glsl"
#include "../lygia/color/space/srgb2rgb.glsl"
#include "../lygia/color/space/rgb2srgb.glsl"
#include "../lygia/color/luminance.glsl"

// Other includes
#include "./lib/common.frag"
#include "./lib/vbuffer.frag"
#include "./lib/material.frag"
#include "./lib/sdf.frag"

// ============================================================================

vec2 uv = gl_FragCoord.xy / GLOW_BOUNDS;

vec3 advance_frame(){
	int frame = get_frame();
	frame += 1;
	vec3 color = vec3(
		(frame % 256) / 255.0,
		(frame / 256 % 256) / 255.0,
		(frame / 256 / 256 % 256) / 255.0
	);
	return color;
}

uint getMaterial(ivec2 st) {
	uint mat_here = getMaterialType(texelFetch(tex_glow_source, st, 0));
	return mat_here;
}

vec3 sample_glow_source_st(ivec2 st, uint material){
	ivec2 st_clamped = clamp(st, ivec2(0), ivec2(GLOW_BOUNDS));
	vec4 s = texelFetch(tex_glow_source, st_clamped, 0);

	if(getMaterialType(s) != material) {
		return vec3(0.0);
	}

	return s.rgb * 4.0;
}

vec3 sample_glow_source_average(vec2 uv, uint material){
	ivec2 st = ivec2(uv * GLOW_BOUNDS);
	vec3 sum = vec3(0.0);
	float count = 0.0;

	// This would ideally be a direct 4x downscale, but the color buffers are slightly
	// smaller than 1/4 the size of the glow source texture so we have to scan a 5x5 area
	// to make sure nothing is missed

	sum += srgb2rgb(sample_glow_source_st(st + ivec2( 0,  0), material));
	sum += srgb2rgb(sample_glow_source_st(st + ivec2( 1,  0), material));
	sum += srgb2rgb(sample_glow_source_st(st + ivec2( 2,  0), material));
	sum += srgb2rgb(sample_glow_source_st(st + ivec2( 3,  0), material));
	sum += srgb2rgb(sample_glow_source_st(st + ivec2( 0,  1), material));
	sum += srgb2rgb(sample_glow_source_st(st + ivec2( 1,  1), material));
	sum += srgb2rgb(sample_glow_source_st(st + ivec2( 2,  1), material));
	sum += srgb2rgb(sample_glow_source_st(st + ivec2( 3,  1), material));
	sum += srgb2rgb(sample_glow_source_st(st + ivec2( 0,  2), material));
	sum += srgb2rgb(sample_glow_source_st(st + ivec2( 1,  2), material));
	sum += srgb2rgb(sample_glow_source_st(st + ivec2( 2,  2), material));
	sum += srgb2rgb(sample_glow_source_st(st + ivec2( 3,  2), material));
	sum += srgb2rgb(sample_glow_source_st(st + ivec2( 0,  3), material));
	sum += srgb2rgb(sample_glow_source_st(st + ivec2( 1,  3), material));
	sum += srgb2rgb(sample_glow_source_st(st + ivec2( 2,  3), material));
	sum += srgb2rgb(sample_glow_source_st(st + ivec2( 3,  3), material));

	count += 16.0;

	// Edge case, as source glow texture is 2 pixels taller than the 1/4 scaled
	// buffer we're filling
	if(st.y == 59){
		sum += srgb2rgb(sample_glow_source_st(st + ivec2( 0,  4), material));
		sum += srgb2rgb(sample_glow_source_st(st + ivec2( 1,  4), material));
		sum += srgb2rgb(sample_glow_source_st(st + ivec2( 2,  4), material));
		sum += srgb2rgb(sample_glow_source_st(st + ivec2( 3,  4), material));
		sum += srgb2rgb(sample_glow_source_st(st + ivec2( 0,  5), material));
		sum += srgb2rgb(sample_glow_source_st(st + ivec2( 1,  5), material));
		sum += srgb2rgb(sample_glow_source_st(st + ivec2( 2,  5), material));
		sum += srgb2rgb(sample_glow_source_st(st + ivec2( 3,  5), material));
		count += 8.0;
	}

	return sum / count;
}

vec3 sample_glow_source_max(vec2 uv, uint material){
	ivec2 st = ivec2(uv * GLOW_BOUNDS);
	vec3 sum = vec3(0.0);

	// This would ideally be a direct 4x downscale, but the color buffers are slightly
	// smaller than 1/4 the size of the glow source texture so we have to scan a 5x5 area
	// to make sure nothing is missed

	sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 0,  0), material)));
	sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 1,  0), material)));
	sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 2,  0), material)));
	sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 3,  0), material)));
	sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 0,  1), material)));
	sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 1,  1), material)));
	sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 2,  1), material)));
	sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 3,  1), material)));
	sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 0,  2), material)));
	sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 1,  2), material)));
	sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 2,  2), material)));
	sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 3,  2), material)));
	sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 0,  3), material)));
	sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 1,  3), material)));
	sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 2,  3), material)));
	sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 3,  3), material)));

	// Edge case, as source glow texture is 2 pixels taller than the 1/4 scaled
	// buffer we're filling
	if(st.y == 59){
		sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 0,  4), material)));
		sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 1,  4), material)));
		sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 2,  4), material)));
		sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 3,  4), material)));
		sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 0,  5), material)));
		sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 1,  5), material)));
		sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 2,  5), material)));
		sum = max(sum, srgb2rgb(sample_glow_source_st(st + ivec2( 3,  5), material)));
	}

	return sum;
}


// TODO: Use Lygia imported version
vec3 smartDeNoise(vec2 uv, vec2 pixel, float sigma, float kSigma, float threshold) {
    float radius = floor(kSigma*sigma + 0.5);
    float radQ = radius * radius;

    float invSigmaQx2 = 0.5 / (sigma * sigma);      // 1.0 / (sigma^2 * 2.0)
    float invSigmaQx2PI = INV_PI * invSigmaQx2;    // 1.0 / (sqrt(PI) * sigma)

    float invThresholdSqx2 = 0.5 / (threshold * threshold);  // 1.0 / (sigma^2 * 2.0)
    float invThresholdSqrt2PI = INV_SQRT_TAU / threshold;   // 1.0 / (sqrt(2*PI) * sigma)

    vec3 centrPx = sample_hdr_buffer(uv);

    float zBuff = 0.0;
    vec3 aBuff = vec3(0.0);
    for(float x=-radius; x <= radius; x++) {
        // circular kernel
        float pt = sqrt(radQ-x*x);
        for(float y=-pt; y <= pt; y++) {
            vec2 d = vec2(x,y);

            // gaussian factor
            float blurFactor = exp( -dot(d , d) * invSigmaQx2 ) * invSigmaQx2PI;
            vec3 walkPx = sample_hdr_buffer(uv+d*pixel);

            // adaptive
            vec3 dC = walkPx-centrPx;
            float deltaFactor = exp( -dot(dC, dC) * invThresholdSqx2) * invThresholdSqrt2PI * blurFactor;

            zBuff += deltaFactor;
            aBuff += deltaFactor*walkPx;
        }
    }
    return aBuff/zBuff;
}

vec3 downsample_particle_glow(vec2 uv){
	vec3 particle_glow = vec3(0.0);

	const vec2 pixel = 1.0 / vec2(430.0, 242.0);

	// Old downsample
	particle_glow += srgb2rgb(texture2D(tex_glow_source_particles, uv + vec2(-pixel.x, -pixel.y)).rgb);
	particle_glow += srgb2rgb(texture2D(tex_glow_source_particles, uv + vec2( pixel.x, -pixel.y)).rgb);
	particle_glow += srgb2rgb(texture2D(tex_glow_source_particles, uv + vec2(-pixel.x,  pixel.y)).rgb);
	particle_glow += srgb2rgb(texture2D(tex_glow_source_particles, uv + vec2( pixel.x,  pixel.y)).rgb);
	particle_glow *= 0.25;

	// Many particles can stack on top of eachother, so this is made nonlinear to reduce extremes
	particle_glow = vec3(
		pow(particle_glow.r, RTX_PARTICLE_CURVE),
		pow(particle_glow.g, RTX_PARTICLE_CURVE),
		pow(particle_glow.b, RTX_PARTICLE_CURVE)
	);

	return particle_glow;
}

vec3 sample_particle_glow(vec2 uv){
	vec2 particle_uv = vec2(uv.x, 1.0 - uv.y);
	vec3 particle_glow = downsample_particle_glow(particle_uv);
	return particle_glow;
}

vec3 expand_color(vec2 uv, VBuffer buff){
	ivec2 st = ivec2(round(uv * (buff.size - vec2(1.0)))) + ivec2(buff.pos);
	ivec2 buff_min = ivec2(buff.pos);
	ivec2 buff_max = ivec2(buff.pos) + ivec2(buff.size) - ivec2(1);
	vec3 s = vec3(0.0);

	s = max(s, srgb2rgb(texelFetch(BUFFER, clamp(st + ivec2(-1,-1), buff_min, buff_max), 0).rgb));
	s = max(s, srgb2rgb(texelFetch(BUFFER, clamp(st + ivec2( 0,-1), buff_min, buff_max), 0).rgb));
	s = max(s, srgb2rgb(texelFetch(BUFFER, clamp(st + ivec2( 1,-1), buff_min, buff_max), 0).rgb));
	s = max(s, srgb2rgb(texelFetch(BUFFER, clamp(st + ivec2(-1, 0), buff_min, buff_max), 0).rgb));
	s = max(s, srgb2rgb(texelFetch(BUFFER, clamp(st + ivec2( 0, 0), buff_min, buff_max), 0).rgb));
	s = max(s, srgb2rgb(texelFetch(BUFFER, clamp(st + ivec2( 1, 0), buff_min, buff_max), 0).rgb));
	s = max(s, srgb2rgb(texelFetch(BUFFER, clamp(st + ivec2(-1, 1), buff_min, buff_max), 0).rgb));
	s = max(s, srgb2rgb(texelFetch(BUFFER, clamp(st + ivec2( 0, 1), buff_min, buff_max), 0).rgb));
	s = max(s, srgb2rgb(texelFetch(BUFFER, clamp(st + ivec2( 1, 1), buff_min, buff_max), 0).rgb));

	return s;
}

void main(){
	outColor = vec4(0.0, 0.0, 0.0, 1.0);

	if (st == FRAME_COUNTER) {
		outColor.rgb = advance_frame();
	}

    if (within(VBUF_COLOR_OPAQUE_0)) {
		vec2 uv = global_st_to_vbuffer_uv(st, VBUF_COLOR_OPAQUE_0);
		outColor.rgb = rgb2srgb(sample_glow_source_max(uv, 2u));
    }

    if (within(VBUF_COLOR_OPAQUE_1)) {
		vec2 uv = global_st_to_vbuffer_uv(st, VBUF_COLOR_OPAQUE_1);
        outColor.rgb = rgb2srgb(expand_color(uv, VBUF_COLOR_OPAQUE_0));
    }

    if (within(VBUF_COLOR_TRANSPARENT_0)) {
		vec2 uv = global_st_to_vbuffer_uv(st, VBUF_COLOR_TRANSPARENT_0);
		vec3 particle_color = sample_particle_glow(uv);
		vec3 material_color = sample_glow_source_average(uv, 1u);
		outColor.rgb = rgb2srgb(particle_color + material_color);
    }

    if (within(VBUF_COLOR_TRANSPARENT_1)) {
		vec2 uv = global_st_to_vbuffer_uv(st, VBUF_COLOR_TRANSPARENT_1);
        outColor.rgb = rgb2srgb(expand_color(uv, VBUF_COLOR_TRANSPARENT_0));
    }

    if (within(VBUF_NORMAL_0)) {
		vec2 uv = global_st_to_vbuffer_uv(st, VBUF_NORMAL_0);
		outColor.rgb = vec3(uv, 0.0);
    }

    if (within(VBUF_NORMAL_1)) {
		vec2 uv = global_st_to_vbuffer_uv(st, VBUF_NORMAL_1);
		outColor.rgb = vec3(uv, 0.0);
    }

	if (within(SDF)) {
		// ivec2 sdf_st = global_st_to_vbuffer_st(st, SDF);
		ivec2 sdf_st_upper = st - ivec2(SDF.pos);
		ivec2 sdf_st_lower = sdf_st_upper + ivec2(0, 121);

		// Bits:
		//   - 0-1: Current material for upper half of screen
		//   - 2-3: Current material for lower half of screen
		//   - 4-5: Previous material for upper half of screen
		//   - 6-7: Previous material for lower half of screen
		uint materialUpper = getMaterial(sdf_st_upper);
		uint materialLower = getMaterial(sdf_st_lower);

		// Fill in material for particle pixels
		#ifdef RTX_PARTICLE_FILL_AIR_ONLY
		if (materialLower == 3u){
		#endif
			vec2 uv_lower = vbuffer_st_to_vbuffer_uv(sdf_st_lower, SDF) * vec2(1.0, 0.5);
			vec3 particle_lower = sample_particle_glow(uv_lower);
			if (max(max(particle_lower.r, particle_lower.g),particle_lower.b) > RTX_PARTICLE_THRESHOLD){
				materialLower = 1u;
			}
		#ifdef RTX_PARTICLE_FILL_AIR_ONLY
		}
		#endif

		#ifdef RTX_PARTICLE_FILL_AIR_ONLY
		if (materialUpper == 3u){
		#endif
			vec2 uv_upper = vbuffer_st_to_vbuffer_uv(sdf_st_upper, SDF) * vec2(1.0, 0.5);
			vec3 particle_upper = sample_particle_glow(uv_upper);
			if (max(max(particle_upper.r, particle_upper.g), particle_upper.b) > RTX_PARTICLE_THRESHOLD){
				materialUpper = 1u;
			}
		#ifdef RTX_PARTICLE_FILL_AIR_ONLY
		}
		#endif

		uint currentMaterials = materialUpper << 2 | materialLower;

		vec3 previousFrame = texelFetch(BUFFER, st, 0).rgb;
		uint previousMaterials = uint(previousFrame.b * 255.0) >> 4 & 0xF;
		uint combinedMaterials = currentMaterials << 4 | previousMaterials;

		float materials = float(combinedMaterials) / 255.0;


		// Pipeline step 2a
		//   - SDF Second pass (vertical)

		// True distances, max 255
		float distUpper = distanceFieldPassVertical(sdf_st_upper);
		float distLower = distanceFieldPassVertical(sdf_st_lower);

		distLower = min(distLower, SDF_RANGE) / SDF_RANGE;
		distUpper = min(distUpper, SDF_RANGE) / SDF_RANGE;

		outColor.rgb = vec3(
			distUpper,
			distLower,
			materials
		);
	}

	if (within(VBUF_HDR)) {
        // outColor.rgb = texelFetch(BUFFER, st, 0).rgb;
		// return;

        ivec2 hdr_st = global_st_to_vbuffer_st(st, VBUF_HDR);
		ivec2 snap_st = ivec2(hdr_st.x & ~1, hdr_st.y);
		vec2 uv = vbuffer_st_to_vbuffer_uv(snap_st, VBUF_HDR);

		// === Denoising ===

		float sigma = 1.5;
		float kSigma = 3.0;
		float threshold = 2.0;
		vec2 pixel = vec2(1.0) / vec2(107.0, 60.0);
		vec3 glow = smartDeNoise(uv, pixel, sigma, kSigma, threshold);

		uvec3 glow_bits = uvec3(glow * 255.0);
		glow_bits = min(glow_bits, 0xFFFFu);

        if ((hdr_st.x & 1) == 0) {
			// High bits
            glow = vec3((glow_bits >> 8) & 0xFFu) / 255.0;
        } else {
			// Low bits
            glow = vec3(glow_bits & 0xFFu) / 255.0;
        }

        outColor.rgb = glow;

		// Skip denoising
		// if((get_frame() & 64) == 64){
		// outColor.rgb = texelFetch(BUFFER, st + ivec2(0, 0), 0).rgb;
		// }
    }
}
