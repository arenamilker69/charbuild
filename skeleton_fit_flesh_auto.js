'use strict';
const SkeletonFitFleshAuto = (() => {
  async function add(options) {
    const { body, sex, anchor, pad, pointInput, selectedBones, chosenBone, store, editable, button, historyBefore, recordHistory, setMessage, setSelection, onChange, render } = options;
    if (!body) { setMessage('Spawn a body first.', 'err'); return; }
    if (body.sex !== sex || !editable) { setMessage(`This is the ${sex} flesh store. Spawn a ${sex} body to edit it.`, 'err'); return; }
    const pointCountRaw=Number(pointInput?.value),pointCount=Number.isFinite(pointCountRaw)?Math.max(4,Math.floor(pointCountRaw)):8;
    if(pointInput)pointInput.value=String(pointCount);
    if(!store){setMessage('Spawn a body first.','err');return;}
    const bones=[],seen=new Set(),selected=selectedBones instanceof Set?[...selectedBones]:Array.isArray(selectedBones)?selectedBones:[];
    if(selected.length>1)for(const name of selected){const bone=SkeletonFitFlesh.fleshBoneOf(name,body);if(bone&&!seen.has(bone)&&body.meshes.some(m=>m.name===bone)){seen.add(bone);bones.push(bone);}}
    if(!bones.length){const bone=chosenBone()||(anchor?anchor.bone:null);if(!bone){setMessage('Click a bone in the view first.','err');return;}bones.push(SkeletonFitFlesh.fleshBoneOf(bone,body));}
    if(button)button.disabled=true;
    const before=historyBefore(),allIds=[],failures=[];
    try{
      for(let i=0;i<bones.length;i++){
        const bone=bones[i];setMessage(bones.length>1?`Fitting ${i+1}/${bones.length}: ${SkeletonFitFlesh.fleshBoneLabel(bone)}…`:'Fitting shape… (uses server multi-core when available)','');
        await new Promise(resolve=>setTimeout(resolve,20));
        try{const ids=await SkeletonFitFlesh.addShapeAsync(store,body,bone,'polyhedron',Number.isFinite(pad)?pad:10,pointCount);allIds.push(...ids);onChange();render();}
        catch(error){failures.push(`${SkeletonFitFlesh.fleshBoneLabel(bone)}: ${error.message}`);}
      }
      if(allIds.length){setSelection(allIds.slice(-Math.max(4,pointCount)));recordHistory(body.sex,before);const label='convex polyhedron';
        if(bones.length===1)setMessage(`Added ${label} (${allIds.length} points) on ${SkeletonFitFlesh.fleshBoneLabel(bones[0])}.`,'ok');
        else setMessage(`Added ${label} to ${bones.length-failures.length}/${bones.length} bones (${allIds.length} points).${failures.length?` Failed: ${failures.join('; ')}`:''}`,failures.length?'err':'ok');
        onChange();render();
      }else setMessage(failures.length?failures.join('; '):'No shapes were added.','err');
    }catch(error){setMessage(error.message,'err');}
    finally{if(button)button.disabled=!editable;}
  }
  return { add };
})();
if(typeof module!=='undefined')module.exports=SkeletonFitFleshAuto;
