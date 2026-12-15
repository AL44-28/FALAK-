import {Engine} from './engine.js?v=globe-2';

let engine;
self.onmessage=({data:{source,design,version}})=>{
  try{
    if(source)engine=new Engine(source);
    const result=engine.run(design);
    self.postMessage({version,result},Object.values(result).filter(ArrayBuffer.isView).map(v=>v.buffer));
  }catch(e){self.postMessage({version,error:e.message})}
};
