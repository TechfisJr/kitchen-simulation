import {ShaderChunk} from 'three';

/* =====================================================================
 * Keeps broken pixels out of the frame, for every lit material.
 * With MSAA, a triangle edge can shade at a point just outside the triangle, where the interpolated normal
 * and texture frame degenerate: one or two pixels of upholstery or marble come out as NaN. Alone they
 * would never be noticed, but the glass (which samples a blurred copy of the room) and the bloom spread them
 * over the whole picture, and about one camera position in ten turned black.
 * The exponent bits are tested directly: compilers may drop isnan().
 * Import before any material compiles.
 * ===================================================================== */
const MARK='/* solavita guard */';
if(!ShaderChunk.opaque_fragment.includes(MARK))ShaderChunk.opaque_fragment+=`
${MARK}
{
 uvec4 guardBits=floatBitsToUint(gl_FragColor)&0x7f800000u;
 if(any(equal(guardBits,uvec4(0x7f800000u))))gl_FragColor=vec4(0.0,0.0,0.0,1.0);
 gl_FragColor.rgb=min(gl_FragColor.rgb,vec3(1000.0));
}
`;

/* The lamps stay a loop. three.js writes the lighting code out once per point light: nine copies of the whole
 * physical model in every shader, most of the compile time. None of the lamps cast shadows (only the sun does), so
 * the loop body needs no per-lamp shadow map and can run as a real loop. */
{
 const src=ShaderChunk.lights_fragment_begin,a=src.indexOf('#pragma unroll_loop_start'),b=src.indexOf('#pragma unroll_loop_end');
 const loop=src.slice(a,b);
 if(loop.includes('NUM_POINT_LIGHTS;')){
  const body=loop.replace('#pragma unroll_loop_start','').replace(/#if defined\( USE_SHADOWMAP \)[\s\S]*?#endif/,'');
  ShaderChunk.lights_fragment_begin=src.slice(0,a)+'#if NUM_POINT_LIGHT_SHADOWS > 0\n'+loop+'#pragma unroll_loop_end\n#else\n'+body+'#endif\n'+src.slice(b+'#pragma unroll_loop_end'.length);
 }
}
