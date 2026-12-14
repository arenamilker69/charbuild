'use strict';
const SkeletonFitFleshUINodes = (() => {
  const el = (tag, cls = '', text = null) => {
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=text;
    return node;
  };
  function create(ctx) {
    const { sexes, onSex, setOpen, readFields, nudgeAxis, onPointVisibility, addShape, save, load, addPoint, snapSurface, snapAxis, connect, disconnect, deletePoints, clear, opacityChanged, limit }=ctx;
    const overlay=el('div'),card=el('div','flesh-card');overlay.id='fleshOverlay';overlay.hidden=true;
    card.setAttribute('role','dialog');card.setAttribute('aria-label','Flesh editor');
    const close=el('button','flesh-x','×');close.title='Close the flesh editor (B)';close.addEventListener('click',()=>setOpen(false));
    const head=el('div','flesh-head');head.append(el('h2','','Flesh'),el('span','kbd','B'),close);
    const tabs=el('div','flesh-tabs');
    for(const s of sexes){const b=el('button','',s==='male'?'Male':'Female');b.dataset.sex=s;b.addEventListener('click',()=>onSex(s));tabs.append(b);}
    const bone=el('div','flesh-bone');bone.id='fleshBone';
    const list=el('div','flesh-list');list.id='fleshList';
    const grid=el('div','flesh-grid3'),boxes=[];
    ['X','Y','Z'].forEach((axis,i)=>{const box=el('div','fbox'),input=el('input');input.id=`fleshLocal${axis}`;input.type='number';input.step='0.02';input.min=-limit;input.max=limit;input.addEventListener('change',readFields);box.append(el('label','',axis),input);box.dataset.axis=String(i);boxes.push(input);grid.append(box);});
    const nudge=el('div','flesh-nudge');
    ['X','Y','Z'].forEach((axis,i)=>{for(const step of [-0.05,0.05]){const b=el('button','',`${axis}${step>0?'+':'−'}`);b.title=`Nudge ${axis} ${step>0?'out':'in'} by 0.05 of the bone box`;b.addEventListener('click',()=>nudgeAxis(i,step));nudge.append(b);}});
    const auto=el('div','flesh-auto');auto.append(el('div','flesh-auto-title','Auto-shape around bone'));
    const visibility=el('label','flesh-check'),visibilityInput=el('input');visibilityInput.type='checkbox';visibilityInput.checked=true;visibilityInput.addEventListener('change',()=>onPointVisibility(visibilityInput.checked));visibility.append(visibilityInput,el('span','','Show point handles'));auto.append(visibility);
    const autoRow=el('div','flesh-auto-row'),padWrap=el('div'),padInput=el('input');padWrap.append(el('label','','Flesh %'));padInput.id='fleshPad';padInput.type='number';padInput.min='-50';padInput.max='300';padInput.step='5';padInput.value='10';padWrap.append(padInput);
    const ptsWrap=el('div'),ptsInput=el('input');ptsWrap.append(el('label','','Points'));ptsInput.id='fleshPointCount';ptsInput.type='number';ptsInput.min='4';ptsInput.step='1';ptsInput.value='8';ptsInput.title='How many points the flesh shape may use (min 4, no maximum)';ptsWrap.append(ptsInput);
    const addShapeBtn=el('button','','Add shape');addShapeBtn.id='fleshAddShape';addShapeBtn.title='Auto-create flesh points around the selected bone (or all selected bones)';addShapeBtn.addEventListener('click',addShape);autoRow.append(padWrap,ptsWrap,addShapeBtn);auto.append(autoRow);
    let fileInput=null;
    const saveBtn=el('button','','Save flesh JSON');saveBtn.id='fleshSave';saveBtn.title='Download the flesh points for both sexes as JSON';saveBtn.addEventListener('click',save);
    const loadBtn=el('button','','Load flesh JSON');loadBtn.id='fleshLoad';loadBtn.title='Replace the flesh points with a saved JSON file';loadBtn.addEventListener('click',()=>{if(!fileInput){fileInput=document.createElement('input');fileInput.type='file';fileInput.accept='application/json,.json';fileInput.addEventListener('change',load);}fileInput.click();});
    const io=el('div','flesh-io');io.append(saveBtn,loadBtn);
    const actions=el('div','flesh-actions'),buttons=new Map();
    const mk=(id,text,cls,fn,title)=>{const b=el('button',cls,text);b.id=id;b.addEventListener('click',fn);buttons.set(id,b);actions.append(b);return b;};
    mk('fleshAdd','＋ Add point','primary grow',addPoint,'Click a bone in the view, then add a point on it');
    mk('fleshSurface','Snap to surface','',snapSurface,'Move the selected point onto the nearest bone surface');
    mk('fleshAxis','Onto symmetry axis','',snapAxis,'Move the selected point onto the plane that cuts the body in half');
    mk('fleshConnect','Connect','',connect,'Link the selected points');mk('fleshDisconnect','Disconnect','',disconnect,'Remove links between the selected points');
    mk('fleshDelete','Delete points','danger',deletePoints,'Delete selected points and their links');mk('fleshClear','Clear flesh','danger',clear,'Remove all flesh for the current sex');
    const fade=el('label','flesh-check'),fadeInput=el('input');fadeInput.type='range';fadeInput.id='fleshOpacity';fadeInput.min='0';fadeInput.max='1';fadeInput.step='0.05';fadeInput.value='1';const fadeText=el('span','','Opacity 100%');fadeInput.addEventListener('input',()=>opacityChanged(Number(fadeInput.value)||0,fadeText));fade.append(fadeInput,fadeText);
    const msg=el('div','flesh-msg');msg.id='fleshMsg';const hint=el('p','flesh-hint','Drag to box-select · Z undo · Shift+Z redo · Del delete · C connect/disconnect');
    card.append(head,tabs,bone,fade,list,grid,nudge,auto,actions,io,msg,hint);overlay.append(card);if(document.body)document.body.append(overlay);
    return {overlay,bone,list,msg,tabs,hint,fade:fadeInput,fadeText,button:id=>buttons.get(id),input:axis=>boxes[axis],pad:padInput,pts:ptsInput,addShape:addShapeBtn,pointVisibility:visibilityInput};
  }
  return {create};
})();
if(typeof module!=='undefined')module.exports=SkeletonFitFleshUINodes;
