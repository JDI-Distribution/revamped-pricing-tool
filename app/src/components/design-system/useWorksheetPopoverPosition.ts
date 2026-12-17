import {useLayoutEffect,useState,type RefObject} from 'react';

/** Keep worksheet editors visible when opened near a viewport or matrix edge. */
export function useWorksheetPopoverPosition(anchor:RefObject<HTMLElement|null>,panel:RefObject<HTMLElement|null>,width:number){
  const [position,setPosition]=useState({top:8,left:8});
  useLayoutEffect(()=>{
    const update=()=>{
      if(!anchor.current||!panel.current)return;
      const rect=anchor.current.getBoundingClientRect();
      const height=panel.current.getBoundingClientRect().height;
      setPosition({top:Math.max(8,Math.min(rect.bottom+6,innerHeight-height-8)),left:Math.max(8,Math.min(rect.left,innerWidth-Math.min(width,innerWidth-16)-8))});
    };
    update();window.addEventListener('resize',update);window.addEventListener('scroll',update,true);
    const observer=new ResizeObserver(update);if(panel.current)observer.observe(panel.current);
    return()=>{window.removeEventListener('resize',update);window.removeEventListener('scroll',update,true);observer.disconnect();};
  },[anchor,panel,width]);
  return position;
}
