window.EchoCore=(()=>{
  const opposite=m=>m==="/"?"\\":"/";
  const make=(name,source,mirrors,lamps)=>({
    name,w:6,h:6,source:{x:source[0],y:source[1],d:1},
    mirrors:mirrors.map(([x,y,s])=>({x,y,initial:opposite(s),solution:s})),
    lamps:lamps.map(([x,y])=>({x,y}))
  });
  const levels=[
    make("L1",[0,2],[[2,2,"/"]],[[2,0]]),
    make("L2",[0,3],[[2,3,"/"],[2,1,"/"]],[[2,2],[4,1]]),
    make("L3",[0,4],[[1,4,"/"],[1,2,"/"],[4,2,"\\"]],[[1,3],[2,2],[4,4]])
  ];
  const turn=(d,m)=>m==="/"?[1,0,3,2][d]:[3,2,1,0][d];
  function trace(level,orientations){
    const {w,h,source,mirrors,lamps}=level,path=[],lit=[],seen=new Set();
    let x=source.x,y=source.y,d=source.d;
    while(x>=0&&x<w&&y>=0&&y<h){
      const key=x+","+y+","+d;
      if(seen.has(key))break;
      seen.add(key);path.push({x,y});
      const li=lamps.findIndex(l=>l.x===x&&l.y===y);
      if(li>=0&&!lit.includes(li))lit.push(li);
      const mi=mirrors.findIndex(m=>m.x===x&&m.y===y);
      if(mi>=0)d=turn(d,orientations[mi]);
      x+=[0,1,0,-1][d];y+=[-1,0,1,0][d];
    }
    if(x<0||x>=w||y<0||y>=h)path.push({x,y});
    return{path,lit,won:lit.length===lamps.length};
  }
  function selfTest(){
    const failures=[];let total=0;
    for(const level of levels){
      for(const [label,key,want] of [["initial","initial",false],["solution","solution",true]]){
        total++;
        const got=trace(level,level.mirrors.map(m=>m[key])).won;
        if(got!==want)failures.push(level.name+" "+label);
      }
    }
    return{passed:total-failures.length,total,failures};
  }
  return{levels,trace,selfTest};
})();
