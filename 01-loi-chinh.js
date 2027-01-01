
const $=id=>document.getElementById(id), say=t=>$('msg').textContent=t;
addEventListener('error',e=>say('Lỗi: '+e.message));
addEventListener('unhandledrejection',e=>say('Lỗi: '+(e.reason?.message||e.reason)));
const M=window.BABYLONMMD;
if(!window.BABYLON||!M) say('Không tải được thư viện. Kiểm tra mạng rồi mở lại.');
const engine=new BABYLON.Engine($('c'),(()=>{try{return localStorage.getItem('mmdQuality')!=='low'}catch{return true}})(),{preserveDrawingBuffer:false,stencil:true,powerPreference:'high-performance'});
const scene=new BABYLON.Scene(engine);
scene.clearColor=new BABYLON.Color4(.56,.71,.74,1);
scene.ambientColor=new BABYLON.Color3(.5,.5,.5);
const camera=new BABYLON.ArcRotateCamera('cam',-Math.PI/2,Math.PI/2.2,40,new BABYLON.Vector3(0,10,0),scene);
camera.attachControl($('c'),true); camera.minZ=.5; camera.wheelDeltaPercentage=.02; camera.pinchDeltaPercentage=.002;
new BABYLON.HemisphericLight('h',new BABYLON.Vector3(0,1,0),scene).intensity=.4;
new BABYLON.DirectionalLight('d',new BABYLON.Vector3(.5,-1,1),scene).intensity=.7;
const runtime=new M.MmdRuntime(scene,(()=>{try{return M.MmdAmmoPhysics?new M.MmdAmmoPhysics(scene):null}catch{return null}})()); runtime.register(scene);

const missed=[];
for(const k of ['Warn','Error']){
  const old=BABYLON.Logger[k].bind(BABYLON.Logger);
  BABYLON.Logger[k]=(...a)=>{const t=a.join(' ');if(/textur|file|load/i.test(t))missed.push(t.slice(0,160));old(...a)};
}
let objs=[], cur=null, files=[], container, model, mesh, motion, playing=false, busy=false;

// ===== Giải nén .7z / .rar bằng 7-Zip (WASM) =====
const Z7='https://cdn.jsdelivr.net/npm/7z-wasm@1.2.0/';
let z7src;
async function load7z(){
  z7src??=fetch(Z7+'7zz.umd.js').then(r=>{if(!r.ok)throw Error('Không tải được thư viện 7-Zip');return r.text()}).catch(e=>{z7src=null;throw e});
  const module={exports:{}};
  new Function('module','exports',await z7src)(module,module.exports);
  return module.exports.default||module.exports;
}
async function unpack(file){
  const make=await load7z(), data=new Uint8Array(await file.arrayBuffer());
  const name='in.'+file.name.split('.').pop().toLowerCase();
  let pass='';
  for(let turn=0;turn<3;turn++){
    const log=[];
    const z=await make({locateFile:()=>Z7+'7zz.wasm',print:t=>log.push(t),printErr:t=>log.push(t),stdin:()=>null});
    z.FS.writeFile(name,data);
    let code;
    try{code=z.callMain(['x','-y','-p'+pass,'-o/out',name])}catch(e){code=e?.status??2}
    if(!code){
      const out=[];
      const walk=dir=>{for(const n of z.FS.readdir(dir)){
        if(n==='.'||n==='..')continue;
        const p=dir+'/'+n;
        if(z.FS.isDir(z.FS.stat(p).mode))walk(p);
        else out.push({relativePath:p.slice(5),data:z.FS.readFile(p).slice().buffer});
      }};
      walk('/out');
      return out;
    }
    if(!/password|encrypted/i.test(log.join(' ')))break;
    pass=prompt('File '+file.name+' có mật khẩu. Nhập mật khẩu:')||'';
    if(!pass)break;
  }
  throw Error('Không giải nén được '+file.name+' (file hỏng, sai mật khẩu hoặc thiếu phần).');
}

