import{centerAndMapZUp}from'./ply.js';

// Geometry for the model shown before a file is opened: centred, Y-up, with its longest side scaled to `size`.
export function createPreviewGeometry(model,size=.6){
  const positions=centerAndMapZUp(model.positions,model.min,model.max);
  for(let i=0;i<positions.length;i++)positions[i]*=size;
  return{positions,colors:model.colors,indices:model.indices};
}
