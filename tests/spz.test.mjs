import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {gunzip,isGzip,parseSpz} from '../src/spz.js';
const near=(actual,expected,epsilon=1e-5)=>assert.ok(Math.abs(actual-expected)<epsilon,`${actual} != ${expected}`);
const header=(version,count,fractionalBits=12)=>{const bytes=new Uint8Array(16),view=new DataView(bytes.buffer);view.setUint32(0,0x5053474e,true);view.setUint32(4,version,true);view.setUint32(8,count,true);bytes[12]=0;bytes[13]=fractionalBits;return[...bytes]};
const fixed24=value=>{const fixed=Math.round(value*4096)&0xffffff;return[fixed&255,fixed>>8&255,fixed>>16&255]};
// Two splats, version 2: positions (1,2,-3) and (-.5,0,.25); the second has a 90° rotation about x.
const v2=new Uint8Array([...header(2,2),...[1,2,-3,-.5,0,.25].flatMap(fixed24),255,128,128,255,0,128,128,128,160,160,144,160,160,160,128,128,128,218,128,128]);
const model=parseSpz(v2.buffer);
assert.equal(model.vertexCount,2);assert.equal(model.triangleCount,0);assert.equal(model.indices.length,0);assert.equal(model.format,'SPZ v2 · SH degree 0');
// RUB source coordinates are flipped to RDF: y and z change sign.
assert.deepEqual([...model.positions],[1,-2,3,-.5,-0,-.25]);assert.deepEqual(model.min,[-.5,-2,-.25]);assert.deepEqual(model.max,[1,-0,3]);
near(model.splat.opacities[0],1);near(model.splat.opacities[1],128/255);
assert.deepEqual([...model.colors.subarray(0,3)],[128,255,0]);
[1,1,Math.exp(-1),1,1,1].forEach((value,index)=>near(model.splat.scales[index],value));
[1,0,0,0].forEach((value,index)=>near(model.splat.rotations[index],value,.01));
[Math.SQRT1_2,Math.SQRT1_2,0,0].forEach((value,index)=>near(model.splat.rotations[4+index],value,.01));
// Version 3 smallest-three quaternion: largest component y, x = +sqrt(1/2)·256/511, z = -that, w = 0.
const packed=(1<<30|256<<20|(512|256)<<10|0)>>>0,v3=new Uint8Array([...header(3,1),...fixed24(0),...fixed24(0),...fixed24(0),255,128,128,128,160,160,160,packed&255,packed>>>8&255,packed>>>16&255,packed>>>24]);
const small=Math.SQRT1_2*256/511,rotation=parseSpz(v3.buffer).splat.rotations;
[0,small,-Math.sqrt(1-2*small*small),small].forEach((value,index)=>near(rotation[index],value));
// Version 1 stores float16 positions.
const v1=new Uint8Array([...header(1,1),0,0x3c,0,0xc0,0,0x38,255,128,128,128,160,160,160,128,128,128]);
assert.deepEqual([...parseSpz(v1.buffer).positions],[1,2,-.5]);
const compressed=gzipSync(v2);assert.ok(isGzip(compressed.buffer.slice(compressed.byteOffset,compressed.byteOffset+compressed.byteLength)));assert.ok(!isGzip(v2.buffer));
assert.deepEqual([...parseSpz(await gunzip(compressed)).positions],[...model.positions]);
assert.throws(()=>parseSpz(new Uint8Array(16).buffer),/not a valid SPZ/);
assert.throws(()=>parseSpz(new Uint8Array(header(9,1)).buffer),/Unsupported SPZ version: 9/);
assert.throws(()=>parseSpz(v2.buffer.slice(0,30)),/truncated/);
console.log('SPZ tests passed');
