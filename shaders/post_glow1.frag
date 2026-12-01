#version 400

// inputs
uniform sampler2D 	tex_glow_prev_frame;
uniform vec2        one_per_glow_texture_size;
uniform float		time;

out vec4 outColor;

#define BUFFER tex_glow_prev_frame

// Lygia includes
#include "../lygia/color/space/srgb2rgb.glsl"
#include "../lygia/color/space/rgb2srgb.glsl"
#include "../lygia/color/luminance.glsl"

// Other includes
#include "./lib/common.frag"
#include "./lib/vbuffer.frag"
#include "./lib/material.frag"
#include "./lib/sdf.frag"
#include "./lib/noise.frag"

vec3 castRays(vec2 uv){
	const float rays = 256.0;
	const uint steps = 48u;

	float noise = getBlueNoise(0, ivec2(uv * GLOW_BOUNDS));
	vec3 color = vec3(0.0);

	vec2 center_pos = uv * (GLOW.size - vec2(1.0));

    // Outwards facing rays
	for(float ray_index = 0.0; ray_index < rays; ray_index++){
		float angle = (ray_index / rays + noise) * 6.28318530718;
		vec2 dir = vec2(cos(angle), sin(angle));

		float rayIntensity = 1.0;
		float dt = 0.0;
        vec2 ray_start_pos = center_pos;

        // Cast rays away from origin to stop all the rays hitting a single pixel
        ray_start_pos += (dir * 2.5);

		vec2 pos = ray_start_pos;

        // Ray starting off-screen
        if(pos.x < 0.0 || pos.x >= GLOW.size.x || pos.y < 0.0 || pos.y >= GLOW.size.y){
            continue;
        }

		for(uint step_index = 0; step_index < steps; step_index++){
			SDFSample sdfSample = sample_sdf(pos);
			float dist = sdfSample.dist * SDF_RANGE;
			float occlusionFactor = materialOcclusionFactor(sdfSample.material);

			if(sdfSample.material == 1u){
				// Transparent Emitter
				vec3 emitter_color = srgb2rgb(sample_particle_color(pos / GLOW_BOUNDS));
				color += emitter_color * dist * rayIntensity * 0.1;
				// color += emitter_color * rayIntensity;
			} else if(sdfSample.material == 2u){
				// Opaque Emitter
				vec3 emitter_color = srgb2rgb(sample_emitter_color(pos / GLOW_BOUNDS));
				color += emitter_color * rayIntensity;
				// Use the brightness of the emitter in the occlusion factor. This allows rays to more easily
				// penetrate dark particels like smoke, and limits ray penetration for very bright materials
				// like electricity in water
				occlusionFactor -= (luma(emitter_color) * 0.4);
			}

			rayIntensity *= pow(occlusionFactor, dist);

			if(rayIntensity < 0.005){
				break;
			}

			dt += max(1.0, dist);

			pos = ray_start_pos + dir * dt;

            // Ray off-screen
			if(pos.x < 0.0 || pos.x > GLOW_BOUNDS.x || pos.y < 0.0 || pos.y > GLOW_BOUNDS.y){
				break;
			}

		}
	}

	return color / rays;
}

vec3 monteCarlo(vec2 uv){
	// Glow monte carlo
	vec3 color = castRays(uv);

    // Expand into 16 bit range
    color *= 32.0;

	return color;
}

void main()
{
	outColor = vec4(texelFetch(BUFFER, st, 0).rgb, 1.0);

	if (within(VBUF_HDR)) {
        ivec2 hdr_st = global_st_to_vbuffer_st(st, VBUF_HDR);
		ivec2 snap_st = ivec2(hdr_st.x & ~1, hdr_st.y);
		vec2 uv = vbuffer_st_to_vbuffer_uv(snap_st, VBUF_HDR);

		vec3 glow = monteCarlo(uv);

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
	}

	if (within(SDF)) {
		ivec2 buf_st = global_st_to_vbuffer_st(st, SDF);

		// SDF Pipeline step 1b
		float distUpper = distanceFieldPassHorizontal(buf_st + ivec2(0, 0));
		float distLower = distanceFieldPassHorizontal(buf_st + ivec2(0, 121));

		outColor.rgb = vec3(
			distUpper,
			distLower,
			outColor.b
		);
	}
}