// ===== Định dạng khác: đọc bằng three.js rồi đổi sang GLB =====
const MODEL3D=/\.(glb|vrm|gltf|fbx|obj|dae|3ds|stl|ply|3mf|wrl)$/i;
const CLOSED=/\.(blend|max|ma|mb|c4d|ztl|skp|abc|usd|usda|usdc|usdz|x)$/i;
const LOADERS={gltf:'GLTFLoader',fbx:'FBXLoader',obj:'OBJLoader',dae:'ColladaLoader','3ds':'TDSLoader',stl:'STLLoader',ply:'PLYLoader','3mf':'3MFLoader',wrl:'VRMLLoader'};
const baseName=p=>{let n=String(p).split(/[?#]/)[0].replace(/\\/g,'/').split('/').pop();try{n=decodeURIComponent(n)}catch{}return n.toLowerCase()};
async function toGLB(file,all){
  const ext=file.relativePath.split('.').pop().toLowerCase();
  const addon=async (path,name)=>(await import('three/addons/'+path+name+'.js'))[name.replace('3MF','ThreeMF')];
  const THREE=await import('three');
  const Loader=await addon('loaders/',LOADERS[ext]);
  const Exporter=await addon('exporters/','GLTFExporter');
  const urls=new Map(), manager=new THREE.LoadingManager();
  const table=new Map(all.map(f=>[baseName(f.relativePath),f]));
  // Model thường trỏ tới ảnh bằng đường dẫn trên máy tác giả nên tìm theo tên file
  manager.setURLModifier(url=>{
    if(/^(data|blob):/i.test(url))return url;
    const norm=p=>{try{p=decodeURIComponent(p)}catch{}return p.replace(/\\/g,'/').replace(/^(\.\/)+/,'').toLowerCase()};
    const want=norm(url), f=all.find(x=>want===norm(x.relativePath)||norm(x.relativePath).endsWith('/'+want))||table.get(baseName(url));
    const key=f?.relativePath;
    if(!f)return 'data:,';
    if(!urls.has(key))urls.set(key,URL.createObjectURL(new Blob([f.data])));
    return urls.get(key);
  });
  const TGA=await addon('loaders/','TGALoader');
  manager.addHandler(/\.tga$/i,new TGA(manager));
  const DDS=await addon('loaders/','DDSLoader');manager.addHandler(/\.dds$/i,new DDS(manager));
  let timer;
  const settled=new Promise(r=>{manager.onLoad=r;timer=setTimeout(r,20000)});
  manager.itemStart('main');
  try{
    const loader=new Loader(manager), text=()=>new TextDecoder().decode(file.data);
    let root, clips=[];
    if(ext==='obj'){
      const src=text(), lib=src.match(/^mtllib\s+(.+)$/m)?.[1].trim();
      const mtl=(lib&&table.get(baseName(lib)))||all.find(f=>baseName(f.relativePath)===baseName(file.relativePath).replace(/obj$/,'mtl'));
      if(mtl){
        const MTL=await addon('loaders/','MTLLoader');
        const materials=new MTL(manager).parse(new TextDecoder().decode(mtl.data),'');
        materials.preload();loader.setMaterials(materials);
      }
      root=loader.parse(src);
    } else if(ext==='gltf'){
      const g=await new Promise((ok,no)=>loader.parse(text(),'',ok,no));
      root=g.scene;clips=g.animations;
    } else if(ext==='dae'){
      const d=loader.parse(text(),'');root=d.scene;clips=d.scene.animations||[];
    } else if(ext==='wrl'){
      root=loader.parse(text(),'');
    } else {
      const res=loader.parse(file.data,'');
      if(res.isBufferGeometry){
        if(!res.attributes.normal)res.computeVertexNormals();
        const opt={color:0xbbbbbb,vertexColors:!!res.attributes.color};
        root=res.index||ext==='stl'?new THREE.Mesh(res,new THREE.MeshStandardMaterial(opt)):new THREE.Points(res,new THREE.PointsMaterial(opt));
      } else {root=res;clips=res.animations||[]}
    }
    manager.itemEnd('main');await settled;
    // Đổi vật liệu sang loại GLB hiểu được, bỏ ảnh không đọc được
    const usable=t=>t&&t.image&&(t.image.width>0)?t:null;
    const done=new Map(), convert=m=>{
      if(!m||m.isPointsMaterial||m.isLineBasicMaterial)return m;
      if(!done.has(m)){
        const n=m.isMeshStandardMaterial||m.isMeshBasicMaterial?m:new THREE.MeshStandardMaterial({name:m.name,color:m.color,transparent:m.transparent,opacity:m.opacity,alphaTest:m.alphaTest,side:m.side,vertexColors:m.vertexColors,emissive:m.emissive,metalness:0,roughness:.8,map:m.map,normalMap:m.normalMap,emissiveMap:m.emissiveMap});
        for(const k of ['map','normalMap','emissiveMap','aoMap','roughnessMap','metalnessMap','alphaMap','bumpMap','specularMap','lightMap','envMap','displacementMap'])if(n[k]&&!usable(n[k]))n[k]=null;
        done.set(m,n);
      }
      return done.get(m);
    };
    root.traverse(o=>{if(o.material)o.material=Array.isArray(o.material)?o.material.map(convert):convert(o.material)});
    return await new Exporter(manager).parseAsync(root,{binary:true,onlyVisible:false,animations:clips});
  } finally {clearTimeout(timer);urls.forEach(u=>URL.revokeObjectURL(u))}
}

$('files').onchange=async e=>{
  const list=[...e.target.files]; e.target.value=''; if(!list.length||busy)return;
  try{
    const got=[];
    for(const f of list){
      if(/\.zip$/i.test(f.name)){
        say('Đang giải nén…');
        const zip=await JSZip.loadAsync(f,{decodeFileName:b=>{
          try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{return new TextDecoder('shift_jis').decode(b)}
        }});
        for(const z of Object.values(zip.files)) if(!z.dir) got.push({relativePath:z.name,data:await z.async('arraybuffer')});
      } else if(/\.(7z|rar)$/i.test(f.name)){
        say('Đang giải nén '+f.name+'…');
        got.push(...await unpack(f));
      } else got.push({relativePath:f.webkitRelativePath||f.name,data:await f.arrayBuffer()});
    }
    const vmd=got.find(f=>/\.vmd$/i.test(f.relativePath));
    const models=got.filter(f=>/\.(pmx|pmd)$/i.test(f.relativePath));
    if(models.length){
      files=got;
      $('models').replaceChildren(...models.map(f=>new Option(f.relativePath.split('/').pop(),f.relativePath)));
      $('models').hidden=models.length<2;
    }
    if(vmd) motion=vmd;
    const others=got.filter(f=>MODEL3D.test(f.relativePath)), failed=[];
    let added=0;
    for(const f of others){
      const name=f.relativePath.split('/').pop();
      try{
        let data=f.data;
        if(!/\.(glb|vrm)$/i.test(name)){say('Đang chuyển đổi '+name+'…');data=await toGLB(f,got)}
        await add({kind:'glb',name,data});added++;
      }catch(err){console.error(err);failed.push(name+' ('+err.message+')')}
    }
    if(models.length) await load();
    else if(!added&&vmd&&model){const o=cur,before=o.anim??null;await applyMotion();record(before,o.anim,v=>{o.anim=v;o.model.setRuntimeAnimation(v)},[o]);say('')}
    else if(!others.length){
      const closed=got.find(f=>CLOSED.test(f.relativePath));
      say(closed?'Định dạng .'+closed.relativePath.split('.').pop()+' chưa hỗ trợ. Hãy xuất sang FBX hoặc GLB từ phần mềm gốc.':'Không thấy mô hình 3D. Hỗ trợ: PMX, PMD, GLB, GLTF, VRM, FBX, OBJ, DAE, 3DS, STL, PLY, 3MF, WRL.');
    }
    if(failed.length)say('Không mở được: '+failed.join('; '));
  }catch(err){console.error(err);say('Lỗi: '+err.message)}
};
$('models').onchange=()=>!busy&&load().catch(e=>say('Lỗi: '+e.message));

async function load(){
  const path=$('models').value;
  await add({kind:'mmd',name:path.split('/').pop(),path,files,data:files.find(x=>x.relativePath===path).data});
}
async function add(src){
  busy=true;
  const t0=performance.now();
  try{
    say('Đang dựng '+src.name+'…');
    let c;
    if(src.kind==='ball'){
      const b=BABYLON.MeshBuilder.CreateSphere('Quả cầu',{diameter:10,segments:64,updatable:true},scene);
      b.material=new BABYLON.StandardMaterial('ball',scene);b.material.diffuseColor=new BABYLON.Color3(.25,.65,.7);
      scene.removeMesh(b);scene.removeMaterial(b.material);
      c={meshes:[b],animationGroups:[],addAllToScene(){scene.addMaterial(b.material);scene.addMesh(b)},dispose(){b.dispose(false,true)}};
    } else if(src.kind==='glb'){
      c=await BABYLON.LoadAssetContainerAsync(new File([src.data],src.name),scene,{pluginExtension:'.glb'});
    } else {
    const path=src.path, name=src.name, root=path.slice(0,path.length-name.length), files=src.files;
    // Đăng ký mỗi ảnh dưới vài kiểu đường dẫn để thư viện chắc chắn tìm thấy
    const images=files.filter(x=>/\.(png|jpe?g|bmp|tga|dds|gif|webp|sph|spa)$/i.test(x.relativePath));
    const refs=images.flatMap(x=>{
      const p=x.relativePath.replace(/\\/g,'/'), rel=p.startsWith(root)?p.slice(root.length):p;
      return [...new Set([p,rel,'file:'+rel,'file:'+p])].map(relativePath=>({relativePath,data:x.data,mimeType:undefined}));
    });
    missed.length=0;
    c=await BABYLON.LoadAssetContainerAsync(new File([src.data],name),scene,{
      rootUrl:root,
      pluginExtension:name.slice(name.lastIndexOf('.')).toLowerCase(),
      pluginOptions:{mmdmodel:{referenceFiles:refs,loggingEnabled:true,materialBuilder:new M.MmdStandardMaterialBuilder()}}
    });
    }
    prepareSoft(c); // gắn hiệu ứng mềm trước lần vẽ đầu tiên
    c.addAllToScene(); c.animationGroups.forEach(g=>g.stop());
    const m=c.meshes[0], node=new BABYLON.TransformNode(src.name,scene);
    m.parent=node;
    let {min,max}=node.getHierarchyBoundingVectors();
    if(src.kind!=='mmd'){
      m.position.subtractInPlace(new BABYLON.Vector3((min.x+max.x)/2,min.y,(min.z+max.z)/2));
      if(src.kind==='glb')node.scaling.setAll(20/(Math.max(max.x-min.x,max.y-min.y,max.z-min.z)||1));
    }
    const o={src,name:src.name,container:c,mesh:m,node,H:(max.y-min.y)*node.scaling.y||20,W:(max.x-min.x)*node.scaling.x||10,
      sway:new BABYLON.Vector3(),sv:new BABYLON.Vector3(),sq:0,sqv:0,a:0,av:0,y:0,vy:0,base:0,has:0,p:new BABYLON.Vector3(),d:new BABYLON.Vector3()};
    for(const x of c.meshes)x.metadata={...x.metadata,soft:o};
    if(objs.length)node.position.x=Math.max(...objs.map(a=>a.node.position.x+a.W/2))+o.W/2+1;
    if(src.kind==='mmd')o.model=await mmdModel(m);
    objs.push(o); select(o); applyQuality();
    if(motion&&o.model) await applyMotion();
    frame();
    await new Promise(r=>scene.executeWhenReady(r));
    recordObject(o,true);
    say('Đã thêm '+src.name+' ('+((performance.now()-t0)/1000).toFixed(1)+' giây).'+(src.kind==='mmd'&&missed[0]?' '+missed[0]:''));
    return o;
  } finally {busy=false}
}
function select(o){
  if(cur!==o){setPlaying(false);if(typeof choose==='function'&&picked)choose(null)}
  cur=o; model=o?.model; mesh=o?.mesh; container=o?.container;
  $('objs').replaceChildren(...objs.map((x,i)=>new Option((i+1)+'. '+x.name,i))); $('objs').value=objs.indexOf(o);
  buildMorphs();
}
async function applyMotion(){
  setPlaying(false); await runtime.seekAnimation(0,true);
  const anim=await new M.VmdLoader(scene).loadAsync('motion',new File([motion.data],'motion.vmd'));
  const o=cur;o.anim=o.model.createRuntimeAnimation(anim);o.model.setRuntimeAnimation(o.anim);
}
function frame(){
  if(!objs.length)return;
  let lo=new BABYLON.Vector3(1e9,1e9,1e9),hi=lo.scale(-1);
  for(const o of objs){const {min,max}=o.node.getHierarchyBoundingVectors();lo=BABYLON.Vector3.Minimize(lo,min);hi=BABYLON.Vector3.Maximize(hi,max)}
  camera.setTarget(lo.add(hi).scale(.5));
  camera.alpha=-Math.PI/2; camera.beta=Math.PI/2.1;
  camera.radius=Math.max(hi.y-lo.y,(hi.x-lo.x)/engine.getAspectRatio(camera))*1.7||40;
}
function buildMorphs(){
  const box=$('morphs'); box.textContent='';
  for(const m of model?.morph.morphs||[]){
    const l=document.createElement('label'), r=document.createElement('input');
    l.textContent=m.name; Object.assign(r,{type:'range',min:0,max:1,step:.01});
    const o=cur, set=v=>o.model.morph.setMorphWeight(m.name,v);
    r.value=o.model.morph.getMorphWeight(m.name)||0;
    live(r,()=>+o.model.morph.getMorphWeight(m.name)||0,()=>set(+r.value),set,[o]);
    l.appendChild(r); box.appendChild(l);
  }
}
function setPlaying(p){playing=p;$('play').textContent=p?'Tạm dừng':'Phát';p?runtime.playAnimation():runtime.pauseAnimation();cur?.container.animationGroups.forEach(g=>p?(g.isStarted?g.play(true):g.start(true)):g.pause())}
$('play').onclick=()=>{if(!cur?.container.animationGroups.length&&(!model||!motion))return say('Mở thêm file .vmd để phát chuyển động.');say('');setPlaying(!playing)};
$('seek').oninput=e=>motion&&runtime.seekAnimation(e.target.value/1000*runtime.animationFrameTimeDuration,true);
$('view').onclick=frame;
$('shot').onclick=()=>BABYLON.Tools.CreateScreenshotUsingRenderTarget(engine,camera,{precision:1},undefined,'image/png',4);
engine.runRenderLoop(()=>{
  if(playing)$('seek').value=runtime.currentFrameTime/runtime.animationFrameTimeDuration*1000;
  engine.maxFPS=window.isIdle?.()?30:undefined;
  scene.render();
});
new ResizeObserver(()=>engine.resize()).observe($('stage'));

const sun=scene.getLightByName('d'), gm=new BABYLON.GizmoManager(scene);
gm.usePointerToAttachGizmos=false;
const lines=[],cols=[],C=(r,g,b)=>new BABYLON.Color4(r,g,b,1);
for(let i=-20;i<=20;i+=2){
  const x=i?C(.33,.33,.33):C(.3,.65,.2), z=i?C(.33,.33,.33):C(.75,.25,.3);
  lines.push([new BABYLON.Vector3(i,0,-20),new BABYLON.Vector3(i,0,20)],[new BABYLON.Vector3(-20,0,i),new BABYLON.Vector3(20,0,i)]);
  cols.push([x,x],[z,z]);
}
const floor=BABYLON.MeshBuilder.CreateLineSystem('floor',{lines,colors:cols},scene);
const hex=h=>BABYLON.Color3.FromHexString(h).toColor4(1);
scene.clearColor=hex('#393939');
let tool='';
function setTool(t){
  tool=t; gm.positionGizmoEnabled=t==='position'; gm.rotationGizmoEnabled=t==='rotation'; gm.scaleGizmoEnabled=t==='scale';
  gm.attachToNode(t&&cur?cur.node:null);
  const g=gm.gizmos[t+'Gizmo']; if(g)g.scaleRatio=matchMedia('(pointer:coarse)').matches?1.6:1;
  document.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('on',b.dataset.tool===t));
}
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));
function row(box,text,props){
  const l=document.createElement('label'),i=document.createElement('input');
  l.textContent=text;Object.assign(i,props);l.appendChild(i);box.appendChild(l);return i;
}
function transforms(){
  const box=$('xf');box.textContent='';if(!cur){box.textContent='Chưa chọn đối tượng.';return}
  const o=cur,node=o.node;
  if(node.rotationQuaternion){node.rotation=node.rotationQuaternion.toEulerAngles();node.rotationQuaternion=null}
  for(const [key,name] of [['position','Vị trí'],['rotation','Xoay (độ)'],['scaling','Tỉ lệ']]){
    const d=document.createElement('div'),t=document.createElement('span');d.className='xyz';t.textContent=name+' · X Y Z';d.appendChild(t);box.appendChild(d);
    const k=key==='rotation'?180/Math.PI:1;
    for(const a of 'xyz'){
      const i=document.createElement('input');i.type='number';i.step=key==='rotation'?5:.1;i.setAttribute('aria-label',name+' '+a);
      i.value=+(node[key][a]*k).toFixed(2);
      live(i,()=>getT(o),()=>{if(i.value==='')return;node[key][a]=+i.value/k;if(key==='position'&&a==='y')o.base=node.position.y},v=>setT(o,v),[o]);
      d.appendChild(i);
    }
  }
}
function poseUI(){
  const box=$('pose'),o=cur,b=model?.runtimeBones[$('bone').value];box.textContent='';
  if(!b){box.textContent='Chọn một mô hình PMX để tạo dáng.';return}
  const e0=getQ(b).toEulerAngles(), v=[e0.x,e0.y,e0.z];
  'XYZ'.split('').forEach((a,n)=>{
    const r=row(box,'Xoay '+a,{type:'range',min:-180,max:180,step:1});r.value=v[n]*180/Math.PI;
    live(r,()=>getP(o),()=>{v[n]=r.value*Math.PI/180;b.linkedBone.rotationQuaternion=BABYLON.Quaternion.FromEulerAngles(...v)},s=>setP(o,s),[o]);
  });
  if(motion)box.append('Khi có file .vmd, chuyển động sẽ ghi đè dáng này.');
}
$('bone').onchange=poseUI;
function outliner(){
  const box=$('outliner');box.textContent='';
  if(!objs.length){box.innerHTML='<div class="item">Chưa có mô hình.</div>';return}
  for(const o of objs){
    const d=document.createElement('div');d.className='item'+(o===cur?' cur':'');d.textContent=o.name;
    d.onclick=()=>select(o);box.appendChild(d);
    if(o!==cur)continue;
    for(const m of geo(o)){
      const l=document.createElement('label'),t=document.createElement('span'),c=document.createElement('input');
      l.className='item part';t.textContent=m.name;c.type='checkbox';c.checked=m.isEnabled(false);
      c.onchange=()=>{const v=c.checked;m.setEnabled(v);record(!v,v,x=>m.setEnabled(x),[o])};
      l.append(t,c);box.appendChild(l);
    }
  }
}
function refresh(){
  outliner();
  const sel=$('bone').value, same=$('bone').dataset.id===String(mesh?.uniqueId);
  $('bone').replaceChildren(...(model?.runtimeBones||[]).map((b,i)=>new Option(b.name,i)));
  if(same&&sel!=='')$('bone').value=sel;
  $('bone').dataset.id=String(mesh?.uniqueId);
  poseUI();transforms();gm.attachToNode(tool&&cur?cur.node:null);
}
const baseMorphs=buildMorphs;buildMorphs=()=>{baseMorphs();refresh()};
addEventListener('pointerup',()=>{if(tool&&document.activeElement.type!=='number')transforms()});
function view(v){camera.alpha=v==='side'?0:-Math.PI/2;camera.beta=v==='top'?.01:Math.PI/2}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>view(b.dataset.view));
$('ortho').onclick=e=>{camera.mode=camera.mode?0:1;e.currentTarget.classList.toggle('on',!!camera.mode)};
$('shade').onchange=e=>{scene.forceWireframe=e.target.value==='wire';scene.texturesEnabled=e.target.value!=='solid'};
$('sun').oninput=e=>sun.intensity=+e.target.value;
$('angle').oninput=e=>sun.direction.set(Math.sin(e.target.value),-1,Math.cos(e.target.value));
$('bg').oninput=e=>scene.clearColor=hex(e.target.value);
$('floor').onchange=e=>floor.setEnabled(e.target.checked);
$('spin').onchange=e=>camera.useAutoRotationBehavior=e.target.checked;
$('rate').onchange=e=>runtime.timeScale=+e.target.value;
$('stop').onclick=()=>{setPlaying(false);runtime.seekAnimation(0,true);$('seek').value=0};
addEventListener('keydown',e=>{
  if(/INPUT|SELECT/.test(e.target.tagName)||e.ctrlKey||e.metaKey)return;
  const k=e.key.toLowerCase(),t={q:'',g:'position',r:'rotation',s:'scale'};
  if(k in t)setTool(t[k]);
  else if(k===' '){e.preventDefault();$('play').click()}
  else if(k==='1')view('front');else if(k==='3')view('side');else if(k==='7')view('top');
  else if(k==='5')$('ortho').click();
});
camera.inertia=camera.panningInertia=0;
camera.angularSensibilityX=camera.angularSensibilityY=500;
camera.useNaturalPinchZoom=true;
$('hand').onclick=()=>{
  const on=$('hand').classList.toggle('on');
  if(on)setTool('');
  camera._panningMouseButton=on?0:2;
};
$('zin').onclick=()=>camera.radius*=.8;
$('zout').onclick=()=>camera.radius*=1.25;
addEventListener('keydown',e=>{if(e.key.toLowerCase()==='h'&&!/INPUT|SELECT/.test(e.target.tagName))$('hand').click()});
scene.onBeforeRenderObservable.add(()=>{
  // Dời góc nhìn bám đúng theo ngón tay ở mọi mức phóng
  camera.panningSensibility=$('c').clientHeight/(2*camera.radius*Math.tan(camera.fov/2));
  if(camera.mode){const h=camera.radius*Math.tan(camera.fov/2),w=h*engine.getAspectRatio(camera);camera.orthoLeft=-w;camera.orthoRight=w;camera.orthoTop=h;camera.orthoBottom=-h}
});
setInterval(()=>{
  $('frameNo').textContent=Math.round(runtime.currentFrameTime);
  $('stats').textContent=Math.round(engine.getFps())+' FPS · '+objs.reduce((n,o)=>n+geo(o).reduce((a,m)=>a+m.getTotalVertices(),0),0).toLocaleString('vi')+' đỉnh';
},500);

