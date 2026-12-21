// The drawings use the same seated poses on both plates. Work in landscape
// illustration units, with a separate origin and size for each portrait pose.
// Only rigid armour, cloth folds and the bowl move. Boots, logs and knees stay put.
const {sin, cos, PI, hypot, sqrt, min, max} = Math;
const clamp = x => max(0,min(1,x));
const ink = '#030609';
const path = d => new Path2D(d);

function ease(t,start,end) {
  const u=clamp((t-start)/(end-start));
  return u*u*u*(10+u*(-15+6*u));
}

function breath(t,period,phase) {
  const a=t*2*PI/period+phase+.13*sin(t*.83+phase);
  // Slightly quicker inhale, longer release.
  return .5-.5*cos(a+.26*(1-cos(a)));
}

// Hold the rim at the face before tipping, then level it before lowering.
// Complete the first sip within the existing three-second welcome screen.
function sip(t) {
  const s=t%12.8;
  return {
    lift:ease(s,.32,1.10)-ease(s,1.86,2.68),
    tip:ease(s,1.06,1.52)-ease(s,1.65,2.01),
    lean:ease(s,.24,.99)-ease(s,1.62,2.55)
  };
}

function pivot(ctx,x,y,angle,dx=0,dy=0) {
  ctx.translate(x+dx,y+dy);
  ctx.rotate(angle);
  ctx.translate(-x,-y);
}

// Each moving joint carries its original highlights with it. Capture the
// corresponding patch of the firelight map only once, when the plate loads.
function actor(image,map,bed,box,mobile,pose) {
  const [scale,tx,ty]=image.naturalWidth===1024 ? mobile : [1,0,0];
  const [left,top,right,bottom]=box;
  const x=Math.floor(left*scale+tx),y=Math.floor(top*scale+ty);
  const canvas=document.createElement('canvas');
  const w=canvas.width=Math.ceil(right*scale+tx)-x;
  const h=canvas.height=Math.ceil(bottom*scale+ty)-y;
  const ctx=canvas.getContext('2d');
  const warm=document.createElement('canvas');
  warm.width=w;
  warm.height=h;
  const wc=warm.getContext('2d');
  if(!ctx||!wc)return null;
  const mx=x+(map.width-image.naturalWidth)/2,my=y+450-bed;
  wc.drawImage(map,-mx,-my);
  const percent=(n,size)=>100*n/size+'%';
  Object.assign(canvas.style,{
    left:percent(x,image.naturalWidth),top:percent(y,image.naturalHeight),
    width:percent(w,image.naturalWidth),height:percent(h,image.naturalHeight)
  });
  const X=(x-tx)/scale,Y=(y-ty)/scale,W=w/scale,H=h/scale;
  ctx.setTransform(scale,0,0,scale,tx-x,ty-y);
  let light=0;
  function paint(mask) {
    if(mask){ctx.save();ctx.clip(mask);}
    ctx.drawImage(image,x,y,w,h,X,Y,W,H);
    if(light>0){
      ctx.globalAlpha=light;
      ctx.drawImage(warm,X,Y,W,H);
      ctx.globalAlpha=1;
    }
    if(mask)ctx.restore();
  }
  return {
    canvas,
    detachLight(){map.getContext('2d').clearRect(mx,my,w,h);},
    draw(t,brightness){
      light=brightness;
      paint();
      ctx.save();
      pose(ctx,paint,t,brightness);
      ctx.restore();
    }
  };
}

// Two overlapping plates of armour turn around the neck and waist. The
// feather has a delayed response to nods, and the elbows rest on the knees.
const smallCape=path('M132 621 Q184 543 190 501 Q217 480 235 470 L302 482 L347 570 L341 580 L317 587 L282 576 L249 573 Q213 597 196 621 L153 634Z');
const visor=path('M240 483 L251 409 L288 411 L354 416 L371 488 L343 544 L320 540 Q279 506 240 483Z');
const plume=path('M175 465 L182 370 H302 L303 427 L289 439 Q242 418 212 464Z');
function knight(ctx,paint,t) {
  const air=breath(t,3.95,.15);
  const nod=breath(t,4.05,-.48);
  pivot(ctx,269,590,-.014*air,-.7*air,-3.7*air);
  paint(smallCape);
  pivot(ctx,293,510,.022-.047*nod,0,-1.55*nod);
  paint(visor);
  pivot(ctx,299,430,.042*sin(t*2.24-.61)+.014*sin(t*3.66));
  paint(plume);
}

