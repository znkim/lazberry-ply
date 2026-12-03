import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parsePly} from '../src/ply.js';
import {createPreviewGeometry} from '../src/viewport-utils.js';

const file=await readFile(new URL('../src/assets/preview-raspberry.ply',import.meta.url));
const model=parsePly(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
assert.ok(file.byteLength<64*1024,'Preview model must stay small enough to load instantly');
assert.ok(model.triangleCount>0&&model.triangleCount<=2000);

const preview=createPreviewGeometry(model,.6);
assert.equal(preview.positions.length,model.vertexCount*3);
assert.equal(preview.colors.length,model.vertexCount*3);
assert.equal(preview.indices.length,model.triangleCount*3);
assert.ok(preview.indices.every(index=>index<model.vertexCount));
const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
for(let i=0;i<preview.positions.length;i+=3)for(let axis=0;axis<3;axis++){min[axis]=Math.min(min[axis],preview.positions[i+axis]);max[axis]=Math.max(max[axis],preview.positions[i+axis])}
const size=max.map((value,axis)=>value-min[axis]);
assert.ok(Math.abs(Math.max(...size)-.6)<1e-5);
assert.equal(size.indexOf(Math.max(...size)),1,'The raspberry must stand upright in the viewport');
assert.ok(new Set(Array.from({length:model.vertexCount},(_,index)=>preview.colors.slice(index*3,index*3+3).join(','))).size>2,'Preview model must carry vertex colors');

console.log('Viewport utility tests passed');