// Tạo dáng: chạm chọn xương, vòng xoay, hoàn tác, lưu/mở dáng
const Q=BABYLON.Quaternion, V=BABYLON.Vector3;
const proxy=new BABYLON.TransformNode('proxy',scene); proxy.rotationQuaternion=Q.Identity();
const layer=new BABYLON.UtilityLayerRenderer(scene);
const ring=new BABYLON.RotationGizmo(layer,32,true,3);
ring.updateGizmoRotationToMatchAttachedMesh=false;
ring.scaleRatio=matchMedia('(pointer:coarse)').matches?1.6:1;
const dot=BABYLON.MeshBuilder.CreateSphere('dot',{diameter:.35},layer.utilityLayerScene);
dot.material=new BABYLON.StandardMaterial('dm',layer.utilityLayerScene);
dot.material.emissiveColor=new BABYLON.Color3(1,.6,0); dot.setEnabled(false); dot.isPickable=false;
let posing=false, picked=null, start=null;
const getQ=b=>b.linkedBone.rotationQuaternion.clone();
function bonePos(b){
  const m=b.worldMatrix;
  return V.TransformCoordinates(new V(m[12],m[13],m[14]),mesh.getWorldMatrix());
}
function worldRot(b){
  const s=new V(), q=Q.Identity(), root=Q.Identity();
  mesh.getWorldMatrix().decompose(s,root);
  if(!b)return root;
  BABYLON.Matrix.FromArray(b.worldMatrix).decompose(s,q);
  return root.multiply(q);
}
function choose(b){
  picked=b; ring.attachedNode=b?proxy:null; dot.setEnabled(!!b);
  if(!b)return;
  $('bone').value=model.runtimeBones.indexOf(b); poseUI(); say('Xương: '+b.name);
}
function setPosing(on){
  posing=on; $('boneTool').classList.toggle('on',on);
  if(!on){choose(null);say('')} else say(motion?'Đang có file .vmd nên dáng sẽ bị ghi đè. Tải lại trang rồi chỉ mở mô hình.':'Chạm khớp để xoay. Kéo chấm vàng ở cổ tay, cổ chân để kéo cả tay, chân.');
}
const baseTool=setTool; setTool=t=>{setPosing(false);baseTool(t)};
$('boneTool').onclick=()=>{if(!model)return say('Hãy mở mô hình trước.');setTool('');setPosing(true)};
ring.onDragStartObservable.add(()=>{
  if(!picked)return; ringDone=begin(()=>getP(cur),(o=>s=>setP(o,s))(cur),[cur]); proxy.rotationQuaternion=Q.Identity();
  start={local:getQ(picked),parent:worldRot(picked.parentBone)};
});
ring.onDragObservable.add(()=>{
  if(!start)return;
  picked.linkedBone.rotationQuaternion=Q.Inverse(start.parent).multiply(proxy.rotationQuaternion).multiply(start.parent).multiply(start.local);
});
ring.onDragEndObservable.add(()=>{start=null;proxy.rotationQuaternion=Q.Identity();ringDone?.();ringDone=null;poseUI()});
let down=null;
$('c').addEventListener('pointerdown',e=>down={x:e.clientX,y:e.clientY});
$('c').addEventListener('pointerup',e=>{
  return;if(!posing||!model||!down||start||Math.hypot(e.clientX-down.x,e.clientY-down.y)>8)return;
  const r=$('c').getBoundingClientRect(), vp=new BABYLON.Viewport(0,0,r.width,r.height);
  let best=null, dist=28;
  for(const b of model.runtimeBones){
    const p=V.Project(bonePos(b),BABYLON.Matrix.IdentityReadOnly,scene.getTransformMatrix(),vp);
    const d=Math.hypot(p.x-(e.clientX-r.left),p.y-(e.clientY-r.top));
    if(d<dist){dist=d;best=b}
  }
  if(best)choose(best);
});
scene.onBeforeRenderObservable.add(()=>{
  if(!picked)return;
  if(!model||!model.runtimeBones.includes(picked))return choose(null);
  proxy.position.copyFrom(bonePos(picked)); dot.position.copyFrom(proxy.position);
});
$('reset').onclick=()=>{
  if(!model)return say('Hãy mở mô hình trước.');
  const o=cur,done=begin(()=>getP(o),v=>setP(o,v),[o]);
  model.runtimeBones.forEach(b=>b.linkedBone.rotationQuaternion=Q.Identity());setIK(o.model);done();poseUI();
};
$('save').onclick=()=>{
  if(!model)return say('Hãy mở mô hình trước.');
  const data={};
  for(const b of model.runtimeBones){const q=getQ(b);if(Math.abs(q.w)<.99999)data[b.name]=q.asArray()}
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
  a.download='dang-mmd.json'; a.click();
};
$('poseFile').onchange=async e=>{
  const f=e.target.files[0]; e.target.value=''; if(!f)return;
  if(!model)return say('Hãy chọn một mô hình PMX trước (GLB không mở dáng được).');
  try{
    const data=JSON.parse(await f.text()); const o=cur,done=begin(()=>getP(o),v=>setP(o,v),[o]);
    setPlaying(false); o.anim=null; model.setRuntimeAnimation(null); // chuyển động .vmd không đè lên dáng nữa
    if(model.ikSolverStates)model.ikSolverStates.fill(0); // IK sẽ đè góc xoay của chân
    const names=[];
    setIK(model);
    for(const b of model.runtimeBones){
      b.linkedBone.rotationQuaternion=data[b.name]?Q.FromArray(data[b.name]):Q.Identity();
      if(data[b.name])names.push(b.name);
    }
    done(); poseUI();
    say('Đã áp dụng '+names.length+'/'+Object.keys(data).length+' xương: '+names.slice(0,6).join(', '));
  }catch(err){console.error(err);say('Không mở được dáng: '+err.message)}
};