const mantle=path('M1040 622 L1066 552 L1111 509 L1228 496 L1289 531 L1361 602 L1390 690 L1310 654 Q1262 696 1182 627 L1144 637 L1127 615 L1091 609Z');
const helm=path('M1062 561 L1058 426 L1112 371 L1205 390 L1258 498 L1248 527 L1201 523 Q1137 526 1090 564Z');
function guard(ctx,paint,t) {
  const air=breath(t,4.95,2.38);
  pivot(ctx,1176,690,.012*air,.75*air,-5.45*air);
  paint(mantle);
  const look=breath(t,5.07,1.61);
  pivot(ctx,1160,525,-.019+.044*look,0,-1.1*look);
  paint(helm);
}

// The cloak and lap continue underneath the resting bowl. The elbow bends
// independently of the shoulder, so neither the sleeve nor hand stretches.
const hood=path('M375 496 L385 405 L520 410 L524 518 Q515 533 478 532 L455 544 Q423 514 375 508Z');
const shawl=path('M357 573 L377 525 L421 488 L489 512 L495 567 L469 564 L435 569 L404 592 L381 618 L358 625Z');
const cup=path('M451 584 L450 577 Q451 571 484 571 Q515 571 522 576 L521 588 Q523 597 511 605 L501 610 L480 612 L465 610 Q446 603 437 604 Q434 592 446 585Z');
const lap=path('M487 568 L521 569 L525 579 L524 602 L505 612 L489 604Z');
const folds=path('M397 607 Q409 578 453 554 Q483 551 494 566 Q503 580 509 606 Q488 607 476 625 Q439 597 405 619Z');
const seam=path('M414 604 Q445 581 454 560 Q455 574 439 593 L470 568 Q469 584 453 598 Q472 588 479 575 Q490 580 498 603 Q476 595 466 605 Q441 596 414 608Z');
const knee=path('M396 617 Q418 596 468 610 L476 624 L455 640 L391 648Z');
function tunic(ctx,paint,light) {
  // Carry the empty forest behind the raised bowl, then layer in the cloak.
  ctx.save();
  ctx.clip(lap);
  ctx.translate(-46,0);
  paint();
  ctx.restore();
  ctx.fillStyle=ink;
  ctx.fill(folds);
  ctx.fillStyle='#101819';
  ctx.fill(seam);
  ctx.strokeStyle='#415357';
  ctx.lineWidth=2;
  ctx.beginPath();
  ctx.moveTo(490,565);ctx.quadraticCurveTo(498,576,505,604);
  ctx.stroke();
  ctx.strokeStyle='rgba(255,177,90,'+light*.86+')';
  ctx.stroke();
}

