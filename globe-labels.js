// Anchor a label to a geographic point in screen pixels. A satellite pass cannot
// influence the position. Only the map projection and the viewport can.
export function cityLabelBox(x,y,width,height,vw,vh,hover=false){
 const pad=4,gap=7;
 if(x<0||y<0||x>vw||y>vh||width+2*pad>vw)return null;
 const left=Math.max(pad,Math.min(vw-width-pad,x-width/2));
 const above=y-gap-height,below=y+gap;
 const top=(hover||below+height>vh-pad)&&above>=pad?above:below;
 if(top+height>vh-pad)return null;
 return {left,top,right:left+width,bottom:top+height};
}