let exporting=false;
$('glb').onclick=async()=>{
  if(!cur||exporting)return say(exporting?'Đang xuất, chờ chút…':'Hãy mở mô hình trước.');
  exporting=true; say('Đang xuất GLB…');
  const morphs=container.meshes.map(m=>[m,m.morphTargetManager]), node=cur.node, scale=node.scaling.clone();
  try{
    setPlaying(false);
    morphs.forEach(([m,t])=>{if(t)m.morphTargetManager=null}); // bỏ biểu cảm cho nhẹ
    node.scaling.scaleInPlace(.08); // đổi đơn vị MMD sang mét
    const out=await BABYLON.GLTF2Export.GLBAsync(scene,cur.name.replace(/\.[^.]+$/,''),{
      shouldExportNode:n=>n===cur.node||n.isDescendantOf(cur.node)
    });
    out.downloadFiles(); say('Đã xuất GLB. Xem trong thư mục Tải về.');
  }catch(err){console.error(err);say('Không xuất được: '+err.message)}
  finally{morphs.forEach(([m,t])=>{if(t)m.morphTargetManager=t});node.scaling.copyFrom(scale);exporting=false}
};
addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='e'){e.preventDefault();$('glb').click()}});

// Chấm khớp bấm trực tiếp, chỉ gồm các xương chính
const MAIN=/^(センター|下半身|上半身2?|上半身２|首|頭|[左右](肩|腕|ひじ|手首|足|ひざ|足首|つま先))$/;
const FINGER=/^[左右](親指|人指|中指|薬指|小指)[0-3０-３]$/;
let joints=[], jointKey='';
function buildJoints(){
  const fingers=$('fingers').classList.contains('on');
  joints=model.runtimeBones.filter(b=>MAIN.test(b.name)||fingers&&FINGER.test(b.name)).map(b=>{
    const el=document.createElement('button');
    el.title=b.name; el.setAttribute('aria-label',b.name); el.onclick=()=>choose(b);
    if(IKEND.test(b.name))ikHandle(el,b);
    return {b,el};
  });
  $('joints').replaceChildren(...joints.map(j=>j.el));
  if(!joints.length)say('Mô hình đặt tên xương khác chuẩn. Hãy chọn xương theo tên trong Bảng.');
}
$('fingers').onclick=()=>{$('fingers').classList.toggle('on');jointKey=''};
scene.onAfterRenderObservable.add(()=>{
  const show=posing&&model;
  $('joints').style.display=show&&!start?'':'none';
  if(!show){jointKey='';return}
  const key=model.runtimeBones.length+'|'+mesh.uniqueId;
  if(key!==jointKey){
    jointKey=key; buildJoints();
    if(!motion&&model.ikSolverStates)model.ikSolverStates.fill(0); // tắt IK để xoay được chân
  }
  const vp=new BABYLON.Viewport(0,0,$('c').clientWidth,$('c').clientHeight);
  for(const {b,el} of joints){
    const p=V.Project(bonePos(b),BABYLON.Matrix.IdentityReadOnly,scene.getTransformMatrix(),vp);
    el.style.left=p.x+'px'; el.style.top=p.y+'px';
    el.classList.toggle('on',b===picked);
    el.style.pointerEvents=b===picked&&!IKEND.test(b.name)?'none':''; // để kéo được vòng xoay
  }
});

