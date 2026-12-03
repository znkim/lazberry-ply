// Niantic SPZ (gzip-compressed, quantized 3D Gaussian splat) support, versions 1–3.
// Layout after the 16-byte header: all positions, alphas, colors, scales, rotations, then spherical harmonics.
const MAGIC=0x5053474e,HEADER_SIZE=16,MAX_POINTS=10000000,COLOR_SCALE=.15,SH_C0=.28209479177387814;

export function isGzip(buffer){const bytes=new Uint8Array(buffer,0,Math.min(2,buffer.byteLength));return bytes[0]===0x1f&&bytes[1]===0x8b}
export async function gunzip(buffer){
  try{return await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()}
  catch{throw new Error('Could not decompress the SPZ file; it may be corrupted.')}
}

function halfToFloat(half){const exponent=half>>10&31,fraction=half&1023,sign=half&0x8000?-1:1;return sign*(exponent===0?fraction*2**-24:exponent===31?(fraction?NaN:Infinity):(1+fraction/1024)*2**(exponent-15))}
// Version 3 packs the three smallest quaternion components (x,y,z,w order) as 9-bit magnitude + sign, with the largest index in the top two bits.
function smallestThree(packed,out){
  const largest=packed>>>30;let sum=0;
  for(let i=3;i>=0;i--){if(i===largest)continue;const value=Math.SQRT1_2*(packed&511)/511;out[i]=packed&512?-value:value;sum+=value*value;packed>>>=10}
  out[largest]=Math.sqrt(Math.max(0,1-sum));
}

// Takes the decompressed bytes. SPZ stores RUB (y up, z back) coordinates; they are flipped to the RDF
// convention of 3DGS PLY files so the same scene opens identically from either format.
export function parseSpz(buffer){
  if(buffer.byteLength<HEADER_SIZE)throw new Error('This SPZ file is truncated.');
  const view=new DataView(buffer),version=view.getUint32(4,true),count=view.getUint32(8,true),shDegree=view.getUint8(12),fractionalBits=view.getUint8(13);
  if(view.getUint32(0,true)!==MAGIC)throw new Error('This is not a valid SPZ file.');
  if(version<1||version>3)throw new Error(`Unsupported SPZ version: ${version}`);
  if(count>MAX_POINTS)throw new Error(`This SPZ file has too many splats (${count.toLocaleString()}).`);
  const positionSize=version===1?6:9,rotationSize=version===3?4:3,positionAt=HEADER_SIZE,alphaAt=positionAt+count*positionSize,colorAt=alphaAt+count,scaleAt=colorAt+count*3,rotationAt=scaleAt+count*3;
  if(rotationAt+count*rotationSize>buffer.byteLength)throw new Error('The SPZ splat data is truncated.');
  const bytes=new Uint8Array(buffer),positions=new Float32Array(count*3),colors=new Uint8Array(count*3),splat={scales:new Float32Array(count*3),rotations:new Float32Array(count*4),opacities:new Float32Array(count)};
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],fixedScale=1/(1<<fractionalBits),quaternion=[0,0,0,1];
  for(let i=0;i<count;i++){
    for(let a=0;a<3;a++){
      const at=positionAt+i*positionSize+a*(positionSize/3),source=version===1?halfToFloat(view.getUint16(at,true)):((bytes[at]|bytes[at+1]<<8|bytes[at+2]<<16)<<8>>8)*fixedScale,value=positions[i*3+a]=a?-source:source;
      if(value<min[a])min[a]=value;if(value>max[a])max[a]=value;
      colors[i*3+a]=Math.round(Math.max(0,Math.min(1,.5+SH_C0*(bytes[colorAt+i*3+a]/255-.5)/COLOR_SCALE))*255);
      splat.scales[i*3+a]=Math.exp(bytes[scaleAt+i*3+a]/16-10);
    }
    splat.opacities[i]=bytes[alphaAt+i]/255;
    const at=rotationAt+i*rotationSize;
    if(version===3)smallestThree(view.getUint32(at,true),quaternion);
    else{let sum=0;for(let a=0;a<3;a++){quaternion[a]=bytes[at+a]/127.5-1;sum+=quaternion[a]*quaternion[a]}quaternion[3]=Math.sqrt(Math.max(0,1-sum))}
    // Stored x,y,z,w -> viewer w,x,y,z; the RUB -> RDF flip negates y and z.
    const[x,y,z,w]=quaternion,length=Math.hypot(x,y,z,w)||1;
    splat.rotations.set([w/length,x/length,-y/length,-z/length],i*4);
  }
  return{positions,colors,indices:new Uint32Array(0),splat,min,max,vertexCount:count,faceCount:0,triangleCount:0,format:`SPZ v${version} · SH degree ${shDegree}`};
}