// Each stroke follows the angle of the limb. The near sleeve folds over the
// elbow joint, the far sleeve stays in shadow behind the bowl.
const upper=path('M-9 7 Q-20 -11 -3 -14 Q7 -18 20 -12 L29 -14 L27 -11 Q40 -11 51 -8 Q57 7 47 12 L32 10 L27 12 Q10 14 -9 7Z');
const lower=path('M-10 0 Q-10 -13 8 -12 L17 -14 L16 -11 L35 -12 L35 10 L17 10 L10 13 Q-9 14 -10 0Z');
const upperFold=path('M-10 -4 Q-2 -17 23 -9 L10 -6 L20 -6 Q0 -2 1 7 Q-5 3 -10 -4 M21 -3 Q26 -8 36 -7 L29 -4 L41 -3 L29 2Z');
const lowerFold=path('M-7 3 Q-6 -9 13 -11 L8 -6 L21 -9 Q16 -4 20 4 Q10 1 -7 3Z');
const cuff=path('M23 -10 Q18 -6 22 8 L30 9 L33 -10Z');
function sleeve(ctx,ax,ay,bx,by,arm,light) {
  ctx.save();
  ctx.translate(ax,ay);
  ctx.rotate(Math.atan2(by-ay,bx-ax));
  if(arm==='far'){
    const d=hypot(bx-ax,by-ay);
    ctx.beginPath();
    ctx.moveTo(0,12);ctx.quadraticCurveTo(-16,-9,1,-12);
    ctx.lineTo(d*.64,-8);ctx.lineTo(d,-11);
    ctx.lineTo(d,7);ctx.quadraticCurveTo(d*.56,13,0,12);
    ctx.fillStyle='#080e10';
    ctx.fill();
  }else{
    const shoulder=arm==='upper';
    const cloth=shoulder?upper:lower;
    ctx.lineWidth=3;
    ctx.strokeStyle=ink;
    ctx.stroke(cloth);
    ctx.fillStyle='#090e10';
    ctx.fill(cloth);
    ctx.fillStyle='#172021';
    ctx.fill(shoulder?upperFold:lowerFold);
    if(!shoulder){
      ctx.fillStyle='#101619';
      ctx.stroke(cuff);
      ctx.fill(cuff);
      ctx.strokeStyle='rgba(255,177,84,'+light*.53+')';
      ctx.lineWidth=1.6;
      ctx.beginPath();
      ctx.moveTo(22,-9);ctx.lineTo(29,-9);ctx.stroke();
    }
  }
  ctx.restore();
}

function drink(ctx,paint,t,light) {
  const air=breath(t,4.35,4.7);
  const {lift,tip,lean}=sip(t);
  const rise=air*3.3;
  ctx.save();
  pivot(ctx,433,609,.049*lean-.009*air,1.6*lean,-rise);
  paint(shawl);
  pivot(ctx,453,540,.083*lean-.07*tip-.031*air,0,3*lean);
  paint(hood);
  ctx.restore();

  // Move the bowl in an arc around the knees, with the far hand supporting it.
  // At the lips the bowl hinges around its left rim, keeping contact as it tips.
  const angle=-.36*tip-.034*lift;
  const c=cos(angle),s=sin(angle);
  const x=486+19*sin(PI*lift)+15*lift+31*(c-1);
  const y=578-59*lift+31*s-rise*(.35+.65*lift);
  const wx=x-46*c-18*s,wy=y-46*s+18*c;
  const sx=410+lean*4,sy=550-rise;
  // Intersect circles at the shoulder and wrist for the lower elbow solution.
  const dx=wx-sx,dy=wy-sy,d=hypot(dx,dy);
  const along=(46*46-33*33+d*d)/(2*d);
  const offset=sqrt(max(0,46*46-along*along));
  const ex=sx+(along*dx-offset*dy)/d,ey=sy+(along*dy+offset*dx)/d;
  tunic(ctx,paint,light);
  sleeve(ctx,463,568-rise,x+19*c-24*s,y+19*s+24*c,'far',light);
  sleeve(ctx,sx,sy,ex,ey,'upper',0);
  paint(knee);
  sleeve(ctx,ex,ey,wx,wy,'lower',light);
  ctx.save();
  pivot(ctx,486,578,angle,x-486,y-578);
  paint(cup);
  ctx.restore();
}

export function createKeepers(scene,image,map,bed) {
  const group=document.createElement('div');
  group.className='wf-keepers';
  group.setAttribute('aria-hidden','true');
  const actors=[
    actor(image,map,bed,[110,354,370,650],[.76,-59,492],knight),
    actor(image,map,bed,[370,392,576,655],[.76,-55,494],drink),
    actor(image,map,bed,[1028,352,1414,708],[.75,-70,494],guard)
  ];
  if(actors.includes(null))return null;
  for(const a of actors){
    a.draw(0,0);
    group.append(a.canvas);
  }
  scene.querySelector('.wf-shade').before(group);
  for(const a of actors)a.detachLight();
  return {
    draw(time,light){for(const a of actors)a.draw(time,light);},
    destroy(){group.remove();}
  };
}