// v4: kéo cổ tay, cổ chân bằng IK hai đốt (tự giải, không dùng IK của MMD)
const IKEND=/^[左右](手首|足首)$/;
let ikd=null;
function ikRay(e){
  const r=$('c').getBoundingClientRect(), ray=scene.createPickingRay(e.clientX-r.left,e.clientY-r.top,BABYLON.Matrix.Identity(),camera);
  const n=camera.getForwardRay().direction;
  return ray.origin.add(ray.direction.scale(V.Dot(ikd.at.subtract(ray.origin),n)/V.Dot(ray.direction,n)));
}
function ikStart(){
  const {end,o}=ikd, side=end.name[0], leg=end.name.includes('足');
  const find=n=>o.model.runtimeBones.find(b=>b.name===side+n);
  const mid=find(leg?'ひざ':'ひじ'), top=find(leg?'足':'腕');
  if(!mid||!top){say('Mô hình thiếu xương '+(leg?'足/ひざ':'腕/ひじ')+', không kéo IK được.');return false}
  const A=bonePos(top), B=bonePos(mid), C=bonePos(end), u=A.subtract(B), w=C.subtract(B);
  let n=V.Cross(u,w);
  if(n.length()<.02*u.length()*w.length()){ // đang duỗi thẳng: gối gập ra trước, khuỷu ra sau
    const pole=new V(0,0,leg?-1:1).applyRotationQuaternion(worldRot(null));
    n=V.Cross(pole,u);
  }
  Object.assign(ikd,{mid,top,A,B,w,n:n.normalize(),a:u.length(),b:w.length(),
    ang:Math.acos(Math.max(-1,Math.min(1,V.Dot(u,w)/(u.length()*w.length())))),
    lm:getQ(mid),lt:getQ(top),pm:worldRot(mid.parentBone),pt:worldRot(top.parentBone)});
  return true;
}
function ikMove(e){
  const {A,B,w,n,a,b,ang,at,from}=ikd;
  const to=at.add(ikRay(e).subtract(from)).subtract(A);
  const d=Math.max(Math.abs(a-b)+.01,Math.min(a+b-.001,to.length()));
  const want=Math.acos(Math.max(-1,Math.min(1,(a*a+b*b-d*d)/(2*a*b))));
  const bend=Q.RotationAxis(n,want-ang);
  const reach=B.add(w.applyRotationQuaternion(bend)).subtract(A).normalize();
  const aim=Q.FromUnitVectorsToRef(reach,to.normalize(),new Q());
  const local=(p,delta,l)=>Q.Inverse(p).multiply(delta).multiply(p).multiply(l);
  ikd.mid.linkedBone.rotationQuaternion=local(ikd.pm,bend,ikd.lm);
  ikd.top.linkedBone.rotationQuaternion=local(ikd.pt,aim,ikd.lt);
}
function ikHandle(el,end){
  el.classList.add('ik');
  let moved=false;
  el.onpointerdown=e=>{
    if(ikd||!cur?.model)return;
    moved=false; el.setPointerCapture(e.pointerId);
    ikd={el,end,o:cur,id:e.pointerId,x:e.clientX,y:e.clientY,done:null};
  };
  el.onpointermove=e=>{
    if(!ikd||ikd.el!==el||e.pointerId!==ikd.id)return;
    if(!ikd.done){
      if(Math.hypot(e.clientX-ikd.x,e.clientY-ikd.y)<7)return;
      const o=ikd.o; moved=true;
      ikd.done=begin(()=>getP(o),v=>setP(o,v),[o]);
      setPlaying(false); if(typeof TL!=='undefined')TL.on=false;
      if(o.anim){o.anim=null;o.model.setRuntimeAnimation(null);say('Đã tắt file .vmd để kéo dáng (Hoàn tác để bật lại).')}
      choose(null);
      o.model.ikSolverStates?.fill(0);
      ikd.wait=true; // chờ một khung hình để vị trí xương cập nhật
      scene.onAfterRenderObservable.addOnce(()=>{
        if(!ikd||ikd.el!==el)return;
        ikd.at=bonePos(end); ikd.from=ikRay({clientX:ikd.x,clientY:ikd.y});
        if(ikStart())ikd.wait=false;
      });
      return;
    }
    if(!ikd.wait)ikMove(e);
  };
  el.onpointerup=el.onpointercancel=el.onlostpointercapture=()=>{
    if(!ikd||ikd.el!==el)return;
    ikd.done?.(); ikd=null; poseUI();
  };
  el.onclick=()=>{if(!moved)choose(end);moved=false};
}

// Vẽ theo độ phân giải thật của màn hình (tối đa 2x cho đỡ nóng máy)
engine.setHardwareScalingLevel(1/Math.min(devicePixelRatio||1,2));
// Texture rõ hơn khi nhìn xa hoặc nhìn nghiêng
scene.onNewTextureAddedObservable.add(t=>t.anisotropicFilteringLevel=8);

// Ảnh nền: cắt cho phủ kín khung, không bị méo
let back=null;
function removeBack(){if(back){back.dispose();back=null}}
function fitBack(){
  if(!back?.texture?.isReady())return;
  const t=back.texture, s=t.getSize(), r=(s.width/s.height)/engine.getAspectRatio(camera);
  t.uScale=r>1?1/r:1; t.vScale=r<1?r:1;
  t.uOffset=(1-t.uScale)/2; t.vOffset=(1-t.vScale)/2;
}
scene.onBeforeRenderObservable.add(fitBack);

// ===== Đồ họa =====
function applyQuality(){
  const q=$('quality').value, dpr=devicePixelRatio||1;
  const res={high:Math.min(Math.max(dpr,1.5),2),mid:Math.min(dpr,1.5),low:.6}[q];
  engine.setHardwareScalingLevel(1/res);
  scene.skipPointerMovePicking=true; // không dò mô hình mỗi lần rê ngón tay
  for(const t of scene.textures)t.anisotropicFilteringLevel={high:16,mid:4,low:1}[q];
  for(const o of objs)for(const m of o.container.meshes)for(const mat of m.material?.subMaterials||[m.material]){
    if(!mat||mat.renderOutline===undefined)continue;
    mat.sfOutline??=mat.renderOutline; // nhớ viền gốc của mô hình
    mat.renderOutline=mat.sfOutline&&q!=='low'&&!o.noOutline;
  }
}
$('quality').onchange=()=>{try{localStorage.setItem('mmdQuality',$('quality').value)}catch{}applyQuality()};
try{const q=localStorage.getItem('mmdQuality');if(q)$('quality').value=q}catch{}
applyQuality();

// ===== Silicon mềm =====
const RIM={v:0,c:new BABYLON.Color3(1,1,1)};
class SoftPlugin extends BABYLON.MaterialPluginBase{
  constructor(mat){super(mat,'Soft',200,{});this._enable(true)}
  getClassName(){return 'SoftPlugin'}
  getAttributes(a){a.push('aSoft')}
  getUniforms(){
    const u=[['sfP',3],['sfD',3],['sfSway',3],['sfC',3],['sfK',4],['sfM',2],['jP0',4],['jP1',4],['jP2',4],['jP3',4],['jO0',3],['jO1',3],['jO2',3],['jO3',3],['sfR',4]];
    const type=n=>n===2?'vec2':n===3?'vec3':'vec4';
    const decl=u.map(([n,z])=>'uniform '+type(z)+' '+n+';').join('\n');
    return {ubo:u.map(([name,size])=>({name,size,type:type(size)})),vertex:decl,fragment:'uniform vec4 sfR;'};
  }
  bindForSubMesh(ubo,sc,en,sub){
    const o=sub.getMesh().metadata?.soft;if(!o)return;
    const k=o.H/2;
    ubo.updateVector3('sfP',o.p);ubo.updateVector3('sfD',o.d);ubo.updateVector3('sfSway',o.sway.scale(k));
    ubo.updateVector3('sfC',o.node.position);
    ubo.updateFloat4('sfK',o.a*k,+$('rad').value/100*k,o.sq,o.H);
    ubo.updateFloat2('sfM',o.has,painting?1:0);
    for(let i=0;i<4;i++){const j=o.jig?.[i];
      ubo.updateFloat4('jP'+i,j?j.t.x:0,j?j.t.y:0,j?j.t.z:0,j?j.r*o.H:1);
      ubo.updateVector3('jO'+i,j?j.off:BABYLON.Vector3.ZeroReadOnly);}
    ubo.updateFloat4('sfR',RIM.c.r,RIM.c.g,RIM.c.b,RIM.v);
  }
  getCustomCode(type){
    return type==='vertex'?{
      CUSTOM_VERTEX_DEFINITIONS:'attribute float aSoft;varying float vSoft;',
      CUSTOM_VERTEX_UPDATE_WORLDPOS:`{vec3 base=worldPos.xyz;float w=sfM.x>0.5?aSoft:1.0;
      {float d=distance(base,jP0.xyz)/jP0.w;worldPos.xyz+=jO0*exp(-d*d*2.0)*w;}
      {float d=distance(base,jP1.xyz)/jP1.w;worldPos.xyz+=jO1*exp(-d*d*2.0)*w;}
      {float d=distance(base,jP2.xyz)/jP2.w;worldPos.xyz+=jO2*exp(-d*d*2.0)*w;}
      {float d=distance(base,jP3.xyz)/jP3.w;worldPos.xyz+=jO3*exp(-d*d*2.0)*w;}
      float h=clamp((worldPos.y-sfC.y)/sfK.w,0.0,1.0);float q=distance(worldPos.xyz,sfP)/sfK.y;vec3 poke=sfD*sfK.x*exp(-q*q);vSoft=aSoft*sfM.y;
      if(sfM.x>0.5){worldPos.xyz+=(poke+sfSway+vec3(0.0,sfK.z*0.2*sfK.w,0.0))*aSoft;}
      else{worldPos.xyz+=poke+sfSway*h*h;worldPos.xz=sfC.xz+(worldPos.xz-sfC.xz)*(1.0-sfK.z*0.5*sin(h*3.14159));worldPos.y=sfC.y+(worldPos.y-sfC.y)*(1.0+sfK.z);}}`
    }:{
      CUSTOM_FRAGMENT_DEFINITIONS:'varying float vSoft;',
      CUSTOM_FRAGMENT_MAIN_END:'\n#ifdef NORMAL\nif(sfR.w>0.0){float rim=pow(1.0-abs(dot(normalize(vNormalW),normalize(vEyePosition.xyz-vPositionW))),3.0);gl_FragColor.rgb+=sfR.rgb*rim*sfR.w;}\n#endif\ngl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.0,0.3,0.5),vSoft*0.7);'
    };
  }
}
const geo=o=>o.container.meshes.filter(m=>m.getTotalVertices()>0);
function prepareSoft(c){
  const done=new Set();
  for(const m of c.meshes){
    if(!m.getTotalVertices())continue;
    m.softW=new Float32Array(m.getTotalVertices());m.setVerticesData('aSoft',m.softW,true,1);
    m.alwaysSelectAsActiveMesh=true;
    for(const mat of m.material?.subMaterials||[m.material])if(mat&&!done.has(mat)){done.add(mat);new SoftPlugin(mat)}
  }
}
let softMode='', painting=false, grab=null, hold=null;
function setSoft(mode){
  softMode=mode;painting=mode==='paint';
  $('softTool').classList.toggle('on',mode==='soft');$('paintTool').classList.toggle('on',painting);
  if(!mode)$('dot').hidden=true;
}
const toolBeforeSoft=setTool; setTool=t=>{setSoft('');toolBeforeSoft(t)};
for(const [id,mode] of [['softTool','soft'],['paintTool','paint']])$(id).onclick=()=>{
  const off=softMode===mode;setTool('');document.querySelector('[data-tool=""]').classList.toggle('on',off);
  if(off)return;
  if($('hand').classList.contains('on'))$('hand').click();
  setSoft(mode);say(mode==='soft'?'Chạm, kéo để lắc. Kéo chỗ trống để xoay góc nhìn.':'Kéo trên mô hình để tô vùng mềm.');
};
function hit(e){
  const r=$('c').getBoundingClientRect();
  const h=scene.pick(e.clientX-r.left,e.clientY-r.top,m=>!!m.metadata?.soft&&m.isEnabled());
  return h?.hit?{o:h.pickedMesh.metadata.soft,p:h.pickedPoint,d:h.ray.direction}:null;
}
function paint(h){
  const r=$('rad').value*.003*h.o.H;
  for(const m of geo(h.o)){
    const still=!playing&&!window.TL?.on, v=new V();let c=still&&h.o.pc?.get(m), changed=false;
    if(!c){const pos=m.getPositionData(true,true),w=m.getWorldMatrix();c=new Float32Array(m.softW.length*3);
      for(let i=0;i<m.softW.length;i++){V.TransformCoordinatesFromFloatsToRef(pos[i*3],pos[i*3+1],pos[i*3+2],w,v);c[i*3]=v.x;c[i*3+1]=v.y;c[i*3+2]=v.z}
      if(still)(h.o.pc??=new Map()).set(m,c)}
    for(let i=0;i<m.softW.length;i++){
      v.copyFromFloats(c[i*3],c[i*3+1],c[i*3+2]);
      const d=V.Distance(v,h.p);
      if(d<r){const k=Math.min(1,(1-d/r)*2);if(k>m.softW[i]){m.softW[i]=k;changed=true;h.o.has=1}}
    }
    if(changed)m.updateVerticesData('aSoft',m.softW);
  }
}
scene.onPrePointerObservable.add(info=>{
  const e=info.event;if(info.type!==BABYLON.PointerEventTypes.POINTERDOWN)return;
  $('menu').hidden=true;stopHold();
  if(!e.isPrimary){grab=null;endPaint();return}
  if(e.button!==0||posing||tool)return;
  const h=hit(e);if(!h)return;
  if(h.o!==cur)select(h.o);
  const x=e.clientX,y=e.clientY;
  if(softMode){
    info.skipOnPointerObservable=true;$('c').setPointerCapture(e.pointerId);
    grab={o:h.o,id:e.pointerId,x,y,lx:x,ly:y};
    if(painting){const o=h.o;endPaint();paintDone=beginW(o);return paint(h)}
    for(const m of geo(h.o))for(const mat of m.material?.subMaterials||[m.material])if(mat)mat.renderOutline=false;
    h.o.noOutline=true;
    h.o.p.copyFrom(h.p);h.o.d.copyFrom(h.d);h.o.a=.3*$('soft').value/100;h.o.av=0;
  }
  hold={x,y,id:setTimeout(()=>{grab=null;openMenu(x,y)},550)};
});
const stopHold=()=>{if(hold){clearTimeout(hold.id);hold=null}};
$('c').addEventListener('pointermove',e=>{
  if(hold&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>8)stopHold();
  if(!grab||e.pointerId!==grab.id)return;
  const dx=e.clientX-grab.lx,dy=e.clientY-grab.ly;grab.lx=e.clientX;grab.ly=e.clientY;
  if(painting){const h=hit(e);if(h)paint(h);return}
  const k=$('soft').value/1500,o=grab.o;
  o.sv.addInPlace(camera.getDirection(V.Right()).scale(dx*k));o.sqv-=dy*k/3;
});
let paintDone=null;
function endPaint(){for(const o of objs)o.pc=null;paintDone?.();paintDone=null}
for(const n of ['pointerup','pointercancel'])addEventListener(n,()=>{stopHold();grab=null;endPaint()});

function act(a){
  const o=cur;$('menu').hidden=true;if(!o||busy)return;
  if(a==='big'||a==='small'){const f=a==='big'?1.2:1/1.2,done=begin(()=>getT(o),v=>setT(o,v),[o]);o.node.scaling.scaleInPlace(f);o.H*=f;o.W*=f;done();transforms()}
  if(a==='drop'){o.y=o.H*.75;o.vy=0}
  if(a==='copy')add(o.src).then(n=>{
    n.node.scaling.copyFrom(o.node.scaling);n.node.rotation.copyFrom(o.node.rotation);n.H=o.H;n.W=o.W;n.has=o.has;n.base=n.node.position.y=o.base;
    geo(o).forEach((m,i)=>{const t=geo(n)[i];if(t){t.softW.set(m.softW);t.updateVerticesData('aSoft',t.softW)}});
    frame();
  }).catch(e=>say('Lỗi: '+e.message));
  if(a==='del'){
    detach(o);recordObject(o,false);say('Đã xóa '+o.name+'. Bấm Hoàn tác để lấy lại.');
  }
}
const ACTS=[['copy','Nhân bản'],['del','Xóa'],['big','Phóng to'],['small','Thu nhỏ'],['drop','Thả rơi']];
for(const box of [$('acts'),$('menu')])for(const [a,t] of ACTS){const b=document.createElement('button');b.textContent=t;b.onclick=()=>act(a);box.appendChild(b)}
function openMenu(x,y){
  const s=$('menu').style;$('menu').hidden=false;
  s.left=Math.max(8,Math.min(x-115,innerWidth-238))+'px';s.top=Math.max(8,Math.min(y+20,innerHeight-160))+'px';
  navigator.vibrate?.(30);
}
let rdown=null;
$('c').addEventListener('pointerdown',e=>{if(e.button===2)rdown=[e.clientX,e.clientY]});
$('c').addEventListener('contextmenu',e=>{
  e.preventDefault();if(!rdown||Math.hypot(e.clientX-rdown[0],e.clientY-rdown[1])>6)return;
  const h=hit(e);if(h){select(h.o);openMenu(e.clientX,e.clientY)}
});
$('objs').onchange=e=>select(objs[e.target.value]);
$('ball').onclick=()=>!busy&&add({kind:'ball',name:'Quả cầu'}).then(()=>{if(softMode!=='soft')$('softTool').click()}).catch(e=>say('Lỗi: '+e.message));
$('clear').onclick=()=>{if(!cur)return;const o=cur,done=beginW(o);setW(o,{has:0,w:geo(o).map(m=>new Float32Array(m.softW.length))});done()};
let drag=null;
let dotDone=null;
$('dot').onpointerdown=e=>{if(!cur)return;const o=cur;dotDone=begin(()=>getT(o),v=>setT(o,v),[o]);$('dot').setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]};
$('dot').onpointermove=e=>{
  if(!drag||!cur)return;
  const k=2*V.Distance(camera.position,cur.node.position)*Math.tan(camera.fov/2)/$('c').clientHeight;
  const mv=camera.getDirection(V.Right()).scale((e.clientX-drag[0])*k).add(camera.getDirection(V.Up()).scale(-(e.clientY-drag[1])*k));
  drag=[e.clientX,e.clientY];cur.node.position.addInPlace(mv);cur.base+=mv.y;
};
$('dot').onpointerup=$('dot').onpointercancel=()=>{drag=null;dotDone?.();dotDone=null;transforms()};
scene.onBeforeRenderObservable.add(()=>{
  const dt=Math.min(engine.getDeltaTime()/1000,.033),soft=$('soft').value/100,k=250-200*soft,d=11-$('bounce').value*.1,fade=Math.exp(-d*dt);
  for(const o of objs){
    o.sv.subtractInPlace(o.sway.scale(k*dt)).scaleInPlace(fade);o.sway.addInPlace(o.sv.scale(dt));
    if(o.sway.length()>.6)o.sway.normalize().scaleInPlace(.6);
    o.sqv=(o.sqv-k*o.sq*dt)*fade;o.sq=Math.max(-.4,Math.min(.4,o.sq+o.sqv*dt));
    if(grab?.o!==o){o.av=(o.av-k*o.a*dt)*fade;o.a+=o.av*dt}
    if(o.y>0||o.vy<0){
      o.vy-=4.5*o.H*dt;o.y+=o.vy*dt;
      if(o.y<=0){o.y=0;o.sqv+=o.vy/(o.H/2)*soft;o.vy=0}
      o.node.position.y=o.base+o.y;
    } else if(!tool)o.node.position.y=o.base; else o.base=o.node.position.y;
  }
  const show=softMode==='soft'&&cur;$('dot').hidden=!show;
  if(show){
    const p=V.Project(cur.node.position.add(new V(0,cur.H/2,0)),BABYLON.Matrix.IdentityReadOnly,scene.getTransformMatrix(),new BABYLON.Viewport(0,0,$('c').clientWidth,$('c').clientHeight));
    $('dot').style.left=p.x+'px';$('dot').style.top=p.y+'px';
  }
});
addEventListener('keydown',e=>{
  if(/INPUT|SELECT/.test(e.target.tagName)||e.ctrlKey||e.metaKey)return;
  const k=e.key.toLowerCase();
  if(k==='t')$('softTool').click();else if(k==='b')$('paintTool').click();else if(k==='delete')act('del');else if(k==='escape')$('menu').hidden=true;
});
// ===== Lịch sử Hoàn tác / Làm lại =====
const undoStack=[], redoStack=[], pool=new Set(), LIMIT=100;
let ringDone=null;
const same=(a,b)=>JSON.stringify(a,plain)===JSON.stringify(b,plain);
function plain(k,v){return ArrayBuffer.isView(v)?Array.from(v):v}
function record(from,to,set,used=[]){
  if(same(from,to))return;
  undoStack.push({from,to,set,used});redoStack.length=0;
  if(undoStack.length>LIMIT)undoStack.shift();
  collect();historyButtons();
}
// Chụp trạng thái trước, gọi hàm trả về sau khi sửa xong
function begin(get,set,used){const from=get();return()=>record(from,get(),set,used)}
// Ô nhập và thanh kéo: cả một lần kéo chỉ tính là một bước
function live(el,get,apply,set,used){
  let done=null;
  el.oninput=()=>{done??=begin(get,set,used);apply()};
  el.onchange=()=>{done?.();done=null};
}
function recordObject(o,added){
  pool.add(o);
  record(!added,added,v=>v?attach(o):detach(o),[o]);
}
// Chỉ hủy hẳn đối tượng đã xóa khi không còn bước nào lấy lại được
function collect(){
  const keep=new Set(objs);
  for(const c of [...undoStack,...redoStack])for(const o of c.used)keep.add(o);
  for(const o of pool)if(!keep.has(o)){
    pool.delete(o);
    if(o.model)runtime.destroyMmdModel(o.model);
    o.container.dispose();o.node.dispose();
  }
}
function detach(o){
  const i=objs.indexOf(o);if(i<0)return;
  if(o===cur){setPlaying(false);choose(null)}
  o.index=i;o.node.setEnabled(false);objs.splice(i,1);
  select(o===cur?objs[0]||null:cur);$('dot').hidden=true;
}
function attach(o){
  if(objs.includes(o))return;
  o.node.setEnabled(true);objs.splice(o.index??objs.length,0,o);select(o);
}
function getT(o){const n=o.node;return{p:n.position.asArray(),r:(n.rotationQuaternion?n.rotationQuaternion.toEulerAngles():n.rotation).asArray(),s:n.scaling.asArray(),base:o.base,H:o.H,W:o.W}}
function setT(o,v){
  const n=o.node;n.position.fromArray(v.p);n.rotationQuaternion=null;n.rotation.fromArray(v.r);n.scaling.fromArray(v.s);
  o.base=v.base;o.H=v.H;o.W=v.W;o.y=o.vy=0;
}
function getP(o){return{q:o.model.runtimeBones.map(b=>getQ(b).asArray()),ik:o.model.ikSolverStates?Array.from(o.model.ikSolverStates):null,anim:o.anim??null,ikp:getIK(o.model)}}
function setP(o,v){
  if((o.anim??null)!==v.anim){o.anim=v.anim;o.model.setRuntimeAnimation(v.anim)}
  if(v.ik)o.model.ikSolverStates.set(v.ik);
  v.q.forEach((q,i)=>o.model.runtimeBones[i].linkedBone.rotationQuaternion=Q.FromArray(q));
  if(v.ikp)setIK(o.model,v.ikp);
}
function getW(o){return{has:o.has,w:geo(o).map(m=>m.softW.slice())}}
function setW(o,v){o.has=v.has;geo(o).forEach((m,i)=>{m.softW.set(v.w[i]);m.updateVerticesData('aSoft',m.softW)})}
function beginW(o){
  const old=geo(o).map(m=>m.softW.slice()), has=o.has;
  return ()=>{
    const a={has,d:[]}, b={has:o.has,d:[]};
    geo(o).forEach((m,k)=>{const i=[];for(let n=0;n<m.softW.length;n++)if(m.softW[n]!==old[k][n])i.push(n);
      a.d.push([i,i.map(n=>old[k][n])]);b.d.push([i,i.map(n=>m.softW[n])])});
    if(a.d.some(x=>x[0].length)){o.wrev=(o.wrev||0)+1;record(a,b,v=>setSparse(o,v),[o])}
  };
}
function setSparse(o,v){o.has=v.has;o.wrev=(o.wrev||0)+1;geo(o).forEach((m,k)=>{const [i,w]=v.d[k];i.forEach((n,j)=>m.softW[n]=w[j]);m.updateVerticesData('aSoft',m.softW)})}
function step(back){
  if(busy||start||drag||paintDone)return;
  const c=(back?undoStack:redoStack).pop();if(!c)return;
  (back?redoStack:undoStack).push(c);
  c.set(back?c.from:c.to);
  select(cur&&objs.includes(cur)?cur:objs[0]||null);
  historyButtons();say(back?'Đã hoàn tác.':'Đã làm lại.');
}
function historyButtons(){$('undo').disabled=!undoStack.length;$('redo').disabled=!redoStack.length}
$('undo').onclick=()=>step(true);$('redo').onclick=()=>step(false);
addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey))return;
  const k=e.key.toLowerCase();
  if(k==='z'){e.preventDefault();step(!e.shiftKey)}else if(k==='y'){e.preventDefault();step(false)}
});

// Kéo gizmo di chuyển / xoay / co giãn
const gizmoTool=setTool;
setTool=t=>{
  gizmoTool(t);
  const g=t&&gm.gizmos[t+'Gizmo'];if(!g||g.hooked)return;
  g.hooked=true;let done=null;
  g.onDragStartObservable.add(()=>{if(cur){const o=cur;done=begin(()=>getT(o),v=>setT(o,v),[o])}});
  g.onDragEndObservable.add(()=>{if(cur){cur.base=cur.node.position.y}done?.();done=null;transforms()});
};

// Thiết lập cảnh và silicon
for(const id of ['sun','angle','bg','floor','spin','soft','bounce','rad']){
  const el=$(id), key=el.type==='checkbox'?'checked':'value', handler=el.oninput||el.onchange;
  let last=el[key];
  const set=v=>{el[key]=v;last=v;handler?.call(el,{target:el,currentTarget:el})};
  el.addEventListener('sync',()=>last=el[key]);
  el.addEventListener('change',()=>{const from=last;last=el[key];record(from,last,set)});
}

// Ảnh nền
let backURL=null;
function setBack(v){
  removeBack();backURL=v.url;
  if(v.url){
    back=new BABYLON.Layer('back',null,scene,true);
    back.texture=new BABYLON.Texture(v.url,scene,true,true,undefined,undefined,()=>say('Không đọc được ảnh này.'));
  }
  floor.setEnabled(v.floor);$('floor').checked=v.floor;$('floor').dispatchEvent(new Event('sync'));
}
const getBack=()=>({url:backURL,floor:$('floor').checked});
$('backImg').onchange=e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  const from=getBack(),to={url:URL.createObjectURL(f),floor:false};setBack(to);record(from,to,setBack);
};
$('backOff').onclick=()=>{if(!backURL)return;const from=getBack(),to={url:null,floor:true};setBack(to);record(from,to,setBack)};

// ===== Giao diện =====
function closeMenus(){document.querySelectorAll('.drop').forEach(d=>d.hidden=true);document.querySelectorAll('.mb').forEach(b=>b.classList.remove('on'))}
document.querySelectorAll('.mb').forEach(b=>b.onclick=()=>{
  const d=$(b.dataset.menu),open=d.hidden;closeMenus();if(!open)return;
  d.hidden=false;b.classList.add('on');
  const r=b.getBoundingClientRect();d.style.top=r.bottom+2+'px';d.style.left=Math.max(4,Math.min(r.left,innerWidth-d.offsetWidth-4))+'px';
});
addEventListener('pointerdown',e=>{if(!e.target.closest('.drop,.mb'))closeMenus()},true);
document.querySelectorAll('.drop').forEach(d=>{
  d.addEventListener('click',e=>{if(e.target.closest('button'))closeMenus()});
  d.addEventListener('change',closeMenus);
});
document.querySelectorAll('[data-click]').forEach(b=>b.onclick=()=>$(b.dataset.click).click());
function showTab(k){
  document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===k));
  document.querySelectorAll('section').forEach(x=>x.classList.toggle('on',x.id==='t-'+k));
}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>showTab(b.dataset.tab));
showTab('obj');outliner();transforms();poseUI();
$('panelBtn').onclick=()=>document.body.classList.toggle('open');
$('grip').onclick=()=>document.body.classList.toggle('full');
$('mode').onchange=e=>{
  const v=e.target.value;e.target.blur();
  setTool('');
  if(v==='pose'){$('boneTool').click();if(!posing)say('Hãy mở mô hình PMX trước.')}
  if(v==='soft')$('softTool').click();
  if(v==='paint')$('paintTool').click();
};
// Thông báo tự mờ đi để không che mô hình
let msgTimer;
new MutationObserver(()=>{
  clearTimeout(msgTimer);$('msg').classList.remove('fade');
  if(!$('msg').textContent.endsWith('…'))msgTimer=setTimeout(()=>$('msg').classList.add('fade'),6000);
}).observe($('msg'),{childList:true});

// Quả cầu trục XYZ như Blender, bấm để đổi góc nhìn
let axisKey='';
function drawAxis(){
  const mode=posing?'pose':softMode||'object';
  if($('mode').value!==mode)$('mode').value=mode;
  const key=camera.alpha.toFixed(3)+camera.beta.toFixed(3);if(key===axisKey)return;axisKey=key;
  const m=camera.getViewMatrix();
  const list=[['X','#f0506e','side',new V(1,0,0)],['Y','#8bc926','top',new V(0,1,0)],['Z','#4a90f0','front',new V(0,0,-1)]]
    .map(([n,c,v,d])=>{const p=V.TransformNormal(d,m);return{n,c,v,x:p.x*30,y:-p.y*30,z:p.z}}).sort((a,b)=>b.z-a.z);
  $('axis').innerHTML=list.map(a=>`<g data-v="${a.v}"><line x1="0" y1="0" x2="${a.x}" y2="${a.y}" stroke="${a.c}" stroke-width="3"/><circle cx="${a.x}" cy="${a.y}" r="11" fill="${a.c}"/><text x="${a.x}" y="${a.y}">${a.n}</text></g>`).join('');
}
$('axis').addEventListener('pointerdown',e=>{const g=e.target.closest('g');if(g)view(g.dataset.v)});
scene.onAfterRenderObservable.add(drawAxis);
